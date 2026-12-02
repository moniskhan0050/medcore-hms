/* MedCore HMS demo seed: 2 verified hospitals, 8 doctors, 30 patients, 14-day history,
 * lab catalogue and medicine batches (incl. expiring-soon and expired stock). Idempotent: truncates first. */
import { Prisma, PrismaClient, type DosageFrequency, type Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { env } from '../src/common/env';
import { zonedInfo, zonedToUtc } from '../src/common/time';
import { unitsNeeded } from '../src/modules/pharmacy/fifo';
import { buildLines, sumLines, type LineInput } from '../src/modules/billing/invoice-lines';
import { isAbnormal } from '../src/modules/lab/reference-range';
import { computeBmi } from '../src/modules/emr/clinical';

export const DEMO_PASSWORD = 'MedCore@123';
const prisma = new PrismaClient();
const tz = env.hospitalTz;
const DAY = 24 * 60 * 60 * 1000;

let rngState = 42;
const rand = () => ((rngState = (rngState * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = <T>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)];
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

async function encrypt(values: string[]): Promise<string[]> {
  const rows = await prisma.$queryRaw<{ v: string }[]>`
    SELECT armor(pgp_sym_encrypt(t.x, ${env.pgcryptoKey})) AS v FROM unnest(${values}::text[]) WITH ORDINALITY AS t(x, i) ORDER BY t.i`;
  return rows.map((r) => r.v);
}

const HOSPITALS = [
  {
    name: 'CityCare Multispeciality Hospital',
    slug: 'citycare',
    phone: '+918040001000',
    email: 'contact@citycare.dev',
    address: { line1: '12 MG Road', city: 'Bengaluru', state: 'Karnataka', postalCode: '560001' },
    doctors: [
      ['Dr. Ananya Rao', 'General Medicine', 'General Physician', 500],
      ['Dr. Vikram Mehta', 'Cardiology', 'Cardiologist', 1200],
      ['Dr. Priya Nair', 'Paediatrics', 'Paediatrician', 700],
      ['Dr. Arjun Kulkarni', 'Orthopaedics', 'Orthopaedic Surgeon', 1000],
    ],
  },
  {
    name: 'Sunrise General Hospital',
    slug: 'sunrise',
    phone: '+912040002000',
    email: 'contact@sunrise.dev',
    address: { line1: '88 FC Road', city: 'Pune', state: 'Maharashtra', postalCode: '411004' },
    doctors: [
      ['Dr. Rohan Deshpande', 'General Medicine', 'General Physician', 450],
      ['Dr. Kavya Iyer', 'Dermatology', 'Dermatologist', 800],
      ['Dr. Sameer Joshi', 'Cardiology', 'Cardiologist', 1100],
      ['Dr. Neha Patil', 'Paediatrics', 'Paediatrician', 650],
    ],
  },
] as const;

const DEPARTMENTS = ['General Medicine', 'Cardiology', 'Paediatrics', 'Orthopaedics', 'Dermatology', 'Pathology'];
const STAFF: [Role, string, string][] = [
  ['HOSPITAL_ADMIN', 'admin', 'Hospital Admin'],
  ['NURSE', 'nurse', 'Head Nurse'],
  ['RECEPTIONIST', 'reception', 'Front Desk'],
  ['LAB_TECHNICIAN', 'lab', 'Lab Technician'],
  ['LAB_TECHNICIAN', 'lab.senior', 'Senior Lab Technician'],
  ['PHARMACIST', 'pharmacy', 'Pharmacist'],
  ['ACCOUNTANT', 'accounts', 'Accountant'],
];
const PATIENT_NAMES = [
  'Aarav Sharma', 'Diya Patel', 'Kabir Singh', 'Ishita Gupta', 'Reyansh Reddy', 'Saanvi Joshi', 'Vihaan Verma', 'Anika Das',
  'Aditya Menon', 'Myra Kapoor', 'Arnav Bose', 'Kiara Shetty', 'Dhruv Malhotra', 'Riya Chatterjee', 'Krishna Pillai',
];
const LAB_TESTS = [
  ['Haemoglobin', 'g/dL', '13.0-17.5', '12.0-15.5', 200],
  ['Fasting Blood Sugar', 'mg/dL', '70-100', '70-100', 150],
  ['HbA1c', '%', '<5.7', '<5.7', 450],
  ['Total Cholesterol', 'mg/dL', '<200', '<200', 350],
  ['TSH', 'mIU/L', '0.4-4.0', '0.4-4.0', 400],
  ['Serum Creatinine', 'mg/dL', '0.7-1.3', '0.6-1.1', 250],
  ['WBC Count', 'x10^3/uL', '4.0-11.0', '4.0-11.0', 180],
  ['Platelet Count', 'x10^3/uL', '150-450', '150-450', 180],
  ['Vitamin D (25-OH)', 'ng/mL', '30-100', '30-100', 1200],
  ['Dengue NS1 Antigen', '', 'Negative', 'Negative', 600],
] as const;
const MEDICINES = [
  ['Paracetamol 500mg', 'Paracetamol', 'TABLET', 2.5],
  ['Amoxicillin 500mg', 'Amoxicillin', 'CAPSULE', 8],
  ['Metformin 500mg', 'Metformin', 'TABLET', 3],
  ['Amlodipine 5mg', 'Amlodipine', 'TABLET', 4],
  ['Atorvastatin 10mg', 'Atorvastatin', 'TABLET', 6],
  ['Azithromycin 500mg', 'Azithromycin', 'TABLET', 22],
  ['Cetirizine 10mg', 'Cetirizine', 'TABLET', 2],
  ['Pantoprazole 40mg', 'Pantoprazole', 'TABLET', 7],
  ['Ibuprofen 400mg', 'Ibuprofen', 'TABLET', 3],
  ['Salbutamol Syrup 100ml', 'Salbutamol', 'SYRUP', 65],
  ['Ondansetron 4mg Injection', 'Ondansetron', 'INJECTION', 35],
  ['Clobetasol Cream 0.05%', 'Clobetasol', 'TOPICAL', 90],
] as const;
const CASES = [
  { complaint: 'Fever and body ache for 3 days', icd: 'R50.9', dx: 'Viral fever', plan: 'Rest, fluids, antipyretics; review in 3 days', meds: ['Paracetamol 500mg'], labs: ['WBC Count', 'Platelet Count', 'Dengue NS1 Antigen'] },
  { complaint: 'Increased thirst and frequent urination', icd: 'E11.9', dx: 'Type 2 diabetes mellitus', plan: 'Start metformin, diet counselling, HbA1c in 3 months', meds: ['Metformin 500mg'], labs: ['Fasting Blood Sugar', 'HbA1c'] },
  { complaint: 'Headache and dizziness', icd: 'I10', dx: 'Essential hypertension', plan: 'Amlodipine 5mg daily, low-salt diet, home BP log', meds: ['Amlodipine 5mg'], labs: ['Serum Creatinine', 'Total Cholesterol'] },
  { complaint: 'Sore throat and cough', icd: 'J02.9', dx: 'Acute pharyngitis', plan: 'Antibiotic course, warm saline gargles', meds: ['Azithromycin 500mg', 'Paracetamol 500mg'], labs: [] },
  { complaint: 'Acidity and upper abdominal pain', icd: 'K29.70', dx: 'Gastritis', plan: 'PPI for 2 weeks, avoid spicy food', meds: ['Pantoprazole 40mg'], labs: ['Haemoglobin'] },
  { complaint: 'Sneezing and itchy eyes', icd: 'J30.9', dx: 'Allergic rhinitis', plan: 'Antihistamine at night, avoid allergens', meds: ['Cetirizine 10mg'], labs: [] },
  { complaint: 'Fatigue and weight gain', icd: 'E03.9', dx: 'Hypothyroidism (suspected)', plan: 'Thyroid profile, review with reports', meds: [], labs: ['TSH', 'Haemoglobin', 'Vitamin D (25-OH)'] },
  { complaint: 'Knee pain on climbing stairs', icd: 'M17.9', dx: 'Osteoarthritis of knee', plan: 'NSAID as needed, physiotherapy', meds: ['Ibuprofen 400mg'], labs: ['Vitamin D (25-OH)'] },
] as const;
const FREQS: DosageFrequency[] = ['OD', 'BD', 'TDS'];

async function main() {
  const tables = Object.values(Prisma.ModelName).map((n) => `"${n}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables} RESTART IDENTITY CASCADE`);
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, env.bcryptRounds);
  const today = zonedInfo(new Date(), tz).date;

  await prisma.user.create({
    data: { email: 'superadmin@medcore.dev', fullName: 'Platform Super Admin', passwordHash, role: 'SUPER_ADMIN', isEmailVerified: true },
  });

  for (const h of HOSPITALS) {
    const hospital = await prisma.hospital.create({
      data: { name: h.name, slug: h.slug, phone: h.phone, email: h.email, isVerified: true, address: { create: h.address } },
    });
    const depts = new Map<string, string>();
    for (const name of DEPARTMENTS) {
      const d = await prisma.department.create({ data: { hospitalId: hospital.id, name, description: `${name} department` } });
      depts.set(name, d.id);
    }

    const rooms = [
      ...['101', '102', '103'].map((n) => ({ roomNumber: `OPD-${n}`, type: 'OPD' as const, dailyRate: 0, dept: 'General Medicine' })),
      ...Array.from({ length: 8 }, (_, i) => ({ roomNumber: `W-${201 + i}`, type: 'WARD' as const, dailyRate: 2500, dept: 'General Medicine' })),
      ...Array.from({ length: 4 }, (_, i) => ({ roomNumber: `ICU-${301 + i}`, type: 'ICU' as const, dailyRate: 9000, dept: 'Cardiology' })),
      { roomNumber: 'OT-401', type: 'OT' as const, dailyRate: 15000, dept: 'Orthopaedics' },
    ];
    const roomIds: string[] = [];
    for (const [i, r] of rooms.entries()) {
      const room = await prisma.room.create({
        data: { hospitalId: hospital.id, departmentId: depts.get(r.dept)!, roomNumber: r.roomNumber, type: r.type, dailyRate: r.dailyRate, isOccupied: r.type !== 'OPD' && i % 3 === 0 },
      });
      if (r.type === 'WARD') roomIds.push(room.id);
    }

    const staff: Record<string, string> = {};
    for (const [role, local, title] of STAFF) {
      const u = await prisma.user.create({
        data: {
          hospitalId: hospital.id,
          email: `${local}@${h.slug}.dev`,
          fullName: `${title} (${h.name.split(' ')[0]})`,
          phone: `+9190000${String(Object.keys(staff).length).padStart(5, '0')}`,
          passwordHash,
          role,
          isEmailVerified: true,
        },
      });
      staff[local] = u.id;
    }

    const doctors: { id: string; userId: string; fee: number; name: string }[] = [];
    for (const [i, [fullName, dept, specialisation, fee]] of h.doctors.entries()) {
      const d = await prisma.doctor.create({
        data: {
          hospital: { connect: { id: hospital.id } },
          department: { connect: { id: depts.get(dept)! } },
          specialisation,
          licenseNumber: `KMC-${h.slug.toUpperCase()}-${1001 + i}`,
          consultationFee: fee,
          user: {
            create: { hospitalId: hospital.id, email: `doctor${i + 1}@${h.slug}.dev`, fullName, phone: `+9191111${h.slug === 'citycare' ? 0 : 1}000${i}`, passwordHash, role: 'DOCTOR', isEmailVerified: true },
          },
          availabilities: {
            create: [1, 2, 3, 4, 5, 6].flatMap((dayOfWeek) => [
              { dayOfWeek, startTime: '09:00', endTime: '13:00', slotDurationMin: 30 },
              ...(dayOfWeek !== 6 ? [{ dayOfWeek, startTime: '14:00', endTime: '17:00', slotDurationMin: 30 }] : []),
            ]),
          },
        },
      });
      doctors.push({ id: d.id, userId: d.userId, fee, name: fullName });
    }

    const patients: { id: string; userId: string; gender: string }[] = [];
    for (const [i, fullName] of PATIENT_NAMES.entries()) {
      const gender = i % 2 === 0 ? 'MALE' : 'FEMALE';
      const p = await prisma.patient.create({
        data: {
          hospital: { connect: { id: hospital.id } },
          address: { create: { line1: `${10 + i} Residency Lane`, city: h.address.city, state: h.address.state, postalCode: h.address.postalCode } },
          dateOfBirth: new Date(Date.UTC(1960 + ((i * 7) % 55), i % 12, 1 + (i % 27))),
          // Registrations spread over the last ~6 months so the patient-growth chart has a history.
          createdAt: new Date(Date.now() - (PATIENT_NAMES.length - i) * 11 * DAY),
          gender,
          bloodGroup: pick(['A+', 'B+', 'O+', 'AB+', 'O-', 'A-']),
          allergies: i % 4 === 0 ? [{ allergen: 'Penicillin', reaction: 'Rash' }] : i % 5 === 0 ? [{ allergen: 'Peanuts', reaction: 'Swelling' }] : [],
          familyHistory: { diabetes: i % 3 === 0, hypertension: i % 4 === 1, cancer: i % 7 === 0, cardiac: i % 5 === 2 },
          user: {
            create: { hospitalId: hospital.id, email: `patient${i + 1}@${h.slug}.dev`, fullName, phone: `+9198${h.slug === 'citycare' ? 1 : 2}00000${String(i).padStart(2, '0')}`, passwordHash, role: 'PATIENT', isEmailVerified: true },
          },
          vaccinations: i % 3 === 0 ? { create: [{ vaccineName: 'Influenza (seasonal)', batchNumber: `FLU-${2025 + (i % 2)}`, administeredAt: new Date(Date.now() - 120 * DAY), nextDueDate: new Date(Date.now() + 245 * DAY) }] } : undefined,
        },
      });
      patients.push({ id: p.id, userId: p.userId, gender });
    }

    const labTests = new Map<string, Awaited<ReturnType<typeof prisma.labTest.create>>>();
    for (const [name, unit, m, f, price] of LAB_TESTS) {
      labTests.set(name, await prisma.labTest.create({ data: { hospitalId: hospital.id, name, unit, referenceRangeMale: m, referenceRangeFemale: f, price } }));
    }

    const medicines = new Map<string, { id: string; mrp: number }>();
    const now = Date.now();
    for (const [name, genericName, form, mrp] of MEDICINES) {
      const med = await prisma.medicine.create({ data: { hospitalId: hospital.id, name, genericName, form, reorderLevel: form === 'TOPICAL' ? 20 : 50 } });
      medicines.set(name, { id: med.id, mrp });
      const batches: Prisma.MedicineBatchCreateManyInput[] = [];
      const b = (suffix: string, mfgOffset: number, expOffset: number, quantity: number) =>
        batches.push({ medicineId: med.id, batchNumber: `${genericName.slice(0, 3).toUpperCase()}-${suffix}`, mfgDate: new Date(now + mfgOffset * DAY), expiryDate: new Date(now + expOffset * DAY), quantity, unitCost: +(mrp * 0.6).toFixed(2), mrp });
      if (name.startsWith('Ondansetron')) {
        b('EXP1', -400, -10, 30); // only expired stock → dispense is blocked with 400
      } else if (name.startsWith('Clobetasol')) {
        b('LOW1', -60, 400, 8); // below reorder level
      } else {
        b('A1', -365, 240, 300);
        b('B2', -60, 660, 600);
        if (name.startsWith('Amoxicillin') || name.startsWith('Cetirizine')) b('SOON', -700, 20, 40); // expiring within 30 days
        if (name.startsWith('Paracetamol')) b('OLD0', -800, -5, 50); // expired, must be skipped by FIFO
      }
      await prisma.medicineBatch.createMany({ data: batches });
    }

    // ---- 14-day history + 3 upcoming days ----
    let caseIdx = 0;
    for (let offset = -14; offset <= 3; offset++) {
      const date = addDays(today, offset);
      if (weekday(date) === 0) continue;
      const perDay = offset < 0 ? 4 : offset === 0 ? 3 : 2;
      for (let k = 0; k < perDay; k++) {
        const doctor = doctors[(k + offset + 14) % doctors.length];
        const patient = patients[(k * 5 + offset + 20) % patients.length];
        const scheduledAt = zonedToUtc(date, 9 * 60 + (k * 2 + (offset & 1)) * 30, tz);
        const past = scheduledAt.getTime() < Date.now() - 60 * 60 * 1000;
        const outcome = !past ? (offset === 0 && k === 0 ? 'IN_PROGRESS' : 'CONFIRMED') : rand() < 0.12 ? 'NO_SHOW' : rand() < 0.08 ? 'CANCELLED' : 'COMPLETED';
        const appt = await prisma.appointment.create({
          data: {
            hospitalId: hospital.id,
            doctorId: doctor.id,
            patientId: patient.id,
            departmentId: (await prisma.doctor.findUniqueOrThrow({ where: { id: doctor.id } })).departmentId,
            scheduledAt,
            status: outcome,
            notes: k === 0 ? 'Follow-up visit' : null,
          },
        });
        if (outcome !== 'COMPLETED') continue;

        const c = CASES[caseIdx++ % CASES.length];
        const heightCm = 150 + Math.round(rand() * 35);
        const weightKg = 50 + Math.round(rand() * 40);
        const [diagnosis, treatmentPlan] = await encrypt([c.dx, c.plan]);
        const record = await prisma.medicalRecord.create({
          data: {
            hospitalId: hospital.id,
            appointmentId: appt.id,
            patientId: patient.id,
            doctorId: doctor.id,
            vitals: { bp: `${110 + Math.round(rand() * 40)}/${70 + Math.round(rand() * 20)}`, pulse: 64 + Math.round(rand() * 30), temp: +(36.5 + rand() * 2).toFixed(1), spo2: 95 + Math.round(rand() * 4), heightCm, weightKg, bmi: computeBmi(heightCm, weightKg) },
            chiefComplaint: c.complaint,
            icd10Code: c.icd,
            diagnosis,
            treatmentPlan,
            attachments: [],
            createdAt: new Date(scheduledAt.getTime() + 20 * 60 * 1000),
          },
        });

        const lines: LineInput[] = [{ department: 'CONSULTATION', description: `Consultation — ${doctor.name}`, quantity: 1, unitPrice: doctor.fee }];
        if (c.meds.length) {
          const items = c.meds.map((m) => ({ medicineId: medicines.get(m)!.id, dosage: m.match(/\d+\s?mg/)?.[0] ?? '1 unit', frequency: pick(FREQS), durationDays: 3 + Math.floor(rand() * 5), instructions: 'After food' }));
          const dispensed = offset < -1;
          const amount = items.reduce((s, it, idx) => s + unitsNeeded(it.frequency, it.durationDays) * medicines.get(c.meds[idx])!.mrp, 0);
          const rx = await prisma.prescription.create({
            data: { hospitalId: hospital.id, medicalRecordId: record.id, isDispensed: dispensed, dispensedAmount: dispensed ? amount : null, dispensedAt: dispensed ? record.createdAt : null, items: { create: items }, createdAt: record.createdAt },
          });
          if (dispensed) lines.push({ department: 'PHARMACY', description: `Pharmacy — Rx ${rx.id.slice(-6).toUpperCase()}`, quantity: 1, unitPrice: amount });
        }
        if (c.labs.length) {
          const approved = offset < -2;
          const order = await prisma.labOrder.create({
            data: {
              hospitalId: hospital.id,
              medicalRecordId: record.id,
              status: approved ? 'APPROVED' : offset < -1 ? 'PROCESSING' : 'ORDERED',
              resultedByUserId: offset < -1 ? staff['lab'] : null,
              approvedByUserId: approved ? staff['lab.senior'] : null,
              createdAt: record.createdAt,
            },
          });
          for (const name of c.labs) {
            const t = labTests.get(name)!;
            const value = offset < -1 ? sampleValue(name, rand()) : null;
            await prisma.labTestItem.create({
              data: { labOrderId: order.id, labTestId: t.id, resultValue: value, isAbnormal: value ? isAbnormal(value, t, patient.gender) : false },
            });
            lines.push({ department: 'LAB', description: `Lab — ${t.name}`, quantity: 1, unitPrice: t.price });
          }
        }
        if (offset < -1) {
          if (k === 1) lines.push({ department: 'ROOM', description: 'Room W-201 (WARD)', quantity: 2, unitPrice: 2500 });
          const built = buildLines(lines);
          const paid = rand() < 0.75;
          const paidAt = new Date(scheduledAt.getTime() + 2 * 60 * 60 * 1000);
          const invoice = await prisma.invoice.create({
            data: {
              hospitalId: hospital.id,
              appointmentId: appt.id,
              patientId: patient.id,
              totalAmount: sumLines(built),
              status: paid ? 'PAID' : 'ISSUED',
              paymentProvider: paid ? pick(['CASH', 'STRIPE', 'RAZORPAY'] as const) : null,
              externalPaymentId: paid ? `seed-${appt.id.slice(-8)}` : null,
              paidAt: paid ? paidAt : null,
              createdAt: paidAt,
              items: { create: built },
            },
          });
          if (!paid && k === 2) {
            await prisma.insuranceClaim.create({ data: { invoiceId: invoice.id, tpaProvider: 'MediAssist TPA', policyNumber: `POL-${appt.id.slice(-6).toUpperCase()}`, claimAmount: invoice.totalAmount, status: 'UNDER_REVIEW' } });
          }
        }
      }
    }

    await prisma.notification.createMany({
      data: [
        { hospitalId: hospital.id, userId: staff['pharmacy'], entityType: 'MedicineBatch', entityId: hospital.id, message: 'Amoxicillin 500mg (AMO-SOON) and Cetirizine 10mg (CET-SOON) expire within 30 days' },
        { hospitalId: hospital.id, userId: staff['admin'], entityType: 'MedicineBatch', entityId: hospital.id, message: 'Low stock: Clobetasol Cream 0.05% below reorder level' },
        { hospitalId: hospital.id, userId: patients[0].userId, entityType: 'Appointment', entityId: hospital.id, message: 'Welcome to the MedCore patient portal' },
      ],
    });
    void roomIds;
  }

  const counts = await Promise.all([prisma.hospital.count(), prisma.doctor.count(), prisma.patient.count(), prisma.appointment.count(), prisma.invoice.count()]);
  console.log(`Seeded: ${counts[0]} hospitals, ${counts[1]} doctors, ${counts[2]} patients, ${counts[3]} appointments, ${counts[4]} invoices`);
  console.log(`Demo password for every account: ${DEMO_PASSWORD}`);
}

function sampleValue(test: string, r: number): string {
  const abnormal = r < 0.3;
  switch (test) {
    case 'Haemoglobin': return (abnormal ? 10.5 + r * 2 : 13.2 + r * 3).toFixed(1);
    case 'Fasting Blood Sugar': return String(Math.round(abnormal ? 128 + r * 60 : 78 + r * 20));
    case 'HbA1c': return (abnormal ? 7.1 + r * 2 : 5.0 + r * 0.6).toFixed(1);
    case 'Total Cholesterol': return String(Math.round(abnormal ? 230 + r * 40 : 160 + r * 35));
    case 'TSH': return (abnormal ? 6.2 + r * 3 : 1.2 + r * 2).toFixed(2);
    case 'Serum Creatinine': return (abnormal ? 1.6 + r : 0.8 + r * 0.3).toFixed(2);
    case 'WBC Count': return (abnormal ? 12.5 + r * 3 : 5.5 + r * 4).toFixed(1);
    case 'Platelet Count': return String(Math.round(abnormal ? 95 + r * 40 : 200 + r * 150));
    case 'Vitamin D (25-OH)': return String(Math.round(abnormal ? 14 + r * 10 : 35 + r * 30));
    default: return abnormal ? 'Positive' : 'Negative';
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
