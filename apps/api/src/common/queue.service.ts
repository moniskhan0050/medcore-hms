import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Queue, Worker, type ConnectionOptions } from 'bullmq';
import Redis from 'ioredis';
import { env } from './env';
import { sanitize } from './log-sanitiser';

export interface JobPayloads {
  email: { to: string; subject: string; html: string };
  sms: { to: string; body: string };
  'appointment-reminder': { appointmentId: string; kind: '24h' | '1h' };
  'prescription-pdf': { prescriptionId: string };
  'expiry-scan': Record<string, never>;
}
export type JobName = keyof JobPayloads;
type Handler<N extends JobName> = (data: JobPayloads[N]) => Promise<void>;

// One queue per channel (fan-out): a failing SMS provider never delays email delivery.
const QUEUE_OF: Record<JobName, string> = {
  email: 'email',
  sms: 'sms',
  'appointment-reminder': 'reminders',
  'prescription-pdf': 'pdf',
  'expiry-scan': 'maintenance',
};

/**
 * BullMQ facade. In `inline` mode (local dev without Redis) jobs execute in-process,
 * delayed jobs use timers and the nightly cron runs every 24h from boot.
 */
@Injectable()
export class QueueService implements OnModuleDestroy {
  private readonly logger = new Logger('Queue');
  private readonly queues = new Map<string, Queue>();
  private readonly workers: Worker[] = [];
  private readonly handlers = new Map<JobName, Handler<JobName>>();
  private readonly timers = new Set<NodeJS.Timeout>();
  private connections: Redis[] = [];

  registerHandler<N extends JobName>(name: N, handler: Handler<N>) {
    this.handlers.set(name, handler as Handler<JobName>);
  }

  async add<N extends JobName>(name: N, data: JobPayloads[N], opts: { delayMs?: number; jobId?: string } = {}) {
    if (env.queueDriver === 'inline') {
      const run = () => void this.runInline(name, data);
      if (opts.delayMs && opts.delayMs > 0) this.timer(setTimeout(run, Math.min(opts.delayMs, 2 ** 31 - 1)));
      else setImmediate(run);
      return;
    }
    await this.queue(QUEUE_OF[name]).add(name, data, {
      delay: opts.delayMs && opts.delayMs > 0 ? opts.delayMs : undefined,
      jobId: opts.jobId,
      attempts: 3,
      backoff: { type: 'exponential', delay: 5000 },
      removeOnComplete: 1000,
      removeOnFail: 5000,
    });
  }

  async schedule<N extends JobName>(name: N, data: JobPayloads[N], cron: string) {
    if (env.queueDriver === 'inline') {
      this.timer(setInterval(() => void this.runInline(name, data), 24 * 60 * 60 * 1000));
      return;
    }
    await this.queue(QUEUE_OF[name]).upsertJobScheduler(name, { pattern: cron, tz: env.hospitalTz }, { name, data });
  }

  startWorkers() {
    if (env.queueDriver === 'inline') return;
    for (const queueName of new Set(Object.values(QUEUE_OF))) {
      const worker = new Worker(
        queueName,
        async (job) => {
          const handler = this.handlers.get(job.name as JobName);
          if (!handler) throw new Error(`No handler registered for job ${job.name}`);
          await handler(job.data);
        },
        { connection: this.connection(), concurrency: 5 },
      );
      worker.on('failed', (job, err) => this.logger.error(`Job ${job?.name} failed: ${err.message}`));
      this.workers.push(worker);
    }
  }

  private async runInline<N extends JobName>(name: N, data: JobPayloads[N]) {
    const handler = this.handlers.get(name);
    if (!handler) return this.logger.warn(`No handler for inline job ${name}`);
    try {
      await handler(data);
    } catch (err) {
      this.logger.error(`Inline job ${name} failed`, sanitize(err) as string);
    }
  }

  private queue(name: string): Queue {
    let q = this.queues.get(name);
    if (!q) {
      q = new Queue(name, { connection: this.connection() });
      this.queues.set(name, q);
    }
    return q;
  }

  private connection(): ConnectionOptions {
    const c = new Redis(env.redisUrl, { maxRetriesPerRequest: null });
    this.connections.push(c);
    return c as unknown as ConnectionOptions;
  }

  private timer(t: NodeJS.Timeout) {
    t.unref();
    this.timers.add(t);
  }

  async onModuleDestroy() {
    this.timers.forEach((t) => clearTimeout(t));
    await Promise.all(this.workers.map((w) => w.close()));
    await Promise.all([...this.queues.values()].map((q) => q.close()));
    await Promise.all(this.connections.map((c) => c.quit().catch(() => undefined)));
  }
}
