import { HttpStatus, Injectable } from '@nestjs/common';
import { createHash, randomInt } from 'node:crypto';
import { AppException } from '../../common/app-exception';
import { safeEqual } from '../../common/jwt-auth.guard';
import { RedisService } from '../../common/redis.service';

const TTL_SEC = 10 * 60;
const MAX_ATTEMPTS = 5;
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

/** 6-digit one-time codes, stored only as SHA-256 hashes with a 10 minute TTL and 5 attempts. */
@Injectable()
export class OtpService {
  constructor(private readonly redis: RedisService) {}

  async issue(purpose: 'email' | 'phone', userId: string): Promise<string> {
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    await this.redis.client.set(`otp:${purpose}:${userId}`, sha(code), 'EX', TTL_SEC);
    await this.redis.client.del(`otp:${purpose}:${userId}:attempts`);
    return code;
  }

  async verify(purpose: 'email' | 'phone', userId: string, code: string) {
    const key = `otp:${purpose}:${userId}`;
    const attemptsKey = `${key}:attempts`;
    const attempts = await this.redis.client.incr(attemptsKey);
    if (attempts === 1) await this.redis.client.expire(attemptsKey, TTL_SEC);
    if (attempts > MAX_ATTEMPTS) {
      await this.redis.client.del(key);
      throw new AppException('INVALID_OTP', 'Too many attempts. Request a new code.', HttpStatus.TOO_MANY_REQUESTS);
    }
    const stored = await this.redis.client.get(key);
    if (!stored || !safeEqual(stored, sha(code))) {
      throw new AppException('INVALID_OTP', 'Invalid or expired verification code', HttpStatus.BAD_REQUEST);
    }
    await this.redis.client.del(key, attemptsKey);
  }
}
