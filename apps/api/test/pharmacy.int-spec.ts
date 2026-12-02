import request from 'supertest';
import { addMedicine, bearer, createTestApp, createWorld, login, startVisit, type TestCtx, type World } from './helpers';

/** (e) Expired stock is never dispensed; FIFO consumes the oldest non-expired batch first. Plus EMR guarantees. */
describe('Pharmacy FIFO dispensing & expiry block', () => {
  let ctx: TestCtx;
  let w: World;

  beforeAll(async () => {
    ctx = await createTestApp();
    w = await createWorld(ctx.prisma);
  });
  afterAll(() => ctx.app.close());

  async function prescribe(medicineId: string, frequency: string, durationDays: number, patient = 0) {
    const visit = await startVisit(ctx, w.a, { patient });
    const rx = await request(ctx.http)
      .post('/api/prescriptions')
      .set(bearer(visit.dr.token))
      .send({ medicalRecordId: visit.recordId, items: [{ medicineId, dosage: '1 tab', frequency, durationDays }] });
    expect(rx.status).toBe(201);
    return { rxId: rx.body.data.id as string, visit };
  }

  it('rejects dispensing when only expired stock exists (400) and changes nothing', async () => {
    const med = await addMedicine(ctx.prisma, w.a.id, 'Ondansetron 4mg', [{ batchNumber: 'EXP', quantity: 100, mfgDaysAgo: 400, expiresInDays: -3, mrp: '35.00' }]);
    const { rxId } = await prescribe(med.id, 'OD', 3);
    const ph = await login(ctx.http, w.a.emails.pharmacy);
    const res = await request(ctx.http).post(`/api/pharmacy/dispense/${rxId}`).set(bearer(ph.token));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INSUFFICIENT_NON_EXPIRED_STOCK');
    expect(res.body.error.message).toMatch(/100 expired units blocked/);
    expect((await ctx.prisma.medicineBatch.findFirstOrThrow({ where: { medicineId: med.id } })).quantity).toBe(100);
    expect((await ctx.prisma.prescription.findUniqueOrThrow({ where: { id: rxId } })).isDispensed).toBe(false);
  });

  it('dispenses FIFO from the oldest non-expired batch, skipping expired stock', async () => {
    const med = await addMedicine(ctx.prisma, w.a.id, 'Amoxicillin 500mg', [
      { batchNumber: 'EXPIRED', quantity: 100, mfgDaysAgo: 900, expiresInDays: -1, mrp: '8.00' },
      { batchNumber: 'OLDEST', quantity: 5, mfgDaysAgo: 300, expiresInDays: 60, mrp: '8.00' },
      { batchNumber: 'NEWER', quantity: 100, mfgDaysAgo: 30, expiresInDays: 700, mrp: '9.00' },
    ]);
    const { rxId } = await prescribe(med.id, 'BD', 4, 1); // 8 units
    const ph = await login(ctx.http, w.a.emails.pharmacy);
    const res = await request(ctx.http).post(`/api/pharmacy/dispense/${rxId}`).set(bearer(ph.token));
    expect(res.status).toBe(200);
    expect(res.body.data.dispensed.map((d: { batchNumber: string; quantity: number }) => [d.batchNumber, d.quantity])).toEqual([
      ['OLDEST', 5],
      ['NEWER', 3],
    ]);
    expect(res.body.data.amount).toBe('67'); // 5×8 + 3×9
    const qty = Object.fromEntries((await ctx.prisma.medicineBatch.findMany({ where: { medicineId: med.id } })).map((b) => [b.batchNumber, b.quantity]));
    expect(qty).toEqual({ EXPIRED: 100, OLDEST: 0, NEWER: 97 });

    const again = await request(ctx.http).post(`/api/pharmacy/dispense/${rxId}`).set(bearer(ph.token));
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ALREADY_DISPENSED');
  });

  it('serialises concurrent dispenses of the same prescription', async () => {
    const med = await addMedicine(ctx.prisma, w.a.id, 'Cetirizine 10mg', [{ batchNumber: 'C1', quantity: 50, mfgDaysAgo: 10, expiresInDays: 300, mrp: '2.00' }]);
    const { rxId } = await prescribe(med.id, 'OD', 5, 2);
    const ph = await login(ctx.http, w.a.emails.pharmacy);
    const results = await Promise.all([1, 2, 3].map(() => request(ctx.http).post(`/api/pharmacy/dispense/${rxId}`).set(bearer(ph.token))));
    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    expect((await ctx.prisma.medicineBatch.findFirstOrThrow({ where: { medicineId: med.id } })).quantity).toBe(45);
  });

  it('lists batches expiring within 30 days', async () => {
    await addMedicine(ctx.prisma, w.a.id, 'Ibuprofen 400mg', [{ batchNumber: 'SOON', quantity: 20, mfgDaysAgo: 600, expiresInDays: 12, mrp: '3.00' }]);
    const ph = await login(ctx.http, w.a.emails.pharmacy);
    const res = await request(ctx.http).get('/api/pharmacy/expiring?days=30').set(bearer(ph.token));
    expect(res.body.data.map((b: { batchNumber: string }) => b.batchNumber)).toContain('SOON');
    expect(res.body.data.map((b: { batchNumber: string }) => b.batchNumber)).not.toContain('EXPIRED');
  });

  it('stores diagnosis encrypted with pgcrypto, returns plaintext, and keeps records append-only', async () => {
    const { visit } = await prescribe((await addMedicine(ctx.prisma, w.a.id, 'Pan 40', [{ batchNumber: 'X', quantity: 10, mfgDaysAgo: 1, expiresInDays: 99, mrp: '1.00' }])).id, 'OD', 1, 3);
    const raw = await ctx.prisma.medicalRecord.findUniqueOrThrow({ where: { id: visit.recordId } });
    expect(raw.diagnosis).toMatch(/^-----BEGIN PGP MESSAGE-----/);
    expect(raw.diagnosis).not.toContain('Viral fever');
    expect(raw.differentialDiagnosis).toMatch(/^-----BEGIN PGP MESSAGE-----/);
    expect(raw.vitals).toMatchObject({ bmi: 24.2 });
    const chart = await request(ctx.http).get(`/api/medical-records/${visit.patient.id}`).set(bearer(visit.dr.token));
    expect(chart.body.data.records[0]).toMatchObject({ diagnosis: 'Viral fever', differentialDiagnosis: 'Dengue; typhoid', treatmentPlan: 'Rest, fluids and paracetamol' });
    await expect(ctx.prisma.medicalRecord.update({ where: { id: visit.recordId }, data: { chiefComplaint: 'tampered' } })).rejects.toThrow(/append-only/);
    await expect(ctx.prisma.medicalRecord.delete({ where: { id: visit.recordId } })).rejects.toThrow(/append-only/);
  });

  it('keeps pharmacy suppliers per hospital and rejects another hospital’s supplier on a batch', async () => {
    const phA = await login(ctx.http, w.a.emails.pharmacy);
    const phB = await login(ctx.http, w.b.emails.pharmacy);
    const created = await request(ctx.http)
      .post('/api/suppliers')
      .set(bearer(phA.token))
      .send({ name: 'Apex Pharma Distributors', phone: '+919812345678', address: { line1: '12 MG Road', city: 'Bengaluru', state: 'Karnataka', postalCode: '560001' } });
    expect(created.status).toBe(201);
    expect(created.body.data.address).toMatchObject({ city: 'Bengaluru', country: 'India' });
    const supplierId = created.body.data.id as string;

    const listB = await request(ctx.http).get('/api/suppliers').set(bearer(phB.token));
    expect(listB.status).toBe(200);
    expect(listB.body.data.map((s: { id: string }) => s.id)).not.toContain(supplierId);

    const batch = { batchNumber: 'SUP-1', mfgDate: '2026-01-01', expiryDate: '2028-01-01', quantity: 10, unitCost: 1, mrp: 2 };
    const medB = await addMedicine(ctx.prisma, w.b.id, 'Cetirizine 10mg', []);
    const foreign = await request(ctx.http).post(`/api/medicines/${medB.id}/batches`).set(bearer(phB.token)).send({ ...batch, supplierId });
    expect(foreign.status).toBe(404);
    expect(await ctx.prisma.medicineBatch.count({ where: { medicineId: medB.id } })).toBe(0);

    const medA = await addMedicine(ctx.prisma, w.a.id, 'Cetirizine 10mg', []);
    const stockOf = async () =>
      (await request(ctx.http).get('/api/medicines?search=Cetirizine').set(bearer(phA.token))).body.data.find((m: { id: string }) => m.id === medA.id).stock;
    expect(await stockOf()).toBe(0); // warms the 60 s stock cache
    const own = await request(ctx.http).post(`/api/medicines/${medA.id}/batches`).set(bearer(phA.token)).send({ ...batch, supplierId });
    expect(own.status).toBe(201);
    expect(own.body.data.supplierId).toBe(supplierId);
    expect(await stockOf()).toBe(10); // stock-in invalidated the cache

    const nurse = await login(ctx.http, w.a.emails.nurse);
    expect((await request(ctx.http).get('/api/suppliers').set(bearer(nurse.token))).status).toBe(403);
  });
});
