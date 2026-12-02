import { signRazorpayPayload, signStripePayload, verifyRazorpaySignature, verifyStripeSignature } from './webhook-signatures';

const secret = 'whsec_test_secret_value';
const body = JSON.stringify({ type: 'payment_intent.succeeded', data: { object: { id: 'pi_1' } } });

describe('Stripe signature', () => {
  it('accepts a correctly signed, fresh payload', () => {
    expect(verifyStripeSignature(Buffer.from(body), signStripePayload(body, secret), secret)).toBe(true);
  });

  it('rejects tampered bodies, wrong secrets, stale timestamps and junk headers', () => {
    const header = signStripePayload(body, secret);
    expect(verifyStripeSignature(Buffer.from(body + ' '), header, secret)).toBe(false);
    expect(verifyStripeSignature(Buffer.from(body), header, 'other')).toBe(false);
    const stale = signStripePayload(body, secret, Math.floor(Date.now() / 1000) - 3600);
    expect(verifyStripeSignature(Buffer.from(body), stale, secret)).toBe(false);
    expect(verifyStripeSignature(Buffer.from(body), 'garbage', secret)).toBe(false);
    expect(verifyStripeSignature(Buffer.from(body), undefined, secret)).toBe(false);
  });
});

describe('Razorpay signature', () => {
  it('verifies HMAC of the raw body', () => {
    expect(verifyRazorpaySignature(Buffer.from(body), signRazorpayPayload(body, secret), secret)).toBe(true);
    expect(verifyRazorpaySignature(Buffer.from(body), signRazorpayPayload(body, 'x'), secret)).toBe(false);
    expect(verifyRazorpaySignature(Buffer.from(body), 'abc', secret)).toBe(false);
  });
});
