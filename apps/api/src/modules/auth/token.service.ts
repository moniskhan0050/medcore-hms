import { HttpStatus, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Role } from '@prisma/client';
import { randomBytes, randomUUID } from 'node:crypto';
import { AppException } from '../../common/app-exception';
import { env } from '../../common/env';
import { RedisService } from '../../common/redis.service';
import type { TokenBundle } from './cookies';

interface RefreshPayload {
  sub: string;
  did: string;
  jti: string;
}

const rtKey = (userId: string, deviceId: string) => `rt:${userId}:${deviceId}`;

/**
 * Access + refresh token issuance with rotation. Each device holds exactly one valid refresh `jti`
 * in Redis; presenting any other (already-rotated) token is treated as theft and revokes every session.
 */
@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly redis: RedisService,
  ) {}

  async issue(user: { id: string; role: Role; hospitalId: string | null }, deviceId: string): Promise<TokenBundle> {
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, role: user.role, hid: user.hospitalId },
      { secret: env.jwtAccessSecret, expiresIn: env.accessTtlSec },
    );
    const jti = randomUUID();
    const refreshToken = await this.jwt.signAsync(
      { sub: user.id, did: deviceId, jti } satisfies RefreshPayload,
      { secret: env.jwtRefreshSecret, expiresIn: env.refreshTtlSec },
    );
    await this.redis.client.set(rtKey(user.id, deviceId), jti, 'EX', env.refreshTtlSec);
    return { accessToken, refreshToken, csrfToken: randomBytes(32).toString('hex') };
  }

  /** Consumes a refresh token exactly once (atomic GETDEL) and returns its owner. */
  async consume(refreshToken: string): Promise<{ userId: string; deviceId: string }> {
    const payload = await this.verify(refreshToken, false);
    const stored = await this.redis.client.getdel(rtKey(payload.sub, payload.did));
    if (stored !== payload.jti) {
      await this.revokeAll(payload.sub);
      throw new AppException('REFRESH_TOKEN_REUSED', 'Refresh token reuse detected; all sessions were revoked', HttpStatus.UNAUTHORIZED);
    }
    return { userId: payload.sub, deviceId: payload.did };
  }

  async revoke(refreshToken: string) {
    const payload = await this.verify(refreshToken, true).catch(() => null);
    if (payload) await this.redis.client.del(rtKey(payload.sub, payload.did));
  }

  revokeAll(userId: string) {
    return this.redis.deletePattern(`rt:${userId}:*`);
  }

  private async verify(token: string, ignoreExpiration: boolean): Promise<RefreshPayload> {
    try {
      return await this.jwt.verifyAsync<RefreshPayload>(token, { secret: env.jwtRefreshSecret, ignoreExpiration });
    } catch {
      throw new AppException('REFRESH_TOKEN_INVALID', 'Refresh token invalid or expired', HttpStatus.UNAUTHORIZED);
    }
  }
}
