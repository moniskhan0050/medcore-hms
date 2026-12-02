import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AppException } from './app-exception';
import { IS_PUBLIC_KEY, type AppRequest } from './decorators';

/**
 * Resolves the hospital scope for every authenticated request.
 * Non-SUPER_ADMIN users are pinned to the hospitalId in their account; any hospitalId in the route
 * or query must match it, and a hospitalId in the body is discarded (never trusted).
 */
@Injectable()
export class TenantGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [ctx.getHandler(), ctx.getClass()])) return true;
    const req = ctx.switchToHttp().getRequest<AppRequest>();
    const user = req.user;
    if (!user) throw new AppException('UNAUTHORIZED', 'Authentication required', HttpStatus.UNAUTHORIZED);

    const routeHospital = req.params?.hospitalId as string | undefined;
    const queryHospital = typeof req.query?.hospitalId === 'string' ? req.query.hospitalId : undefined;

    if (user.role === 'SUPER_ADMIN') {
      const bodyHospital = req.body && typeof req.body === 'object' ? (req.body as { hospitalId?: unknown }).hospitalId : undefined;
      req.tenantId = routeHospital ?? queryHospital ?? (typeof bodyHospital === 'string' ? bodyHospital : undefined);
      return true;
    }

    if (!user.hospitalId) throw new AppException('TENANT_MISMATCH', 'User is not assigned to a hospital', HttpStatus.FORBIDDEN);
    for (const claimed of [routeHospital, queryHospital]) {
      if (claimed && claimed !== user.hospitalId) {
        throw new AppException('TENANT_MISMATCH', 'Cross-hospital access is not allowed', HttpStatus.FORBIDDEN);
      }
    }
    if (req.body && typeof req.body === 'object' && 'hospitalId' in req.body) delete (req.body as Record<string, unknown>).hospitalId;
    req.tenantId = user.hospitalId;
    return true;
  }
}
