import { Prisma } from '@prisma/client';
import request from 'supertest';
import { addMedicine, bearer, createTestApp, createWorld, login, startVisit, type TestCtx, type World } from './helpers';

/** (f) The unified invoice total always equals the exact sum of its line items. */
describe('Invoice line-item sum integrity', () => {
  let ctx: TestCtx;
  let w: World;

  beforeAll(async () => {
    ctx = await createTestApp();
    w = await createWorld(ctx.prisma);
  });
  afterAll(() => ctx.app.close());

  it('aggregates consultation + lab + pharmacy + room with exact decimal totals', async () => {
    const visit = await startVisit(ctx, w.a);
    const ac = await login(ctx.http, w.a.emails.accounts);
    // Draft opened mid-visit holds only what has been rendered so far.
    const draftRes = await request(ctx.http).post('/api/invoices').set(bearer(ac.token)).send({ appointmentId: visit.appointmentId, roomId: w.a.roomId, roomDays: 3 });
    expect(draftRes.status).toBe(201);
    const draft = draftRes.body.data;
    expect(draft.status).toBe('DRAFT');
    expect(draft.items.map((i: { department: string }) => i.department).sort()).toEqual(['CONSULTATION', 'ROOM']);
    const pt = await login(ctx.http, w.a.patients[0].email);
    expect((await request(ctx.http).get('/api/invoices?status=DRAFT').set(bearer(pt.token))).body.data).toHaveLength(0);
    await request(ctx.http).post(`/api/invoices/${draft.id}/pay-cash`).set(bearer(ac.token)).expect(409);

    const med = await addMedicine(ctx.prisma, w.a.id, 'Azithromycin 500mg', [{ batchNumber: 'AZ1', quantity: 50, mfgDaysAgo: 20, expiresInDays: 400, mrp: '22.35' }]);
    const rx = await request(ctx.http)
      .post('/api/prescriptions')
      .set(bearer(visit.dr.token))
      .send({ medicalRecordId: visit.recordId, items: [{ medicineId: med.id, dosage: '500 mg', frequency: 'OD', durationDays: 3 }] });
    const ph = await login(ctx.http, w.a.emails.pharmacy);
    await request(ctx.http).post(`/api/pharmacy/dispense/${rx.body.data.id}`).set(bearer(ph.token)).expect(200);
    const order = await request(ctx.http)
      .post('/api/lab-orders')
      .set(bearer(visit.dr.token))
      .send({ medicalRecordId: visit.recordId, labTestIds: w.a.labTests.map((t) => t.id) })
      .expect(201);
    // Reception may receive the order (sample collected) but never move it further.
    const rc = await login(ctx.http, w.a.emails.reception);
    const statusUrl = `/api/lab-orders/${order.body.data.id}/status`;
    await request(ctx.http).patch(statusUrl).set(bearer(rc.token)).send({ status: 'PROCESSING' }).expect(403);
    await request(ctx.http).patch(statusUrl).set(bearer(rc.token)).send({ status: 'SAMPLE_COLLECTED' }).expect(200);

    // Finalising picks up the lab tests and dispensed prescription added after the draft.
    const res = await request(ctx.http).post(`/api/invoices/${draft.id}/finalize`).set(bearer(ac.token));
    expect(res.status).toBe(200);
    const inv = res.body.data;
    await request(ctx.http).post(`/api/invoices/${draft.id}/finalize`).set(bearer(ac.token)).expect(409);
    expect((await request(ctx.http).get('/api/invoices').set(bearer(pt.token))).body.data.map((i: { id: string }) => i.id)).toContain(inv.id);

    expect(inv.items.map((i: { department: string }) => i.department).sort()).toEqual(['CONSULTATION', 'LAB', 'LAB', 'PHARMACY', 'ROOM']);
    for (const item of inv.items) {
      expect(new Prisma.Decimal(item.unitPrice).mul(item.quantity).equals(new Prisma.Decimal(item.lineTotal))).toBe(true);
    }
    const sum = inv.items.reduce((s: Prisma.Decimal, i: { lineTotal: string }) => s.add(i.lineTotal), new Prisma.Decimal(0));
    expect(sum.equals(new Prisma.Decimal(inv.totalAmount))).toBe(true);
    // 500 consult + 200 + 450 lab + 3×22.35 pharmacy + 3×2500 room
    expect(new Prisma.Decimal(inv.totalAmount).toFixed(2)).toBe('8717.05');
    expect(inv.status).toBe('ISSUED');

    const dbSum = await ctx.prisma.invoiceItem.aggregate({ where: { invoiceId: inv.id }, _sum: { lineTotal: true } });
    const dbInvoice = await ctx.prisma.invoice.findUniqueOrThrow({ where: { id: inv.id } });
    expect(dbSum._sum.lineTotal!.equals(dbInvoice.totalAmount)).toBe(true);
  });

  it('refuses a second invoice for the same visit', async () => {
    const visit = await startVisit(ctx, w.a, { patient: 1 });
    const rc = await login(ctx.http, w.a.emails.reception);
    await request(ctx.http).post('/api/invoices').set(bearer(rc.token)).send({ appointmentId: visit.appointmentId }).expect(201);
    const dup = await request(ctx.http).post('/api/invoices').set(bearer(rc.token)).send({ appointmentId: visit.appointmentId });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('INVOICE_EXISTS');
  });

  it('settles via cash and via a fully-approved TPA claim', async () => {
    const rc = await login(ctx.http, w.a.emails.reception);
    const ac = await login(ctx.http, w.a.emails.accounts);
    const v1 = await startVisit(ctx, w.a, { patient: 2 });
    const issue = async (appointmentId: string) => {
      const draft = (await request(ctx.http).post('/api/invoices').set(bearer(rc.token)).send({ appointmentId })).body.data;
      return (await request(ctx.http).post(`/api/invoices/${draft.id}/finalize`).set(bearer(rc.token)).expect(200)).body.data;
    };
    const inv1 = await issue(v1.appointmentId);
    const cash = await request(ctx.http).post(`/api/invoices/${inv1.id}/pay-cash`).set(bearer(rc.token));
    expect(cash.body.data).toMatchObject({ status: 'PAID', paymentProvider: 'CASH' });

    const v2 = await startVisit(ctx, w.a, { patient: 3 });
    const inv2 = await issue(v2.appointmentId);
    const tooMuch = await request(ctx.http).post('/api/insurance-claims').set(bearer(rc.token)).send({ invoiceId: inv2.id, tpaProvider: 'MediAssist', policyNumber: 'P-1', claimAmount: 99999 });
    expect(tooMuch.status).toBe(400);
    const claim = (await request(ctx.http).post('/api/insurance-claims').set(bearer(rc.token)).send({ invoiceId: inv2.id, tpaProvider: 'MediAssist', policyNumber: 'P-1', claimAmount: Number(inv2.totalAmount) })).body.data;
    expect((await request(ctx.http).patch(`/api/insurance-claims/${claim.id}/status`).set(bearer(ac.token)).send({ status: 'APPROVED' })).body.error.code).toBe('INVALID_STATUS_TRANSITION');
    await request(ctx.http).patch(`/api/insurance-claims/${claim.id}/status`).set(bearer(ac.token)).send({ status: 'UNDER_REVIEW' }).expect(200);
    await request(ctx.http).patch(`/api/insurance-claims/${claim.id}/status`).set(bearer(ac.token)).send({ status: 'APPROVED' }).expect(200);
    expect((await ctx.prisma.invoice.findUniqueOrThrow({ where: { id: inv2.id } })).paymentProvider).toBe('INSURANCE');
  });
});
