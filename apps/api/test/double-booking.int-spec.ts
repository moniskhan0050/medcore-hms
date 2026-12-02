import request from 'supertest';
import { bearer, createTestApp, createWorld, login, nextSlot, type TestCtx, type World } from './helpers';

/** (c) SELECT … FOR UPDATE prevents double-booking a doctor and overlapping a patient across doctors. */
describe('Concurrent double-booking prevention', () => {
  let ctx: TestCtx;
  let w: World;

  beforeAll(async () => {
    ctx = await createTestApp();
    w = await createWorld(ctx.prisma);
  });
  afterAll(() => ctx.app.close());

  it('lets exactly one of 6 concurrent bookings for the same doctor slot succeed', async () => {
    const rc = await login(ctx.http, w.a.emails.reception);
    const slot = nextSlot();
    const results = await Promise.all(
      w.a.patients.map((p) =>
        request(ctx.http).post('/api/appointments').set(bearer(rc.token)).send({ doctorId: w.a.doctors[0].id, patientId: p.id, scheduledAt: slot }),
      ),
    );
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([201, 409, 409, 409, 409, 409]);
    expect(results.filter((r) => r.status === 409).every((r) => r.body.error.code === 'SLOT_UNAVAILABLE')).toBe(true);
    expect(await ctx.prisma.appointment.count({ where: { doctorId: w.a.doctors[0].id, scheduledAt: new Date(slot) } })).toBe(1);
  });

  it('blocks a patient from being booked with two doctors at the same time, even concurrently', async () => {
    const rc = await login(ctx.http, w.a.emails.reception);
    const slot = nextSlot();
    const results = await Promise.all(
      w.a.doctors.map((d) =>
        request(ctx.http).post('/api/appointments').set(bearer(rc.token)).send({ doctorId: d.id, patientId: w.a.patients[0].id, scheduledAt: slot }),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(results.find((r) => r.status === 409)!.body.error.code).toBe('PATIENT_OVERLAP');
  });

  it('frees the slot again after cancellation and invalidates the cached slots', async () => {
    const rc = await login(ctx.http, w.a.emails.reception);
    const slot = nextSlot();
    const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(slot));
    const before = await request(ctx.http).get(`/api/doctors/${w.a.doctors[1].id}/slots?date=${date}`).set(bearer(rc.token));
    expect(before.body.data.find((s: { start: string }) => s.start === slot).available).toBe(true);

    const booked = await request(ctx.http).post('/api/appointments').set(bearer(rc.token)).send({ doctorId: w.a.doctors[1].id, patientId: w.a.patients[2].id, scheduledAt: slot });
    expect(booked.status).toBe(201);
    const during = await request(ctx.http).get(`/api/doctors/${w.a.doctors[1].id}/slots?date=${date}`).set(bearer(rc.token));
    expect(during.body.data.find((s: { start: string }) => s.start === slot).available).toBe(false);

    await request(ctx.http).patch(`/api/appointments/${booked.body.data.id}/status`).set(bearer(rc.token)).send({ status: 'CANCELLED' }).expect(200);
    const again = await request(ctx.http).post('/api/appointments').set(bearer(rc.token)).send({ doctorId: w.a.doctors[1].id, patientId: w.a.patients[3].id, scheduledAt: slot });
    expect(again.status).toBe(201);
  });

  it('rejects times outside the doctor’s slots and in the past', async () => {
    const rc = await login(ctx.http, w.a.emails.reception);
    const offGrid = new Date(new Date(nextSlot()).getTime() + 10 * 60_000).toISOString();
    const res = await request(ctx.http).post('/api/appointments').set(bearer(rc.token)).send({ doctorId: w.a.doctors[0].id, patientId: w.a.patients[4].id, scheduledAt: offGrid });
    expect(res.body.error.code).toBe('OUTSIDE_AVAILABILITY');
    const past = await request(ctx.http).post('/api/appointments').set(bearer(rc.token)).send({ doctorId: w.a.doctors[0].id, patientId: w.a.patients[4].id, scheduledAt: '2020-01-01T03:30:00.000Z' });
    expect(past.status).toBe(400);
  });

  it('allows a receptionist emergency override and alerts the doctor instantly', async () => {
    const rc = await login(ctx.http, w.a.emails.reception);
    const slot = nextSlot();
    await request(ctx.http).post('/api/appointments').set(bearer(rc.token)).send({ doctorId: w.a.doctors[0].id, patientId: w.a.patients[0].id, scheduledAt: slot }).expect(201);
    const emergency = await request(ctx.http)
      .post('/api/appointments')
      .set(bearer(rc.token))
      .send({ doctorId: w.a.doctors[0].id, patientId: w.a.patients[5].id, scheduledAt: slot, isEmergency: true });
    expect(emergency.status).toBe(201);
    expect(emergency.body.data.isEmergency).toBe(true);
    const alert = await ctx.prisma.notification.findFirst({ where: { userId: w.a.doctors[0].userId, message: { startsWith: 'EMERGENCY' } } });
    expect(alert).not.toBeNull();
    expect(ctx.jobs.some((j) => j.name === 'sms')).toBe(true);
    const p = await login(ctx.http, w.a.patients[1].email);
    const patientEmergency = await request(ctx.http).post('/api/appointments').set(bearer(p.token)).send({ doctorId: w.a.doctors[0].id, scheduledAt: nextSlot(), isEmergency: true });
    expect(patientEmergency.status).toBe(403);
  });

  it('queues 24h and 1h reminders for future bookings', async () => {
    const reminderJobs = ctx.jobs.filter((j) => j.name === 'appointment-reminder');
    expect(reminderJobs.length).toBeGreaterThan(0);
    expect(new Set(reminderJobs.map((j) => (j.data as { kind: string }).kind))).toEqual(new Set(['24h', '1h']));
  });
});
