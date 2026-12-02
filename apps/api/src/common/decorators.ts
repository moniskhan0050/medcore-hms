import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Role } from '@prisma/client';
import type { Request } from 'express';

export const IS_PUBLIC_KEY = 'isPublic';
/** Skips JwtAuthGuard, TenantGuard and RolesGuard. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const ROLES_KEY = 'roles';
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

export interface AuthContext {
  id: string;
  email: string;
  role: Role;
  hospitalId: string | null;
  /** How the access token arrived; cookie-authenticated mutations require a CSRF header. */
  via: 'bearer' | 'cookie';
}

export type AppRequest = Request & { user?: AuthContext; tenantId?: string; rawBody?: Buffer };

export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthContext => ctx.switchToHttp().getRequest<AppRequest>().user as AuthContext,
);

/** Hospital scope resolved by TenantGuard (undefined only for an unscoped SUPER_ADMIN). */
export const TenantId = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): string | undefined => ctx.switchToHttp().getRequest<AppRequest>().tenantId,
);
