import request from 'supertest';
import { toMinorUnits } from '../src/modules/billing/invoice-lines';
import { signRazorpayPayload, signStripePayload } from '../src/modules/billing/webhook-signatures';
import { bearer, createTestApp, createWorld, login, startVisit, type TestCtx, type World } from './helpers';

const STRIPE_SECRET = 'whsec_integration_test_only';
const RAZORPAY_SECRET = 'rzp_webhook_integration_test_only';

/** (g) Payment webhooks only mark invoices PAID after cryptographic signature verification. */
describe('Simulated payment webhook signatures', () => {
  let ctx: TestCtx;
  let w: World;

  beforeAll(async () => {
    ctx = await createTestApp();
    w = await createWorld(ctx.prisma);
  });
  afterAll(() => ctx.app.close());

  async function issuedInvoice(patient: number) {
    const visit = await startVisit(ctx, w.a, { patient });
    const rc = await login(ctx.http, w.a.emails.reception);
    const draft = await request(ctx.http).post('/api/invoices').set(bearer(rc.token)).send({ appointmentId: visit.appointmentId });
    const inv = await request(ctx.http).post(`/api/invoices/${draft.body.data.id}/finalize`).set(bearer(rc.token)).expect(200);
    return inv.body.data as { id: string; totalAmount: string };
  }

  const stripeEvent = (invoiceId: string, amount: number, type = 'payment_intent.succeeded') =>
    JSON.stringify({ id: `evt_${Date.now()}`, type, data: { object: { id: 'pi_test_123', amount, amount_received: amount, metadata: { invoiceId } } } });

  const postStripe = (payload: string, signature?: string) => {
    const req = request(ctx.http).post('/api/payments/webhook/stripe').set('Content-Type', 'application/json');
    return (signature ? req.set('stripe-signature', signature) : req).send(payload);
  };

  it('rejects unsigned, mis-signed, tampered and replayed-stale Stripe events', async () => {
    const inv = await issuedInvoice(0);
    const payload = stripeEvent(inv.id, toMinorUnits(inv.totalAmount));
    for (const res of [
      await postStripe(payload),
      await postStripe(payload, signStripePayload(payload, 'whsec_wrong')),
      await postStripe(payload.replace('pi_test_123', 'pi_forged'), signStripePayload(payload, STRIPE_SECRET)),
      await postStripe(payload, signStripePayload(payload, STRIPE_SECRET, Math.floor(Date.now() / 1000) - 3600)),
    ]) {
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_WEBHOOK_SIGNATURE');
    }
    expect((await ctx.prisma.invoice.findUniqueOrThrow({ where: { id: inv.id } })).status).toBe('ISSUED');
  });

  it('marks PAID on a valid signature, writes an AuditLog, and is idempotent on replay', async () => {
    const inv = await issuedInvoice(1);
    const payload = stripeEvent(inv.id, toMinorUnits(inv.totalAmount));
    const res = await postStripe(payload, signStripePayload(payload, STRIPE_SECRET));
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ received: true });
    const paid = await ctx.prisma.invoice.findUniqueOrThrow({ where: { id: inv.id } });
    expect(paid).toMatchObject({ status: 'PAID', paymentProvider: 'STRIPE', externalPaymentId: 'pi_test_123' });
    expect(paid.paidAt).toBeInstanceOf(Date);

    await postStripe(payload, signStripePayload(payload, STRIPE_SECRET)).expect(200);
    const audits = await ctx.prisma.auditLog.findMany({ where: { entityType: 'Invoice', entityId: inv.id } });
    expect(audits).toHaveLength(1);
    expect(audits[0].metadata).toMatchObject({ source: 'stripe:payment_intent.succeeded', status: 'PAID' });
    // Replay must not re-notify; the earlier "Invoice generated" notice is separate.
    expect(await ctx.prisma.notification.count({ where: { entityType: 'Invoice', entityId: inv.id, message: { startsWith: 'Payment received' } } })).toBe(1);
    expect(await ctx.prisma.notification.count({ where: { entityType: 'Invoice', entityId: inv.id, message: { startsWith: 'Invoice generated' } } })).toBe(1);
  });

  it('does not mark PAID when the captured amount differs from the invoice', async () => {
    const inv = await issuedInvoice(2);
    const payload = stripeEvent(inv.id, toMinorUnits(inv.totalAmount) - 100);
    await postStripe(payload, signStripePayload(payload, STRIPE_SECRET)).expect(200);
    expect((await ctx.prisma.invoice.findUniqueOrThrow({ where: { id: inv.id } })).status).toBe('ISSUED');
  });

  it('marks FAILED on a signed payment_failed event', async () => {
    const inv = await issuedInvoice(3);
    const payload = stripeEvent(inv.id, toMinorUnits(inv.totalAmount), 'payment_intent.payment_failed');
    await postStripe(payload, signStripePayload(payload, STRIPE_SECRET)).expect(200);
    expect((await ctx.prisma.invoice.findUniqueOrThrow({ where: { id: inv.id } })).status).toBe('FAILED');
  });

  it('verifies Razorpay x-razorpay-signature before settling', async () => {
    const inv = await issuedInvoice(4);
    const payload = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_test_1', amount: toMinorUnits(inv.totalAmount), notes: { invoiceId: inv.id } } } } });
    const bad = await request(ctx.http).post('/api/payments/webhook/razorpay').set('Content-Type', 'application/json').set('x-razorpay-signature', 'deadbeef').send(payload);
    expect(bad.status).toBe(400);
    const good = await request(ctx.http)
      .post('/api/payments/webhook/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', signRazorpayPayload(payload, RAZORPAY_SECRET))
      .send(payload);
    expect(good.status).toBe(200);
    expect((await ctx.prisma.invoice.findUniqueOrThrow({ where: { id: inv.id } })).paymentProvider).toBe('RAZORPAY');
  });
});
