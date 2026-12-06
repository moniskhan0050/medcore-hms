import request from 'supertest';
import { bearer, createTestApp, createWorld, login, nextSlot, type TestCtx, type World } from './helpers';

/** (a) Cross-hospital tenancy isolation + the 9-role RBAC matrix. */
describe('Tenancy isolation & RBAC', () => {
  let ctx: TestCtx;
  let w: World;

  beforeAll(async () => {
    ctx = await createTestApp();
    w = await createWorld(ctx.prisma);
  });
  afterAll(() => ctx.app.close());

  it('rejects a foreign hospitalId in the route or query with TENANT_MISMATCH', async () => {
    const ha = await login(ctx.http, w.a.emails.admin);
    const route = await request(ctx.http).get(`/api/hospitals/${w.b.id}/departments`).set(bearer(ha.token));
    expect(route.status).toBe(403);
    expect(route.body).toEqual({ success: false, error: { code: 'TENANT_MISMATCH', message: expect.any(String) } });
    const query = await request(ctx.http).get(`/api/doctors?hospitalId=${w.b.id}`).set(bearer(ha.token));
    expect(query.status).toBe(403);
  });

  it('never leaks another hospital’s records by id', async () => {
    const ha = await login(ctx.http, w.a.emails.admin);
    const dr = await login(ctx.http, w.a.doctors[0].email);
    const rc = await login(ctx.http, w.a.emails.reception);
    expect((await request(ctx.http).get(`/api/patients/${w.b.patients[0].id}`).set(bearer(ha.token))).status).toBe(404);
    expect((await request(ctx.http).get(`/api/doctors/${w.b.doctors[0].id}`).set(bearer(ha.token))).status).toBe(404);
    expect((await request(ctx.http).get(`/api/medical-records/${w.b.patients[0].id}`).set(bearer(dr.token))).status).toBe(404);
    const booking = await request(ctx.http)
      .post('/api/appointments')
      .set(bearer(rc.token))
      .send({ doctorId: w.b.doctors[0].id, patientId: w.a.patients[0].id, scheduledAt: new Date(Date.now() + 86_400_000).toISOString() });
    expect(booking.status).toBe(404);
  });

  it('ignores hospitalId in the request body (always uses the JWT tenant)', async () => {
    const ha = await login(ctx.http, w.a.emails.admin);
    const res = await request(ctx.http)
      .post('/api/rooms')
      .set(bearer(ha.token))
      .send({ hospitalId: w.b.id, departmentId: w.a.departmentId, roomNumber: 'ICU-9', type: 'ICU', dailyRate: 9000 });
    expect(res.status).toBe(201);
    expect(res.body.data.hospitalId).toBe(w.a.id);
  });

  it('lists only the caller’s hospital and lets SUPER_ADMIN choose any', async () => {
    const ha = await login(ctx.http, w.a.emails.admin);
    const own = await request(ctx.http).get('/api/doctors').set(bearer(ha.token));
    expect(own.body.data.every((d: { hospitalId: string }) => d.hospitalId === w.a.id)).toBe(true);
    expect(own.body.meta).toMatchObject({ page: 1, total: 2 });
    const sa = await login(ctx.http, w.superAdminEmail);
    const other = await request(ctx.http).get(`/api/doctors?hospitalId=${w.b.id}`).set(bearer(sa.token));
    expect(other.status).toBe(200);
    expect(other.body.data.map((d: { hospitalId: string }) => d.hospitalId)).toEqual([w.b.id, w.b.id]);
  });

  it('writes an audit log with user and IP for mutations', async () => {
    const ha = await login(ctx.http, w.a.emails.admin);
    const res = await request(ctx.http).post(`/api/hospitals/${w.a.id}/departments`).set(bearer(ha.token)).send({ name: 'Cardiology' });
    expect(res.status).toBe(201);
    const log = await ctx.prisma.auditLog.findFirst({ where: { entityId: res.body.data.id } });
    expect(log).toMatchObject({ userId: ha.user.id, hospitalId: w.a.id, action: 'CREATE', entityType: 'Hospitals' });
    expect(log?.ipAddress).toBeTruthy();
  });

  it('lets a doctor work in several departments, all inside their own hospital', async () => {
    const ha = await login(ctx.http, w.a.emails.admin);
    const rc = await login(ctx.http, w.a.emails.reception);
    const doctor = w.a.doctors[1];
    const extra = (await request(ctx.http).post(`/api/hospitals/${w.a.id}/departments`).set(bearer(ha.token)).send({ name: 'Emergency Medicine' }).expect(201)).body.data;

    const foreign = await request(ctx.http).patch(`/api/doctors/${doctor.id}`).set(bearer(ha.token)).send({ additionalDepartmentIds: [w.b.departmentId] });
    expect(foreign.status).toBe(404);
    const updated = await request(ctx.http).patch(`/api/doctors/${doctor.id}`).set(bearer(ha.token)).send({ additionalDepartmentIds: [extra.id] }).expect(200);
    expect(updated.body.data.additionalDepartments.map((d: { id: string }) => d.id)).toEqual([extra.id]);
    const listed = await request(ctx.http).get(`/api/doctors?departmentId=${extra.id}`).set(bearer(rc.token));
    expect(listed.body.data.map((d: { id: string }) => d.id)).toEqual([doctor.id]);

    const book = (departmentId: string) =>
      request(ctx.http).post('/api/appointments').set(bearer(rc.token)).send({ doctorId: doctor.id, patientId: w.a.patients[5].id, scheduledAt: nextSlot(), departmentId });
    expect((await book(w.b.departmentId)).status).toBe(400);
    const booked = await book(extra.id);
    expect(booked.status).toBe(201);
    expect(booked.body.data.department.id).toBe(extra.id);
  });

  it.each([
    ['PATIENT', 'patient', 'post', '/api/medical-records', 403],
    ['NURSE', 'nurse', 'post', '/api/pharmacy/dispense/x', 403],
    ['RECEPTIONIST', 'reception', 'get', '/api/analytics/revenue', 403],
    ['ACCOUNTANT', 'accounts', 'get', '/api/analytics/revenue', 200],
    ['LAB_TECHNICIAN', 'lab', 'post', '/api/appointments', 403],
    ['PHARMACIST', 'pharmacy', 'get', '/api/hospitals', 403],
    ['DOCTOR', 'doctor', 'post', '/api/invoices', 403],
    ['HOSPITAL_ADMIN', 'admin', 'get', '/api/analytics/kpis', 200],
    ['NURSE', 'nurse', 'get', '/api/rooms', 200],
  ] as const)('%s (%s): %s %s returns %i', async (_role, who, method, path, status) => {
    const email = who === 'patient' ? w.a.patients[0].email : who === 'doctor' ? w.a.doctors[0].email : w.a.emails[who];
    const s = await login(ctx.http, email);
    const res = await request(ctx.http)[method](path).set(bearer(s.token)).send({});
    expect(res.status).toBe(status);
  });

  it('requires authentication on protected routes', async () => {
    const res = await request(ctx.http).get('/api/patients');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });
});
