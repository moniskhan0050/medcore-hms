# MedCore HMS

Multi-tenant hospital management system: appointments with database-level slot locking, encrypted append-only EMR, prescriptions with signed PDFs, lab with senior approval, FIFO pharmacy, unified billing with Stripe/Razorpay webhooks and TPA claims, real-time notifications, and analytics. Nine roles, every hospital isolated.

| Layer | Stack |
| --- | --- |
| Web | Next.js 15 (App Router, Server Components) · React 19 · Tailwind + shadcn-style UI (Radix) · TanStack Query · Zustand · React Hook Form + Zod · DOMPurify · Recharts · Framer Motion · Socket.IO client |
| API | NestJS 11 · Prisma 6 · PostgreSQL 16 (pgcrypto) · Redis 7 · BullMQ · Socket.IO · Passport (Google) · Puppeteer · Sharp · Resend · Twilio · Stripe · Razorpay · Sentry · Swagger |
| Shared | `packages/types`: enums, DTOs, API envelope, RBAC permission matrix |
| Infra | Docker Compose (postgres, redis, api, web, nginx 80→443) · GitHub Actions CI |

---

## Live demo

| | URL |
| --- | --- |
| Web app (Vercel) | https://medcore-hms-lake.vercel.app |
| API + Swagger (Render) | https://medcore-api-1pio.onrender.com/api/docs |

Sign in with any demo account below (password `MedCore@123`). The API runs on Render's free plan and sleeps after 15 minutes idle, so the first request can take about a minute. Hosting: web on Vercel, API (Docker) and Key Value on Render via `render.yaml`, PostgreSQL on Supabase; the API seeds the demo data into an empty database on first start.

## Backend for reviewers

The backend is a separate NestJS service with its own deployment, not Next.js API routes. The web app only calls it over REST and WebSocket.

| What | Link |
| --- | --- |
| Interactive API docs (Swagger UI): 91 endpoints in 20 groups | https://medcore-api-1pio.onrender.com/api/docs |
| Health check (API + database round trip) | https://medcore-api-1pio.onrender.com/api/health |
| OpenAPI 3 spec (import into Postman or Insomnia) | https://medcore-api-1pio.onrender.com/api/docs-json |

**Try the API in 30 seconds:** open Swagger → **Auth → `POST /api/auth/login`** → *Try it out* → *Execute*. The demo credentials are prefilled and the token is applied to every endpoint automatically. Then call e.g. `GET /api/patients`, `GET /api/analytics/kpis` or `GET /api/pharmacy/expiring`. Log in as another role (`doctor1@citycare.dev`, `patient1@citycare.dev`, …) to see RBAC return 403 on endpoints that role may not use.

Where to look in the code:

| Concern | File |
| --- | --- |
| Feature modules (controller → service → Prisma) | [apps/api/src/modules/](apps/api/src/modules/) |
| Database schema (25 models), migrations, seed | [apps/api/prisma/schema.prisma](apps/api/prisma/schema.prisma) · [migrations/](apps/api/prisma/migrations/) · [seed.ts](apps/api/prisma/seed.ts) · [ER diagram](docs/ER_DIAGRAM.md) |
| Auth: JWT + CSRF, tenant isolation, role checks | [jwt-auth.guard.ts](apps/api/src/common/jwt-auth.guard.ts) · [tenant.guard.ts](apps/api/src/common/tenant.guard.ts) · [roles.guard.ts](apps/api/src/common/roles.guard.ts) · [permissions.ts](packages/types/src/permissions.ts) |
| Response envelope, audit log, error mapping | [response.interceptor.ts](apps/api/src/common/response.interceptor.ts) · [audit.interceptor.ts](apps/api/src/common/audit.interceptor.ts) · [http-exception.filter.ts](apps/api/src/common/http-exception.filter.ts) |
| Field encryption (pgcrypto), background jobs (BullMQ) | [pgcrypto.service.ts](apps/api/src/common/pgcrypto.service.ts) · [queue.service.ts](apps/api/src/common/queue.service.ts) · [modules/jobs/](apps/api/src/modules/jobs/) |
| Integration tests against a real PostgreSQL | [apps/api/test/](apps/api/test/): double booking, tenancy, patient isolation, refresh-token reuse, billing, payment webhooks, pharmacy FIFO |
| Endpoint × role matrix | [docs/MEDCORE_API_MATRIX.md](docs/MEDCORE_API_MATRIX.md) |

Run it locally: `pnpm install && pnpm dev:local` starts the API on :3001 with an embedded PostgreSQL (Swagger at http://localhost:3001/api/docs); `pnpm --filter api test` runs 53 unit tests and `pnpm --filter api test:int` runs 48 integration tests against a real PostgreSQL database.

## Quick start (no Docker needed)

Requires Node ≥ 20 and pnpm (`corepack enable`).

```bash
pnpm install
pnpm dev:local            # API on :3001 — embedded PostgreSQL 16, in-memory Redis, inline jobs; migrates + seeds
pnpm --filter web dev     # Web on :3000 (proxies /api and /socket.io to :3001)
```

Open http://localhost:3000 · Swagger: http://localhost:3001/api/docs · Dev mailbox (OTP/reset emails when no Resend key): http://localhost:3001/api/dev/outbox

`pnpm dev:local -- --reseed` re-seeds; `--fresh` wipes the local database (`apps/api/.pgdata-dev`).

## Production-style stack (Docker)

```bash
cp .env.example .env          # set POSTGRES_PASSWORD, REDIS_PASSWORD, JWT_*_SECRET, PGCRYPTO_KEY, provider keys
sh nginx/gen-certs.sh         # self-signed TLS for localhost (mount real certs in production)
docker compose up -d --build
docker compose --profile seed run --rm seed   # optional demo data
```

https://localhost (HTTP redirects to HTTPS). API base URL: **`https://<host>/api`** (Swagger at `/api/docs`). The API refuses to start in production if any secret is missing or shorter than 16 characters.

### CI/CD (GitHub Actions)

| Trigger | Runs |
| --- | --- |
| Pull request | Prisma validate · lint · type-check · unit + integration tests with the 70 % coverage gate (report uploaded as an artifact) · web tests · web build → Playwright journeys |
| Push to `main` | The above, then both Docker images are built (and pushed to ECR when `ECR_REGISTRY` + AWS secrets are set) |
| Tag `v*` | The above, then `deploy/deploy.sh` runs on the EC2 host over SSH: pull the tagged images, swap `api` + `web`, wait for `/api/health`, roll back to the previous tag on failure |

Deploy secrets: `ECR_REGISTRY`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `EC2_HOST`, `EC2_USER`, `EC2_SSH_KEY`; the host keeps the repo and `.env` in `/opt/medcore`. Without them the image and deploy jobs build locally or skip with a warning.

## Demo credentials (seed)

Password for every account: **`MedCore@123`**. Two verified hospitals: `citycare` (Bengaluru) and `sunrise` (Pune) — swap the domain for the second hospital.

| Role | Email |
| --- | --- |
| SUPER_ADMIN | `superadmin@medcore.dev` |
| HOSPITAL_ADMIN | `admin@citycare.dev` |
| DOCTOR | `doctor1@citycare.dev` … `doctor4@citycare.dev` |
| NURSE | `nurse@citycare.dev` |
| RECEPTIONIST | `reception@citycare.dev` |
| LAB_TECHNICIAN | `lab@citycare.dev` (enters results) · `lab.senior@citycare.dev` (approves) |
| PHARMACIST | `pharmacy@citycare.dev` |
| ACCOUNTANT | `accounts@citycare.dev` |
| PATIENT | `patient1@citycare.dev` … `patient15@citycare.dev` |

Seed contents: 8 doctors with weekly schedules, 30 patients (allergies, family history, vaccinations), 14 days of history plus 3 upcoming days (~114 appointments, encrypted medical records, prescriptions, lab orders with results, ~73 invoices, a TPA claim), 10 lab tests, 12 medicines with FIFO batches — including expiring-within-30-days, expired and low-stock stock.

---

## Architecture

```mermaid
flowchart LR
  B[Browser / PWA]
  subgraph edge [Edge]
    N[nginx<br/>TLS · HSTS · rate limits]
  end
  subgraph app [Application]
    W[Next.js 15 web<br/>Server Components]
    A[NestJS API :3001<br/>guards · interceptors · feature modules]
    S[Socket.IO gateway]
    Q[BullMQ workers<br/>email · sms · reminders · PDFs · expiry scan]
  end
  subgraph data [Data]
    P[(PostgreSQL 16<br/>row-level tenancy · pgcrypto)]
    R[(Redis 7<br/>refresh tokens · caches · rate limits · queues)]
    F[(S3 or local uploads)]
  end
  subgraph ext [Providers]
    PAY[Stripe / Razorpay]
    RS[Resend]
    TW[Twilio]
    SE[Sentry]
  end
  B -- HTTPS / WSS --> N
  N -- "/" --> W
  N -- "/api" --> A
  N -- "/socket.io" --> S
  W -- "REST + user's cookie" --> A
  A --> P
  A --> R
  A --> F
  R -- jobs --> Q
  Q --> RS
  Q --> TW
  PAY -- signed webhooks --> N
  S -- live notifications --> B
  A -. errors .-> SE
```

The ER diagram is generated from the Prisma schema: [docs/ER_DIAGRAM.md](docs/ER_DIAGRAM.md) (`pnpm --filter api erd`). Design decisions and their trade-offs: [docs/PROJECT_REPORT.md](docs/PROJECT_REPORT.md).

Request pipeline and modules:

```
api: Helmet · strict CORS · cookie-parser · ValidationPipe(whitelist)
     → ThrottlerGuard (Redis) → JwtAuthGuard (+CSRF for cookie auth) → TenantGuard → RolesGuard
     → ResponseInterceptor (envelope) → AuditInterceptor (C/U/D → AuditLog) → HttpExceptionFilter (+Sentry)
     modules: auth · hospitals(depts, rooms, doctors) · users(patients) · appointments · emr(vaccinations, nursing, ICD-10)
              prescriptions · lab · pharmacy · billing(invoices, payments, insurance) · notifications · analytics(search) · files · jobs
     data: PostgreSQL (Prisma, 3NF, hospitalId on every tenant table, pgcrypto) · Redis (refresh tokens, OTPs, 60 s slot cache, rate limits)
     jobs (BullMQ): email (Resend) · SMS (Twilio) · 24 h / 1 h reminders · prescription PDFs (Puppeteer) · nightly 02:00 expiry scan
```

Repository layout:

```
apps/api        NestJS API — prisma/ (schema, migrations, seed), src/common (guards, interceptors, infra), src/modules/*, test/ (integration)
apps/web        Next.js — src/app/(auth|dashboard|portal), components/{ui,shared,layout,modules}, hooks, services, store, e2e/
packages/types  shared enums, DTOs, envelope types, RBAC matrix
docs/           MEDCORE_API_MATRIX.md (contract + supporting endpoints)
nginx/          nginx.conf, gen-certs.sh
```

### API contract
Every response is `{ success: true, data, message }`, `{ success: true, data, meta: { page, limit, total, totalPages } }` or `{ success: false, error: { code, message } }`. Error codes are listed in `packages/types/src/api.ts` (e.g. `SLOT_UNAVAILABLE`, `PATIENT_OVERLAP`, `TENANT_MISMATCH`, `REFRESH_TOKEN_REUSED`, `INSUFFICIENT_NON_EXPIRED_STOCK`, `INVALID_WEBHOOK_SIGNATURE`).

### API & RBAC
The full endpoint × role matrix is in [docs/MEDCORE_API_MATRIX.md](docs/MEDCORE_API_MATRIX.md). The same matrix lives in code (`packages/types/src/permissions.ts`): the API applies it with `@Roles()` and the web app uses it for navigation and action visibility.

## Security & business-rule guarantees

| Requirement | Implementation |
| --- | --- |
| Tenancy isolation | `TenantGuard` pins every non-SA user to the JWT user's `hospitalId`; foreign `hospitalId` in route/query → 403 `TENANT_MISMATCH`; `hospitalId` in body is stripped; every query filters by tenant |
| Auth | bcrypt cost 12 · 15 min access JWT (Bearer or httpOnly `at` cookie) · 7 d refresh JWT in httpOnly `SameSite=Strict` cookie scoped to `/api/auth` · one `jti` per `rt:{userId}:{deviceId}` in Redis, consumed atomically (GETDEL); reuse revokes all sessions · double-submit CSRF token for cookie-authenticated mutations · Google OAuth (Passport) for existing accounts · email OTP (Resend) · SMS OTP (Twilio) · hashed OTPs with 10 min TTL, 5 attempts |
| Rate limiting | Redis-backed throttler: 100 req/15 min on `/auth/*`, 1000 req/min elsewhere (nginx mirrors it at the edge) |
| Input & XSS | `class-validator` DTOs with whitelist/forbid; DOMPurify strips markup client-side; React escapes output; PDF templates HTML-escape every value |
| Uploads | ≤ 20 MB, extension + MIME + magic bytes, executables/double extensions/active PDFs rejected, images re-encoded with Sharp (SVG rasterised); stored on S3 (SSE) or local disk; served only to the tenant, patients only their own files |
| Audit & logs | `AuditInterceptor` writes userId, hospitalId, IP, route and sanitised body for every C/U/D; `SanitizingLogger` + Sentry `beforeSend` redact passwords, tokens, OTPs, secrets |
| Appointments | `SELECT … FOR UPDATE` on Doctor then Patient rows inside `$transaction` → no doctor double-booking, no overlapping patient visits across doctors; slots from weekly availability in hospital timezone; 60 s Redis slot cache invalidated on change; receptionist emergency override with instant doctor SMS + in-app alert; 24 h & 1 h reminders |
| EMR | Append-only (DB trigger rejects UPDATE/DELETE); diagnosis & treatment plan encrypted with `pgp_sym_encrypt`; auto BMI; ICD-10 search; allergies, family history, vaccinations; nursing notes |
| Lab | Results auto-flagged against sex-specific ranges (`13.0-17.5`, `<5.7`, `>40`, `Negative` …); approval must come from a different technician (or HA); patients only see approved orders; report PDF generated on approval |
| Pharmacy | FIFO by manufacture date across non-expired batches with row locks; expired-only stock → 400 `INSUFFICIENT_NON_EXPIRED_STOCK`; double dispense → 409; low-stock alerts; nightly 30-day expiry alert |
| Billing | Draft invoice per visit → finalise (re-aggregates services rendered since, emails the patient; patients never see drafts) → pay. Consultation + lab + dispensed pharmacy + room days in exact decimals; total = Σ line totals; Stripe/Razorpay checkout; webhooks verified with HMAC over the raw body (Stripe 5 min replay window) and amount-checked before marking PAID (idempotent, audited); TPA claims settle fully covered invoices |

## Testing

```bash
pnpm --filter api test        # Jest unit tests (guards, time zones, FIFO, ranges, invoices, signatures, uploads, sanitiser)
pnpm --filter api test:int    # Jest + Supertest against a real PostgreSQL (embedded, or TEST_DATABASE_URL)
pnpm --filter web test        # Vitest + Testing Library
pnpm test:e2e                 # Playwright: boots embedded-PG API + Next dev server (PW_CHANNEL=msedge to use system Edge)
pnpm verify                   # prisma validate + typecheck + lint + all of the above except E2E
pnpm --filter api test:cov    # unit + integration together → apps/api/coverage/index.html (fails under 70 % lines)
pnpm --filter api erd         # regenerate docs/ER_DIAGRAM.md from the Prisma schema
```

Mandatory integration scenarios (`apps/api/test`): (a) `tenancy.int-spec.ts` cross-hospital isolation + RBAC matrix · (b) `patient-isolation.int-spec.ts` · (c) `double-booking.int-spec.ts` concurrent slot & patient overlap · (d) `refresh-token.int-spec.ts` rotation & reuse rejection · (e) `pharmacy.int-spec.ts` expired-stock rejection, FIFO, append-only/encrypted EMR · (f) `billing.int-spec.ts` line-item sum integrity · (g) `payment-webhook.int-spec.ts` Stripe & Razorpay signatures.

### Verification results (local run, Windows 11, Node 24)

| Check | Result |
| --- | --- |
| `prisma validate` | ✅ schema valid |
| `tsc --noEmit` (types, api, web) | ✅ 0 errors |
| `eslint . --max-warnings=0` | ✅ clean |
| API unit (Jest) | ✅ 9 suites, 53 tests |
| API integration (Jest + Supertest, real PostgreSQL 16) | ✅ 7 suites, 48 tests — scenarios (a)–(g) plus draft → finalise billing, reception sample collection, stock-cache invalidation, multi-department doctors |
| Combined coverage (`test:cov`, unit + integration) | ✅ 101 tests · lines 78.8 % · statements 75.0 % (gate: 70 %) |
| Web components (Vitest + Testing Library) | ✅ 3 files, 20 tests |
| E2E (Playwright, production web build + seeded API) | ✅ 8 journeys, incl. settling an invoice and downloading a lab report |
| `next build` | ✅ (built by the E2E run, incl. the new `/dashboard/search` route) |
| Puppeteer prescription PDF | ✅ real Chromium render |

Not exercised locally: the Docker images/compose stack (no Docker on the build machine) and live third-party providers (Stripe, Razorpay, Resend, Twilio, Google OAuth, S3, Sentry) — webhooks are verified with signed simulated payloads.

## Implementation notes

- **Schema additions** to the PRD schema (documented at the top of `schema.prisma`): `User.googleId`, `LabOrder.resultedByUserId`, `Prescription.dispensedAmount` / `dispensedAt`, `Doctor.additionalDepartments` (a doctor works in one or more departments), `MedicalRecord.differentialDiagnosis` (encrypted like the diagnosis), and the `Supplier` model on the shared `Address`. The initial migration also enables `pgcrypto` and installs the append-only trigger.
- **Local mode**: `REDIS_URL=memory://` (ioredis-mock) and `QUEUE_DRIVER=inline` exist so the stack runs without Docker; production uses real Redis and BullMQ workers (`WORKERS_ENABLED`).
- **Email/SMS without providers**: outside production, emails go to the dev outbox and SMS are logged without their content; in production missing Resend/Twilio credentials raise errors.
- **Server Components** fetch first pages with the user's httpOnly access cookie; client components hydrate with that data and handle search, pagination and mutations.
- **Standalone Next build** (`NEXT_OUTPUT=standalone`) is produced in the Linux Docker image; on Windows a plain `next build` is used (standalone tracing needs symlink rights).
