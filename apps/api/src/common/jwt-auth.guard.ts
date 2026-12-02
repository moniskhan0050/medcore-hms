import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { timingSafeEqual } from 'node:crypto';
import { AppException } from './app-exception';
import { IS_PUBLIC_KEY, type AppRequest } from './decorators';
import { env } from './env';
import { PrismaService } from './prisma.service';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export interface AccessPayload {
  sub: string;
  role: string;
  hid: string | null;
}

export function safeEqual(a: string | undefined, b: string | undefined): boolean {
  if (!a || !b) return false;
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** Verifies the 15-minute access JWT (Bearer header or httpOnly `at` cookie) and loads the live user. */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [ctx.getHandler(), ctx.getClass()])) return true;
    const req = ctx.switchToHttp().getRequest<AppRequest>();
    const header = req.headers.authorization;
    const bearer = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    const token = bearer ?? (req.cookies?.at as string | undefined);
    if (!token) throw new AppException('UNAUTHORIZED', 'Authentication required', HttpStatus.UNAUTHORIZED);

    let payload: AccessPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessPayload>(token, { secret: env.jwtAccessSecret });
    } catch {
      throw new AppException('UNAUTHORIZED', 'Access token invalid or expired', HttpStatus.UNAUTHORIZED);
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, role: true, hospitalId: true, deletedAt: true },
    });
    if (!user || user.deletedAt) throw new AppException('UNAUTHORIZED', 'Account disabled', HttpStatus.UNAUTHORIZED);

    const via = bearer ? 'bearer' : 'cookie';
    // Double-submit CSRF check: only ambient (cookie) credentials can be forged cross-site.
    if (via === 'cookie' && !SAFE_METHODS.has(req.method)) {
      if (!safeEqual(req.headers['x-csrf-token'] as string | undefined, req.cookies?.csrf as string | undefined)) {
        throw new AppException('CSRF_TOKEN_INVALID', 'Missing or invalid CSRF token', HttpStatus.FORBIDDEN);
      }
    }
    req.user = { id: user.id, email: user.email, role: user.role, hospitalId: user.hospitalId, via };
    return true;
  }
}
