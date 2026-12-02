import { createHmac, timingSafeEqual } from 'node:crypto';

const STRIPE_TOLERANCE_SEC = 300;

function equalHex(a: string, b: string) {
  const ab = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/**
 * Stripe scheme: header `t=<unix>,v1=<hex>`; v1 = HMAC-SHA256(secret, `${t}.${rawBody}`).
 * Rejects timestamps outside a 5-minute window to stop replays.
 */
export function verifyStripeSignature(rawBody: Buffer, header: string | undefined, secret: string, nowSec = Date.now() / 1000): boolean {
  if (!header || !secret) return false;
  let timestamp: string | undefined;
  const signatures: string[] = [];
  for (const part of header.split(',')) {
    const [k, v] = part.split('=', 2);
    if (k === 't') timestamp = v;
    if (k === 'v1' && v) signatures.push(v);
  }
  if (!timestamp || !signatures.length || !/^\d+$/.test(timestamp)) return false;
  if (Math.abs(nowSec - Number(timestamp)) > STRIPE_TOLERANCE_SEC) return false;
  const expected = createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody).digest('hex');
  return signatures.some((s) => equalHex(s, expected));
}

/** Razorpay scheme: `x-razorpay-signature` = hex HMAC-SHA256(webhookSecret, rawBody). */
export function verifyRazorpaySignature(rawBody: Buffer, header: string | undefined, secret: string): boolean {
  if (!header || !secret) return false;
  const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
  return equalHex(header, expected);
}

/** Builds a valid Stripe-Signature header (used by tests and local webhook simulation). */
export function signStripePayload(payload: string, secret: string, timestamp = Math.floor(Date.now() / 1000)): string {
  const v1 = createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex');
  return `t=${timestamp},v1=${v1}`;
}

export function signRazorpayPayload(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('hex');
}
