import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '@prisma/client';
import { AppException } from './app-exception';
import { IS_PUBLIC_KEY, ROLES_KEY, type AppRequest } from './decorators';

/** Enforces @Roles() from MEDCORE_API_MATRIX.md. Endpoints without @Roles accept any authenticated role. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) return true;
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, targets);
    if (!roles?.length) return true;
    const user = ctx.switchToHttp().getRequest<AppRequest>().user;
    if (user && roles.includes(user.role)) return true;
    throw new AppException('FORBIDDEN', 'Your role is not permitted to perform this action', HttpStatus.FORBIDDEN);
  }
}
