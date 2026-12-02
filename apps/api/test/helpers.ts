import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { Prisma, type Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { env } from '../src/common/env';
import { PdfService } from '../src/common/pdf.service';
import { PrismaService } from '../src/common/prisma.service';
import { QueueService } from '../src/common/queue.service';
import { zonedInfo, zonedToUtc } from '../src/common/time';

export const PASSWORD = 'Test@12345';
type Http = ReturnType<NestExpressApplication['getHttpServer']>;

export interface TestCtx {
  app: NestExpressApplication;
  http: Http;
  prisma: PrismaService;
  jobs: { name: string; data: unknown }[];
}

/** Real AppModule; only the BullMQ facade (records jobs) and Chromium (stub PDF) are replaced. */
export async function createTestApp(): Promise<TestCtx> {
  const jobs: TestCtx['jobs'] = [];
  const fakeQueue = {
    add: async (name: string, data: unknown) => void jobs.push({ name, data }),
    schedule: async () => undefined,
    registerHandler: () => undefined,
    startWorkers: () => undefined,
    onModuleDestroy: async () => undefined,
  };
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(QueueService)
    .useValue(fakeQueue)
    .overrideProvider(PdfService)
    .useValue({ render: async () => Buffer.from('%PDF-1.4\n% medcore test\n%%EOF'), onModuleDestroy: async () => undefined })
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ rawBody: true, logger: ['error'] });
  configureApp(app);
  await app.init();
  return { app, http: app.getHttpServer(), prisma: app.get(PrismaService), jobs };
}

export async function resetDb(prisma: PrismaService) {
  const tables = Object.values(Prisma.ModelName).map((n) => `"${n}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables} RESTART IDENTITY CASCADE`);
}

type StaffKey = 'admin' | 'reception' | 'nurse' | 'lab' | 'labSenior' | 'pharmacy' | 'accounts';
export interface HospitalFixture {
  id: string;
  slug: string;
  departmentId: string;
  roomId: string;
  emails: Record<StaffKey, string>;
  doctors: { id: string; userId: string; email: string }[];
  patients: { id: string; userId: string; email: string }[];
  labTests: { id: string; name: string; price: string }[];
}
export interface World {
  superAdminEmail: string;
  a: HospitalFixture;
  b: HospitalFixture;
}

let passwordHash: string | undefined;

/** Two hospitals, each with every staff role, 2 doctors (bookable 00:00–23:30 daily), 6 patients and 2 lab tests. */
export async function createWorld(prisma: PrismaService): Promise<World> {
  await resetDb(prisma);
  passwordHash ??= await bcrypt.hash(PASSWORD, env.bcryptRounds);
  const hash = passwordHash;
  await prisma.user.create({ data: { email: 'sa@test.dev', fullName: 'Super Admin', passwordHash: hash, role: 'SUPER_ADMIN', isEmailVerified: true } });

  const make = async (slug: string): Promise<HospitalFixture> => {
    const h = await prisma.hospital.create({ data: { name: `Hospital ${slug}`, slug, isVerified: true } });
    const dept = await prisma.department.create({ data: { hospitalId: h.id, name: 'General Medicine' } });
    const room = await prisma.room.create({ data: { hospitalId: h.id, departmentId: dept.id, roomNumber: 'W-1', type: 'WARD', dailyRate: '2500.00' } });
    const staff: [StaffKey, Role][] = [
      ['admin', 'HOSPITAL_ADMIN'],
      ['reception', 'RECEPTIONIST'],
      ['nurse', 'NURSE'],
      ['lab', 'LAB_TECHNICIAN'],
      ['labSenior', 'LAB_TECHNICIAN'],
      ['pharmacy', 'PHARMACIST'],
      ['accounts', 'ACCOUNTANT'],
    ];
    const emails = {} as Record<StaffKey, string>;
    for (const [key, role] of staff) {
      const email = `${key.toLowerCase()}@${slug}.test`;
      await prisma.user.create({ data: { hospitalId: h.id, email, fullName: `${key} ${slug}`, passwordHash: hash, role, isEmailVerified: true } });
      emails[key] = email;
    }
    const doctors: HospitalFixture['doctors'] = [];
    for (let i = 1; i <= 2; i++) {
      const email = `doctor${i}@${slug}.test`;
      const d = await prisma.doctor.create({
        data: {
          hospital: { connect: { id: h.id } },
          department: { connect: { id: dept.id } },
          specialisation: 'General Physician',
          consultationFee: '500.00',
          user: { create: { hospitalId: h.id, email, phone: `+9190000${slug.length}000${i}`, fullName: `Dr ${i} ${slug}`, passwordHash: hash, role: 'DOCTOR', isEmailVerified: true } },
          availabilities: { create: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({ dayOfWeek, startTime: '00:00', endTime: '23:30', slotDurationMin: 30 })) },
        },
      });
      doctors.push({ id: d.id, userId: d.userId, email });
    }
    const patients: HospitalFixture['patients'] = [];
    for (let i = 1; i <= 6; i++) {
      const email = `patient${i}@${slug}.test`;
      const p = await prisma.patient.create({
        data: {
          hospital: { connect: { id: h.id } },
          gender: i % 2 ? 'MALE' : 'FEMALE',
          user: { create: { hospitalId: h.id, email, phone: `+9198000${slug.length}00${i}`, fullName: `Patient ${i} ${slug}`, passwordHash: hash, role: 'PATIENT', isEmailVerified: true } },
        },
      });
      patients.push({ id: p.id, userId: p.userId, email });
    }
    const labTests: HospitalFixture['labTests'] = [];
    for (const [name, m, f, price] of [
      ['Haemoglobin', '13.0-17.5', '12.0-15.5', '200.00'],
      ['HbA1c', '<5.7', '<5.7', '450.00'],
    ]) {
      const t = await prisma.labTest.create({ data: { hospitalId: h.id, name, unit: 'u', referenceRangeMale: m, referenceRangeFemale: f, price } });
      labTests.push({ id: t.id, name: t.name, price: t.price.toFixed(2) });
    }
    return { id: h.id, slug, departmentId: dept.id, roomId: room.id, emails, doctors, patients, labTests };
  };

  return { superAdminEmail: 'sa@test.dev', a: await make('alpha'), b: await make('beta') };
}

let slotCounter = 0;
/** A fresh, slot-aligned future time (2+ days ahead, so both 24h and 1h reminders apply) in the hospital timezone. */
export function nextSlot(): string {
  const n = slotCounter++;
  const today = zonedInfo(new Date(), env.hospitalTz).date;
  const date = new Date(Date.parse(`${today}T00:00:00Z`) + (2 + Math.floor(n / 40)) * 86_400_000).toISOString().slice(0, 10);
  return zonedToUtc(date, 60 + (n % 40) * 30, env.hospitalTz).toISOString();
}

export interface Session {
  token: string;
  cookies: string[];
  cookie: (name: string) => string;
  user: { id: string; role: Role; patientId: string | null };
}

export async function login(http: Http, email: string, password = PASSWORD): Promise<Session> {
  const res = await request(http).post('/api/auth/login').send({ email, password });
  if (res.status !== 200) throw new Error(`login ${email} failed: ${res.status} ${JSON.stringify(res.body)}`);
  const cookies = res.headers['set-cookie'] as unknown as string[];
  return {
    token: res.body.data.accessToken,
    cookies,
    user: res.body.data.user,
    cookie: (name) => cookies.find((c) => c.startsWith(`${name}=`))!.split(';')[0],
  };
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

/** Receptionist books → doctor starts the visit → doctor writes the encrypted medical record. */
export async function startVisit(ctx: TestCtx, h: HospitalFixture, opts: { patient?: number; doctor?: number } = {}) {
  const doctor = h.doctors[opts.doctor ?? 0];
  const patient = h.patients[opts.patient ?? 0];
  const rc = await login(ctx.http, h.emails.reception);
  const dr = await login(ctx.http, doctor.email);
  const appt = await request(ctx.http).post('/api/appointments').set(bearer(rc.token)).send({ doctorId: doctor.id, patientId: patient.id, scheduledAt: nextSlot() });
  if (appt.status !== 201) throw new Error(`booking failed ${JSON.stringify(appt.body)}`);
  const appointmentId = appt.body.data.id as string;
  const started = await request(ctx.http).patch(`/api/appointments/${appointmentId}/status`).set(bearer(dr.token)).send({ status: 'IN_PROGRESS' });
  if (started.status !== 200) throw new Error(`start failed ${JSON.stringify(started.body)}`);
  const rec = await request(ctx.http)
    .post('/api/medical-records')
    .set(bearer(dr.token))
    .send({
      appointmentId,
      vitals: { bp: '120/80', pulse: 72, heightCm: 170, weightKg: 70 },
      chiefComplaint: 'Fever for two days',
      icd10Code: 'R50.9',
      diagnosis: 'Viral fever',
      differentialDiagnosis: 'Dengue; typhoid',
      treatmentPlan: 'Rest, fluids and paracetamol',
    });
  if (rec.status !== 201) throw new Error(`record failed ${JSON.stringify(rec.body)}`);
  return { rc, dr, doctor, patient, appointmentId, recordId: rec.body.data.id as string };
}

export async function addMedicine(
  prisma: PrismaService,
  hospitalId: string,
  name: string,
  batches: { batchNumber: string; quantity: number; mfgDaysAgo: number; expiresInDays: number; mrp: string }[],
) {
  const day = 86_400_000;
  return prisma.medicine.create({
    data: {
      hospitalId,
      name,
      form: 'TABLET',
      reorderLevel: 5,
      batches: {
        create: batches.map((b) => ({
          batchNumber: b.batchNumber,
          quantity: b.quantity,
          mfgDate: new Date(Date.now() - b.mfgDaysAgo * day),
          expiryDate: new Date(Date.now() + b.expiresInDays * day),
          unitCost: '1.00',
          mrp: b.mrp,
        })),
      },
    },
    include: { batches: true },
  });
}
