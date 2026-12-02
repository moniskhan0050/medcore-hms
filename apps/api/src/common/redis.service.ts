import { Injectable, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import RedisMock from 'ioredis-mock';
import { env } from './env';

/** Single shared Redis client: refresh tokens, OTPs, 60s slot cache and rate-limit counters. */
@Injectable()
export class RedisService implements OnModuleDestroy {
  readonly client: Redis;

  constructor() {
    this.client = env.redisUrl.startsWith('memory://')
      ? (new RedisMock() as unknown as Redis)
      : new Redis(env.redisUrl, { maxRetriesPerRequest: 3, lazyConnect: false });
  }

  async getJson<T>(key: string): Promise<T | null> {
    const raw = await this.client.get(key);
    return raw ? (JSON.parse(raw) as T) : null;
  }

  async setJson(key: string, value: unknown, ttlSec: number) {
    await this.client.set(key, JSON.stringify(value), 'EX', ttlSec);
  }

  /** SCAN-based delete (never KEYS) so it is safe on a production Redis. */
  async deletePattern(pattern: string) {
    let cursor = '0';
    do {
      const [next, keys] = await this.client.scan(cursor, 'MATCH', pattern, 'COUNT', 200);
      if (keys.length) await this.client.del(...keys);
      cursor = next;
    } while (cursor !== '0');
  }

  async onModuleDestroy() {
    await this.client.quit().catch(() => undefined);
  }
}
