import request from 'supertest';
import { createTestApp, createWorld, login, type TestCtx, type World } from './helpers';

/** (d) Refresh token rotation with reuse detection, httpOnly cookies and CSRF. */
describe('Refresh token rotation & reuse rejection', () => {
  let ctx: TestCtx;
  let w: World;

  beforeAll(async () => {
    ctx = await createTestApp();
    w = await createWorld(ctx.prisma);
  });
  afterAll(() => ctx.app.close());

  const refresh = (cookies: string[], csrf?: string) => {
    const req = request(ctx.http).post('/api/auth/refresh').set('Cookie', cookies);
    return csrf ? req.set('x-csrf-token', csrf) : req;
  };
  const csrfOf = (cookie: string) => cookie.split('=')[1];

  it('sets httpOnly SameSite=Strict cookies on login', async () => {
    const s = await login(ctx.http, w.a.emails.admin);
    const rt = s.cookies.find((c) => c.startsWith('rt='))!;
    expect(rt).toMatch(/HttpOnly/i);
    expect(rt).toMatch(/SameSite=Strict/i);
    expect(rt).toMatch(/Path=\/api\/auth/);
    expect(s.cookies.find((c) => c.startsWith('csrf='))).not.toMatch(/HttpOnly/i);
  });

  it('rotates on refresh, rejects reuse of the old token and revokes the whole family', async () => {
    const s = await login(ctx.http, w.a.emails.reception);
    const rt1 = s.cookie('rt');
    const csrf1 = s.cookie('csrf');

    const first = await refresh([rt1, csrf1], csrfOf(csrf1));
    expect(first.status).toBe(200);
    const cookies2 = first.headers['set-cookie'] as unknown as string[];
    const rt2 = cookies2.find((c) => c.startsWith('rt='))!.split(';')[0];
    const csrf2 = cookies2.find((c) => c.startsWith('csrf='))!.split(';')[0];
    expect(rt2).not.toBe(rt1);

    const reuse = await refresh([rt1, csrf1], csrfOf(csrf1));
    expect(reuse.status).toBe(401);
    expect(reuse.body.error.code).toBe('REFRESH_TOKEN_REUSED');

    const afterTheft = await refresh([rt2, csrf2], csrfOf(csrf2));
    expect(afterTheft.status).toBe(401);
  });

  it('requires the CSRF header when refreshing with the cookie', async () => {
    const s = await login(ctx.http, w.a.emails.nurse);
    const res = await refresh([s.cookie('rt'), s.cookie('csrf')]);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF_TOKEN_INVALID');
  });

  it('revokes the refresh token on logout', async () => {
    const s = await login(ctx.http, w.a.emails.pharmacy);
    const csrf = s.cookie('csrf');
    await request(ctx.http).post('/api/auth/logout').set('Cookie', [s.cookie('rt'), csrf]).set('x-csrf-token', csrfOf(csrf)).expect(200);
    const res = await refresh([s.cookie('rt'), csrf], csrfOf(csrf));
    expect(res.status).toBe(401);
  });

  it('rejects a forged refresh token', async () => {
    const res = await request(ctx.http).post('/api/auth/refresh').send({ refreshToken: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.bad' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('REFRESH_TOKEN_INVALID');
  });

  it('authenticates via the access cookie but demands CSRF for cookie mutations', async () => {
    const s = await login(ctx.http, w.a.emails.admin);
    const me = await request(ctx.http).get('/api/auth/me').set('Cookie', [s.cookie('at')]);
    expect(me.status).toBe(200);
    expect(me.body.data.permissions).toContain('analytics.read');
    const noCsrf = await request(ctx.http).post('/api/rooms').set('Cookie', [s.cookie('at'), s.cookie('csrf')]).send({});
    expect(noCsrf.body.error.code).toBe('CSRF_TOKEN_INVALID');
  });

  it('never returns the refresh token in a response body and rejects bad credentials uniformly', async () => {
    const ok = await request(ctx.http).post('/api/auth/login').send({ email: w.a.emails.admin, password: 'Test@12345' });
    expect(JSON.stringify(ok.body)).not.toContain(ok.headers['set-cookie'][1]?.split(';')[0].split('=')[1] ?? 'unused');
    const wrong = await request(ctx.http).post('/api/auth/login').send({ email: w.a.emails.admin, password: 'nope12345' });
    const unknown = await request(ctx.http).post('/api/auth/login').send({ email: 'ghost@nowhere.test', password: 'nope12345' });
    expect(wrong.status).toBe(401);
    expect(unknown.body).toEqual(wrong.body);
  });
});
