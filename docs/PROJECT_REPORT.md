# MedCore HMS — Project Report

Solo full-stack build of a multi-tenant hospital management platform (PRD v1.0, four weeks).
This report explains the engineering decisions the PRD asks to be justified, what was hard, and what I would do differently.

## 1. What was built

| Area | Delivered |
| --- | --- |
| Platform | pnpm monorepo: `apps/api` (NestJS 11, Prisma 6, PostgreSQL 16, Redis 7, BullMQ, Socket.IO), `apps/web` (Next.js 15 App Router, React 19, TanStack Query, Zustand, Tailwind + Radix), `packages/types` (shared enums, DTOs, response envelope, RBAC matrix) |
| Auth & RBAC | Email OTP registration, JWT access (15 min) + rotating refresh tokens (7 days, httpOnly cookie), phone OTP, password reset, Google OAuth for existing accounts, nine roles enforced by a `@Roles()` guard |
| Clinical | Weekly doctor availability, conflict-free booking with emergency override, full appointment lifecycle, append-only encrypted EMR (vitals, BMI, complaint, symptoms, differential and confirmed diagnosis with ICD-10, plan, allergies, vaccinations, family history, attachments), prescriptions with signed PDFs, nursing notes |
| Lab | Orders from the encounter → sample collection (lab or reception) → results auto-flagged against sex-specific ranges → approval by a different technician → patient and doctor notified |
| Pharmacy | Batches with MRP/cost/expiry/supplier, FIFO dispensing that refuses expired stock, low-stock alerts, nightly 30-day expiry scan |
| Billing | Draft invoice per visit (consultation + lab + pharmacy + room) → finalise and share → Stripe, Razorpay or cash; signature-verified webhooks; TPA insurance claims |
| Notifications | In-app (Socket.IO), email (Resend) and SMS (Twilio), each channel on its own BullMQ queue |
| Portal & dashboards | Patient portal (records, reports, invoices, payments); role dashboards with Recharts; global search with type filter and pagination |
| Quality | Jest unit + integration tests against a real PostgreSQL, Vitest component tests, Playwright journeys, combined coverage report, GitHub Actions CI, Docker Compose with nginx TLS, Swagger at `/api/docs` |

## 2. Architecture

The system is a layered modular monolith: one NestJS process exposes REST + WebSocket, and BullMQ workers run the slow work (email, SMS, PDFs, reminders, nightly scans) against the same Redis. The web app's Server Components call the API with the user's own access cookie, so the browser and the server render exactly what the role is allowed to see. The component diagram is in the README; the ER diagram (`docs/ER_DIAGRAM.md`) is generated from the Prisma schema so it cannot drift.

Every request passes the same pipeline: Helmet → strict CORS → throttler (Redis) → `JwtAuthGuard` (Bearer or cookie, plus double-submit CSRF for cookie auth) → `TenantGuard` → `RolesGuard` → validation pipe (whitelist) → handler → response envelope → audit interceptor → exception filter (+ Sentry). Putting tenancy and RBAC in guards rather than in services means a new endpoint is protected by default and a forgotten check fails closed.

Each feature is a NestJS module (`appointments`, `emr`, `lab`, `pharmacy`, `billing`, …) with no circular imports. Cross-cutting infrastructure (Prisma, Redis, queues, storage, pgcrypto, PDF) lives in one global `CoreModule`.

## 3. Key decisions and why

### 3.1 Multi-tenancy: row-level (shared schema, `hospitalId` on every tenant table)

| Option | Isolation | Cost at this scale | Verdict |
| --- | --- | --- | --- |
| Database per tenant | Strongest | One database, migration run and connection pool per hospital; cross-tenant analytics for the Super Admin become a fan-out | Too heavy for 30 to 800-bed customers on one deployment |
| Schema per tenant | Strong | Prisma has no first-class dynamic schema switching; migrations multiply by tenant count | Operational burden without a matching benefit |
| Row-level (chosen) | Enforced in application code + tests | One schema, one migration, one pool; Super Admin analytics are a plain `GROUP BY` | Fits a single multi-tenant SaaS deployment |

The risk of row-level tenancy is a forgotten `WHERE hospitalId = …`. It is contained three ways: `TenantGuard` pins every non-Super-Admin request to the hospital in the JWT and rejects a foreign `hospitalId` in the route or query (`403 TENANT_MISMATCH`), any `hospitalId` in a request body is stripped, and every service query filters by the guard's tenant. Lookups by id use `findFirst({ id, hospitalId })`, so a guessed id from another hospital is a 404, not a leak. `tenancy.int-spec.ts` asserts this for patients, doctors, medical records and departments, and `patient-isolation.int-spec.ts` does the same between patients for charts, prescriptions, files, invoices and lab orders; both run in CI. Postgres row-level security would add a second layer; it was left out because Prisma's pooled connections make per-request `SET app.tenant` fragile, and the guard + tests already cover the requirement.

### 3.2 Booking concurrency: pessimistic locking (`SELECT … FOR UPDATE`)

Two receptionists booking the same slot at the same instant must not both succeed, and a patient must not be double-booked across different doctors. Optimistic concurrency (a version column or a unique index on `(doctorId, scheduledAt)`) handles the first case only: slots have doctor-specific lengths, so overlap is a range question, not an equality one, and the patient rule spans doctors. Inside one transaction the booking locks the doctor row, then the patient row, always in that order (so two bookings can never deadlock), and only then checks for overlapping active appointments. The second concurrent request waits on the lock, sees the first booking, and gets `409 SLOT_UNAVAILABLE` or `409 PATIENT_OVERLAP`. `double-booking.int-spec.ts` fires the requests concurrently against a real PostgreSQL and asserts exactly one success. The cost is short serialisation per doctor, which is negligible at outpatient volumes (hundreds of bookings a day, not per second).

### 3.3 Doctor availability: a repeating weekly schedule, slots computed on read

Stored rows are `(doctorId, dayOfWeek, startTime, endTime, slotDurationMin)`; bookable slots for a date are generated in the hospital's time zone and filtered against existing appointments. Materialising individual slot rows would make "change Tuesday clinic to 10:00" a bulk rewrite and leave orphaned future slots. The trade-off is that one-off leave or holidays need an exception table, which is a known gap. Computed slots are cached in Redis for 60 seconds and invalidated whenever a booking, a status change or a schedule edit touches that doctor, following the PRD's "cache availability briefly" guidance.

A doctor works in one or more departments: `Doctor.departmentId` is the primary department and an implicit many-to-many (`_DoctorAdditionalDepartments`) holds the others. Booking accepts any of the doctor's departments and rejects the rest; the department list filter matches either.

### 3.4 Prescription ↔ medicine: an explicit join entity

`PrescriptionItem(prescriptionId, medicineId, dosage, frequency, durationDays, instructions)` carries the per-item attributes the PRD lists, which an implicit many-to-many cannot hold. `frequency` is an enum (`OD/BD/TDS/QID/SOS`), so pharmacy can compute units to dispense (`frequency × days`) without parsing free text.

### 3.5 Lab results: structured values, plus a generated PDF

Each `LabTestItem` stores a `resultValue` and an `isAbnormal` flag; `LabTest` stores the unit and male/female reference ranges as small strings (`13.0-17.5`, `<5.7`, `>40`, `Negative`). Structured values make automatic flagging, dashboards and trend views possible; a PDF alone would be opaque to the system. On approval a PDF report is rendered for printing and download, and a technician may also upload an external PDF. The hybrid keeps the data queryable and the document portable.

### 3.6 Encryption of clinical text: pgcrypto column encryption

Diagnosis, differential diagnosis and treatment plan are stored as `armor(pgp_sym_encrypt(text, key))` and decrypted in the same SQL round trip when read. The key comes from the environment and never sits in the database. Row-level security would not satisfy "encrypted at rest" because it controls who can query, not what a stolen disk or backup reveals. The cost is that encrypted columns cannot be searched or indexed, which is acceptable because no workflow searches inside a diagnosis (ICD-10 codes stay in plaintext for that). Medical records are append-only: a database trigger rejects `UPDATE` and `DELETE`, so even a bug or a direct SQL session cannot rewrite history.

### 3.7 Auth tokens

Refresh tokens are JWTs whose `jti` is stored under `rt:{userId}:{deviceId}` in Redis. Refreshing consumes the stored `jti` atomically (`GETDEL`) and issues a new one. Presenting an already-used token means it was stolen, so every session of that user is revoked. Per-device keys give "log out of this device" and "log out everywhere" for free. Passwords use bcrypt cost 12; OTPs are hashed, expire after 10 minutes and allow five attempts; a log sanitiser strips passwords, tokens and OTPs from logs and Sentry events.

### 3.8 Caching

Redis is used only where reads far outnumber writes. Doctor slots and per-hospital medicine stock levels are cached for 60 seconds and dropped on every write that changes them (booking or schedule change; stock-in or dispense). Refresh tokens, OTPs and rate-limit counters are the other Redis uses. Nothing clinical is cached, so there is no stale-chart risk.

### 3.9 Billing lifecycle and payment integrity

A visit has at most one invoice. Staff open it as a DRAFT with whatever has been rendered so far; finalising re-aggregates the visit (late lab tests, prescriptions dispensed after the draft), keeps the room charge, switches it to ISSUED atomically (a concurrent second finalise loses) and notifies the patient by email and in-app. Patients never see drafts. All money is `Decimal(10,2)` and line totals are computed with exact decimal arithmetic; the integration suite asserts the total always equals the sum of its lines. Payment is never trusted from the browser: only a webhook whose HMAC signature verifies over the raw body (Stripe with a 5-minute replay window, Razorpay) and whose amount matches the invoice can mark it PAID. Replays are idempotent and every settlement writes an audit row.

### 3.10 Notifications: fan-out with one queue per channel

A domain event writes the in-app row, pushes it over Socket.IO, and enqueues email and SMS jobs on separate BullMQ queues (`email`, `sms`) with retries and exponential back-off, so an SMS provider outage never delays email. The PRD's event table is implemented in full: appointment confirmed (email + SMS + in-app), 24 h and 1 h reminders (email + SMS), lab report approved (email + in-app), prescription ready at pharmacy (SMS + in-app), invoice generated (email + in-app), payment received (email + SMS), low stock (email + in-app, staff only), emergency booking (in-app + SMS to the doctor).

### 3.11 Indexes

Every tenant table is indexed on `hospitalId`, usually as the prefix of a composite that matches the dominant query: appointments on `(hospitalId, scheduledAt)`, `(doctorId, scheduledAt)` and `(patientId, scheduledAt)`; medical records on `(hospitalId, patientId)`; batches on `(medicineId, expiryDate)` for FIFO and expiry scans; notifications on `(userId, isRead)` for the unread badge; audit logs on `(hospitalId, createdAt)`. The single-column `Appointment(hospitalId)` index was replaced by `(hospitalId, scheduledAt)` because every dashboard query filters a hospital by date, and the composite also serves the prefix-only queries.

## 4. Testing strategy

| Layer | Tooling | Scope |
| --- | --- | --- |
| Unit | Jest | Guards, time-zone slot maths, FIFO allocation, reference ranges, invoice arithmetic, webhook signatures, upload validation, log sanitiser |
| Integration | Jest + Supertest against a real PostgreSQL 16 (embedded locally, a service container in CI) | All mandatory PRD scenarios: tenancy isolation, patient isolation, concurrent double booking, refresh-token reuse, expired-stock dispensing, invoice sum integrity, payment webhook signatures; plus the draft → finalise lifecycle, reception sample collection, stock-cache invalidation, multi-department doctors and encrypted differential diagnosis |
| Component | Vitest + Testing Library | Form validation, safe post-login redirects, data-table paging, RBAC navigation |
| End to end | Playwright | Sign-in redirect, registration with the emailed OTP, role-scoped navigation, booking a free slot, settling an invoice, downloading a lab report, pharmacy expiry alerts |

Integration tests run against a real database on purpose: row locks, the append-only trigger, pgcrypto and Decimal arithmetic cannot be faithfully mocked. `pnpm --filter api test:cov` runs unit and integration suites together and writes the HTML coverage report to `apps/api/coverage/`, with a 70 % line and statement threshold enforced in CI.

## 5. Deployment

Docker Compose runs PostgreSQL, Redis, the API (with its workers), the web app and nginx (HTTP → HTTPS redirect, HSTS, edge rate limits). The API refuses to start in production if any secret is missing or short. GitHub Actions runs lint, type-check, unit, integration and coverage on every pull request, then Playwright; pushes to `main` build both images (and push them to ECR when AWS credentials are configured); a `v*` release tag deploys to the EC2 host with `deploy/deploy.sh`, which swaps the API and web containers, waits for `/api/health`, and rolls back to the previous tag if the health gate fails. This is a health-gated in-place release, not a full blue-green switch: there is a short window while the containers restart. True blue-green would run two Compose projects behind nginx and flip the upstream, which is the next step if zero-downtime releases are required.

## 6. Challenges

- **Time zones.** Slots, "today", reminders and daily revenue all have to be computed in the hospital's time zone while the database stores UTC. A small set of pure helpers (`time.ts`) does every conversion, and they are unit-tested across date boundaries and daylight-saving offsets.
- **Concurrency you cannot see in manual testing.** The double-booking bug only appears under parallel requests, so the test fires them concurrently against a real database instead of trusting a code review.
- **Running the stack without Docker.** The development machine had no Docker, so local development uses an embedded PostgreSQL, an in-memory Redis and an inline job runner behind the same interfaces as production. That kept the feedback loop fast but means the Compose stack itself was not exercised locally.
- **Billing is a lifecycle, not a calculation.** A one-shot invoice could not pick up a prescription dispensed after billing started; moving to draft → finalise with re-aggregation fixed that without letting a draft reach the patient.
- **Encrypting columns you still need to read.** Encrypting and decrypting inside PostgreSQL (one round trip, key from the environment) avoided a second crypto implementation in Node and kept ciphertext out of application logs.

## 7. Lessons learned

- Put the permission matrix in one shared package. The API guards, the web navigation and the tests all read the same `permissions.ts`, so a role change is one edit.
- Write the tenancy and concurrency tests first; they shaped the guard and transaction design rather than checking it afterwards.
- Real-database integration tests are worth their run time for anything involving locks, triggers, encryption or money.
- Keep caches short and invalidate on write; a 60-second TTL with explicit invalidation was simpler and safer than any longer-lived scheme.

## 8. Known gaps and next steps

- Not delivered from the PRD: the live demo deployment (Vercel + EC2) and the video walkthrough; the CI deploy job is in place but needs AWS credentials and a provisioned host.
- Doctor leave and holiday exceptions to the weekly schedule.
- Editing a doctor's departments from the web UI (the API supports it; the UI sets them at onboarding).
- ClamAV scanning of uploads (uploads are currently restricted by extension, MIME type and magic bytes, executables are rejected and images are re-encoded).
- True blue-green releases and PostgreSQL row-level security as a second tenancy layer.
- Out of scope by the PRD: video consultation, DICOM viewing, AI diagnostics, native mobile apps, HL7/FHIR.
