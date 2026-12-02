import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthContext } from './decorators';
import { RolesGuard } from './roles.guard';
import { TenantGuard } from './tenant.guard';

function ctx(req: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => () => undefined,
    getClass: () => class {},
  } as unknown as ExecutionContext;
}

const user = (role: AuthContext['role'], hospitalId: string | null = 'h1'): AuthContext => ({ id: 'u', email: 'e', role, hospitalId, via: 'bearer' });

describe('TenantGuard', () => {
  const reflector = { getAllAndOverride: () => false } as unknown as Reflector;
  const guard = new TenantGuard(reflector);

  it('pins non-admin users to their own hospital and strips body.hospitalId', () => {
    const req = { user: user('RECEPTIONIST'), params: {}, query: {}, body: { hospitalId: 'h2', name: 'x' } } as Record<string, unknown>;
    expect(guard.canActivate(ctx(req))).toBe(true);
    expect(req.tenantId).toBe('h1');
    expect(req.body).toEqual({ name: 'x' });
  });

  it.each([
    ['route', { params: { hospitalId: 'h2' }, query: {} }],
    ['query', { params: {}, query: { hospitalId: 'h2' } }],
  ])('rejects a foreign hospitalId in the %s', (_where, extra) => {
    expect(() => guard.canActivate(ctx({ user: user('DOCTOR'), body: {}, ...extra }))).toThrow(
      expect.objectContaining({ code: 'TENANT_MISMATCH' }),
    );
  });

  it('lets SUPER_ADMIN choose any hospital', () => {
    const req = { user: user('SUPER_ADMIN', null), params: {}, query: { hospitalId: 'h9' }, body: {} } as Record<string, unknown>;
    expect(guard.canActivate(ctx(req))).toBe(true);
    expect(req.tenantId).toBe('h9');
  });
});

describe('RolesGuard', () => {
  const guardWith = (roles: string[] | undefined) =>
    new RolesGuard({ getAllAndOverride: (key: string) => (key === 'roles' ? roles : false) } as unknown as Reflector);

  it('allows listed roles and rejects others', () => {
    expect(guardWith(['DOCTOR']).canActivate(ctx({ user: user('DOCTOR') }))).toBe(true);
    expect(() => guardWith(['DOCTOR']).canActivate(ctx({ user: user('PATIENT') }))).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
  });

  it('allows any authenticated role when no @Roles is declared', () => {
    expect(guardWith(undefined).canActivate(ctx({ user: user('PATIENT') }))).toBe(true);
  });
});
