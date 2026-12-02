import request from 'supertest';
import { addMedicine, bearer, createTestApp, createWorld, login, startVisit, type TestCtx, type World } from './helpers';

/** (b) A patient can never read another patient's chart, prescriptions, lab results, invoices or files. */
describe('Patient-to-patient record isolation', () => {
  let ctx: TestCtx;
  let w: World;
  let otherRxId: string;
  let otherPdfUrl: string;

  beforeAll(async () => {
    ctx = await createTestApp();
    w = await createWorld(ctx.prisma);
    const med = await addMedicine(ctx.prisma, w.a.id, 'Paracetamol 500mg', [{ batchNumber: 'P1', quantity: 100, mfgDaysAgo: 30, expiresInDays: 300, mrp: '2.50' }]);
    const visit = await startVisit(ctx, w.a, { patient: 1 }); // patient #2's visit
    const rx = await request(ctx.http)
      .post('/api/prescriptions')
      .set(bearer(visit.dr.token))
      .send({ medicalRecordId: visit.recordId, items: [{ medicineId: med.id, dosage: '500 mg', frequency: 'TDS', durationDays: 3 }] });
    otherRxId = rx.body.data.id;
    const dr = visit.dr;
    const pdf = await request(ctx.http).get(`/api/prescriptions/${otherRxId}/pdf`).set(bearer(dr.token));
    expect(pdf.status).toBe(200);
    otherPdfUrl = (await ctx.prisma.prescription.findUniqueOrThrow({ where: { id: otherRxId } })).pdfUrl!;
  });
  afterAll(() => ctx.app.close());

  it('lets a patient read their own chart', async () => {
    const p2 = await login(ctx.http, w.a.patients[1].email);
    const res = await request(ctx.http).get(`/api/medical-records/${w.a.patients[1].id}`).set(bearer(p2.token));
    expect(res.status).toBe(200);
    expect(res.body.data.records[0].diagnosis).toBe('Viral fever');
  });

  it('blocks reading another patient’s chart and profile', async () => {
    const p1 = await login(ctx.http, w.a.patients[0].email);
    const chart = await request(ctx.http).get(`/api/medical-records/${w.a.patients[1].id}`).set(bearer(p1.token));
    expect(chart.status).toBe(403);
    expect(chart.body.error.code).toBe('FORBIDDEN');
    expect((await request(ctx.http).get(`/api/patients/${w.a.patients[1].id}`).set(bearer(p1.token))).status).toBe(403);
  });

  it('hides another patient’s prescriptions, PDFs and files', async () => {
    const p1 = await login(ctx.http, w.a.patients[0].email);
    expect((await request(ctx.http).get(`/api/prescriptions/${otherRxId}`).set(bearer(p1.token))).status).toBe(404);
    expect((await request(ctx.http).get(`/api/prescriptions/${otherRxId}/pdf`).set(bearer(p1.token))).status).toBe(404);
    expect((await request(ctx.http).get(otherPdfUrl).set(bearer(p1.token))).status).toBe(403);
    const list = await request(ctx.http).get('/api/prescriptions').set(bearer(p1.token));
    expect(list.body.data).toHaveLength(0);
    const p2 = await login(ctx.http, w.a.patients[1].email);
    expect((await request(ctx.http).get(otherPdfUrl).set(bearer(p2.token))).status).toBe(200);
  });

  it('scopes appointments, invoices and lab orders to the patient', async () => {
    const p1 = await login(ctx.http, w.a.patients[0].email);
    for (const path of ['/api/appointments', '/api/invoices', '/api/lab-orders']) {
      const res = await request(ctx.http).get(path).set(bearer(p1.token));
      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(0);
    }
  });

  it('ignores a patientId query a patient passes for someone else', async () => {
    const p1 = await login(ctx.http, w.a.patients[0].email);
    const res = await request(ctx.http).get(`/api/appointments?patientId=${w.a.patients[1].id}`).set(bearer(p1.token));
    expect(res.body.data).toHaveLength(0);
  });
});
