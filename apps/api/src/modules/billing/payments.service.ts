import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import Razorpay from 'razorpay';
import Stripe from 'stripe';
import type { CheckoutResponse } from '@medcore/types';
import { AppException } from '../../common/app-exception';
import type { AuthContext } from '../../common/decorators';
import { env } from '../../common/env';
import { PrismaService } from '../../common/prisma.service';
import { toMinorUnits } from './invoice-lines';
import { InvoicesService } from './invoices.service';
import { verifyRazorpaySignature, verifyStripeSignature } from './webhook-signatures';

interface StripeEvent {
  id: string;
  type: string;
  data: { object: { id: string; amount?: number; amount_received?: number; metadata?: Record<string, string> } };
}
interface RazorpayEvent {
  event: string;
  payload: { payment?: { entity: { id: string; amount: number; notes?: Record<string, string> } } };
}

const notConfigured = (name: string) =>
  new AppException('PAYMENT_PROVIDER_NOT_CONFIGURED', `${name} is not configured on this server`, HttpStatus.SERVICE_UNAVAILABLE);

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger('Payments');
  private readonly stripe = env.stripe.secretKey ? new Stripe(env.stripe.secretKey) : null;
  private readonly razorpay =
    env.razorpay.keyId && env.razorpay.keySecret ? new Razorpay({ key_id: env.razorpay.keyId, key_secret: env.razorpay.keySecret }) : null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly invoices: InvoicesService,
  ) {}

  async checkout(user: AuthContext, hospitalId: string, invoiceId: string, provider: 'STRIPE' | 'RAZORPAY'): Promise<CheckoutResponse> {
    const inv = await this.invoices.get(user, hospitalId, invoiceId);
    if (!['ISSUED', 'FAILED'].includes(inv.status)) {
      throw new AppException('INVALID_STATUS_TRANSITION', `Invoice is ${inv.status}`, HttpStatus.CONFLICT);
    }
    const amount = toMinorUnits(inv.totalAmount);
    const currency = env.currency;
    if (provider === 'STRIPE') {
      if (!this.stripe) throw notConfigured('Stripe');
      const intent = await this.stripe.paymentIntents.create({
        amount,
        currency: currency.toLowerCase(),
        metadata: { invoiceId: inv.id, hospitalId },
        automatic_payment_methods: { enabled: true },
      });
      return { provider, clientSecret: intent.client_secret ?? undefined, amount, currency };
    }
    if (!this.razorpay) throw notConfigured('Razorpay');
    const order = await this.razorpay.orders.create({ amount, currency, receipt: inv.id.slice(0, 40), notes: { invoiceId: inv.id, hospitalId } });
    return { provider, orderId: order.id, keyId: env.razorpay.keyId, amount, currency };
  }

  /** Signature is verified over the exact raw bytes before the payload is even parsed. */
  async handleStripe(rawBody: Buffer | undefined, signature: string | undefined) {
    if (!env.stripe.webhookSecret) throw notConfigured('Stripe webhook');
    if (!rawBody || !verifyStripeSignature(rawBody, signature, env.stripe.webhookSecret)) {
      throw new AppException('INVALID_WEBHOOK_SIGNATURE', 'Stripe signature verification failed', HttpStatus.BAD_REQUEST);
    }
    const event = JSON.parse(rawBody.toString('utf8')) as StripeEvent;
    const obj = event.data?.object;
    const invoiceId = obj?.metadata?.invoiceId;
    if (!invoiceId) return { received: true, ignored: event.type };
    if (event.type === 'payment_intent.succeeded') {
      await this.settle(invoiceId, 'STRIPE', obj.id, obj.amount_received ?? obj.amount, `stripe:${event.type}`);
    } else if (event.type === 'payment_intent.payment_failed') {
      await this.invoices.markFailed(invoiceId, 'STRIPE', obj.id);
    }
    return { received: true };
  }

  async handleRazorpay(rawBody: Buffer | undefined, signature: string | undefined) {
    if (!env.razorpay.webhookSecret) throw notConfigured('Razorpay webhook');
    if (!rawBody || !verifyRazorpaySignature(rawBody, signature, env.razorpay.webhookSecret)) {
      throw new AppException('INVALID_WEBHOOK_SIGNATURE', 'Razorpay signature verification failed', HttpStatus.BAD_REQUEST);
    }
    const event = JSON.parse(rawBody.toString('utf8')) as RazorpayEvent;
    const payment = event.payload?.payment?.entity;
    const invoiceId = payment?.notes?.invoiceId;
    if (!payment || !invoiceId) return { received: true, ignored: event.event };
    if (event.event === 'payment.captured') await this.settle(invoiceId, 'RAZORPAY', payment.id, payment.amount, `razorpay:${event.event}`);
    else if (event.event === 'payment.failed') await this.invoices.markFailed(invoiceId, 'RAZORPAY', payment.id);
    return { received: true };
  }

  /** Marks PAID only if the captured amount matches the invoice total, then writes an AuditLog row. */
  private async settle(invoiceId: string, provider: 'STRIPE' | 'RAZORPAY', paymentId: string, amount: number | undefined, source: string) {
    const inv = await this.prisma.invoice.findUnique({ where: { id: invoiceId }, include: { patient: { select: { userId: true } } } });
    if (!inv) return this.logger.warn(`Webhook for unknown invoice ${invoiceId}`);
    if (amount !== toMinorUnits(inv.totalAmount)) {
      this.logger.warn(`Amount mismatch on ${invoiceId}: got ${amount}, expected ${toMinorUnits(inv.totalAmount)}`);
      return;
    }
    const wasPaid = inv.status === 'PAID';
    await this.invoices.markPaid(invoiceId, provider, paymentId);
    if (!wasPaid) {
      await this.prisma.auditLog.create({
        data: {
          hospitalId: inv.hospitalId,
          userId: inv.patient.userId,
          action: 'UPDATE',
          entityType: 'Invoice',
          entityId: invoiceId,
          metadata: { source, paymentId, status: 'PAID' },
        },
      });
    }
  }
}
