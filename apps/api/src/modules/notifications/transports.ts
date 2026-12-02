import { Injectable, Logger } from '@nestjs/common';
import { Resend } from 'resend';
import twilio from 'twilio';
import { env } from '../../common/env';

export interface OutboxEntry {
  to: string;
  subject: string;
  html: string;
  at: string;
}

/** Transactional email through Resend. Without RESEND_API_KEY (non-production) mail lands in a dev outbox. */
@Injectable()
export class EmailService {
  private readonly logger = new Logger('Email');
  private readonly resend = env.email.resendApiKey ? new Resend(env.email.resendApiKey) : null;
  readonly outbox: OutboxEntry[] = [];

  async send(to: string, subject: string, html: string) {
    if (this.resend) {
      const { error } = await this.resend.emails.send({ from: env.email.from, to, subject, html });
      if (error) throw new Error(`Resend error: ${error.message}`);
      return;
    }
    if (env.isProd) throw new Error('RESEND_API_KEY is required in production');
    this.outbox.unshift({ to, subject, html, at: new Date().toISOString() });
    this.outbox.length = Math.min(this.outbox.length, 100);
    this.logger.log(`Dev outbox ← "${subject}" to ${to.replace(/(.).+@/, '$1***@')}`);
  }
}

/** SMS through Twilio. Without credentials (non-production) messages are logged with the body withheld. */
@Injectable()
export class SmsService {
  private readonly logger = new Logger('SMS');
  private readonly client =
    env.sms.twilioSid && env.sms.twilioToken ? twilio(env.sms.twilioSid, env.sms.twilioToken) : null;

  async send(to: string, body: string) {
    if (this.client && env.sms.from) {
      await this.client.messages.create({ to, from: env.sms.from, body });
      return;
    }
    if (env.isProd) throw new Error('Twilio credentials are required in production');
    this.logger.log(`SMS (dev, not sent) to ***${to.slice(-4)} (${body.length} chars)`);
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Minimal branded HTML wrapper; every interpolated value is escaped. */
export function emailTemplate(title: string, lines: string[], cta?: { label: string; url: string }) {
  return `<!doctype html><html><body style="font-family:Arial,sans-serif;background:#f4f7fb;padding:24px">
<div style="max-width:560px;margin:auto;background:#fff;border-radius:12px;padding:28px">
<h2 style="color:#0f766e;margin-top:0">MedCore HMS</h2><h3>${esc(title)}</h3>
${lines.map((l) => `<p style="color:#334155;line-height:1.5">${esc(l)}</p>`).join('')}
${cta ? `<p><a href="${esc(cta.url)}" style="background:#0f766e;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">${esc(cta.label)}</a></p>` : ''}
<p style="color:#94a3b8;font-size:12px">This is an automated message. Do not reply.</p></div></body></html>`;
}
