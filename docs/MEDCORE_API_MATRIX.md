# MedCore HMS — API Endpoints & 9-Role RBAC Permissions Matrix

> Source of truth for `@Roles()` guards (API) and `packages/types/src/permissions.ts` (web navigation).
> All endpoints except public `/auth/*` routes and payment webhooks require `JwtAuthGuard` + `TenantGuard`
> (`hospitalId` scoped from the JWT unless `SUPER_ADMIN`).

## Role abbreviations
SA `SUPER_ADMIN` · HA `HOSPITAL_ADMIN` · DR `DOCTOR` · NR `NURSE` · RC `RECEPTIONIST` · LT `LAB_TECHNICIAN` · PH `PHARMACIST` · AC `ACCOUNTANT` · PT `PATIENT`

## Matrix (as specified)

| Module | Method & Path | SA | HA | DR | NR | RC | LT | PH | AC | PT | Notes |
| :--- | :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :--- |
| Auth | `POST /auth/register` | Y | Y | Y | Y | Y | Y | Y | Y | Y | Public; 6-digit email OTP |
| Auth | `POST /auth/login` | Y | Y | Y | Y | Y | Y | Y | Y | Y | 15m JWT + 7d httpOnly RT |
| Auth | `POST /auth/refresh` | Y | Y | Y | Y | Y | Y | Y | Y | Y | Rotates Redis `rt:{userId}:{deviceId}` |
| Auth | `POST /auth/forgot-password` | Y | Y | Y | Y | Y | Y | Y | Y | Y | Public |
| Auth | `POST /auth/reset-password` | Y | Y | Y | Y | Y | Y | Y | Y | Y | Public; bcrypt 12 |
| Auth | `POST /auth/verify-email` | Y | Y | Y | Y | Y | Y | Y | Y | Y | Public OTP |
| Auth | `POST /auth/verify-phone` | Y | Y | Y | Y | Y | Y | Y | Y | Y | Twilio SMS OTP |
| Auth | `POST /auth/logout` | Y | Y | Y | Y | Y | Y | Y | Y | Y | Revokes RT |
| Auth | `GET /auth/me` | Y | Y | Y | Y | Y | Y | Y | Y | Y | Profile + permissions |
| Users | `GET /users/:id` | Y | Y | Self | Self | Self | Self | Self | Self | Self | HA scoped to own hospital |
| Hospitals | `GET /hospitals` | Y | - | - | - | - | - | - | - | - | |
| Hospitals | `POST /hospitals` | Y | - | - | - | - | - | - | - | - | Onboarding |
| Depts | `GET /hospitals/:id/departments` | Y | Y | Y | Y | Y | Y | Y | Y | Y | |
| Rooms | `GET /rooms` & `PATCH /rooms/:id` | - | Y | - | Y | Y | - | - | - | - | Bed occupancy |
| Doctors | `GET /doctors` | Y | Y | Y | Y | Y | Y | Y | Y | Y | Tenant-scoped |
| Appts | `POST /appointments` | - | - | - | - | Y | - | - | - | Y | `SELECT FOR UPDATE` |
| Appts | `PATCH /appointments/:id/status` | - | - | Y | - | Y | - | - | - | Cancel | |
| EMR | `POST /medical-records` | - | - | Y | - | - | - | - | - | - | Append-only, pgcrypto |
| EMR | `GET /medical-records/:patientId` | - | - | Y | Y | - | - | - | - | Own | |
| Nursing | `POST /nursing-notes` | - | - | Y | Y | - | - | - | - | - | |
| Rx | `POST /prescriptions` | - | - | Y | - | - | - | - | - | - | |
| Rx | `GET /prescriptions/:id/pdf` | - | - | Y | - | - | - | Y | - | Own | Puppeteer PDF |
| Lab | `POST /lab-orders` | - | - | Y | - | - | - | - | - | - | |
| Lab | `PATCH /lab-orders/:id/result` | - | - | - | - | - | Y | - | - | - | Auto-flag abnormal |
| Pharmacy | `GET /medicines` | - | Y | Y | - | - | - | Y | - | - | |
| Pharmacy | `POST /pharmacy/dispense/:rxId` | - | - | - | - | - | - | Y | - | - | FIFO; blocks expired |
| Billing | `POST /invoices` | - | Y | - | - | Y | - | - | Y | - | Consult + Lab + Pharmacy + Room |
| Payments | `POST /payments/webhook/stripe` | - | - | - | - | - | - | - | - | - | Signature-verified |
| TPA | `POST /insurance-claims` | - | - | - | - | Y | - | - | Y | - | |
| Analytics | `GET /analytics/revenue` | Y | Y | - | - | - | - | - | Y | - | SA global |
| Notifs | `GET /notifications/me` | Y | Y | Y | Y | Y | Y | Y | Y | Y | Own only |

## Supporting endpoints added during implementation

These complete the workflows the matrix implies; all follow the same guards.

| Method & Path | Roles | Purpose |
| :--- | :--- | :--- |
| `GET /hospitals/public` | public | Verified hospitals for patient registration |
| `PATCH /hospitals/:id/verify` | SA | Verify / suspend tenant |
| `POST /hospitals/:hospitalId/departments` | HA | Create department |
| `POST /rooms` | HA | Add room/bed |
| `GET /users`, `POST /users`, `DELETE /users/:id`, `PATCH /users/me` | SA, HA (`me`: all) | Staff management, profile |
| `POST /patients`, `GET /patients`, `GET /patients/:id`, `PATCH /patients/:id`, `GET /patients/me` | RC/HA register; staff read; PT self | Patient registry |
| `POST /doctors`, `PATCH /doctors/:id` | HA | Doctor onboarding; primary `departmentId` plus `additionalDepartmentIds` (same hospital only). `GET /doctors?departmentId=` matches either |
| `PUT /doctors/:id/availability` | HA, DR (own) | Weekly schedule |
| `GET /doctors/:id/slots?date=` | all | Bookable slots (Redis 60s cache) |
| `PUT /doctors/me/signature` | DR | Signature for Rx PDFs |
| `GET /appointments`, `GET /appointments/:id` | HA, DR(own), NR, RC, AC, PT(own) | Schedules |
| `POST /medical-records/attachments` | DR | ≤20 MB validated upload |
| `POST /vaccinations` | DR, NR | Vaccination record |
| `GET /icd10?search=` | DR | ICD-10 lookup |
| `GET /nursing-notes` | DR, NR | Ward notes |
| `GET /prescriptions`, `GET /prescriptions/:id` | DR(own), PH, PT(own) | Rx queue |
| `GET/POST /lab-tests` | HA (create), DR/LT/HA read | Test catalogue |
| `GET /lab-orders`, `PATCH /lab-orders/:id/status`, `PATCH /lab-orders/:id/approve`, `POST/GET /lab-orders/:id/report` | LT; status also RC (sample collection only, sees ORDERED orders only); approve LT(≠resulter)/HA; PT own approved | Lab workflow |
| `POST /medicines`, `POST /medicines/:id/batches`, `GET /pharmacy/expiring` | HA, PH | Inventory |
| `GET /suppliers`, `POST /suppliers` | HA, PH | Pharmacy suppliers on the shared `Address` model; a batch may name a supplier of the same hospital only |
| `GET /invoices`, `POST /invoices/:id/finalize`, `POST /invoices/:id/pay-cash`, `POST /invoices/:id/checkout` | HA/RC/AC/PT(own, never drafts); finalize HA/RC/AC; cash RC/AC; checkout RC/PT | Billing: `POST /invoices` opens a DRAFT; finalize re-aggregates the visit, issues it and notifies the patient (email + in-app) |
| `POST /payments/webhook/razorpay` | public, HMAC-verified | Razorpay webhook |
| `GET /insurance-claims`, `PATCH /insurance-claims/:id/status` | HA/RC/AC; review AC | TPA workflow |
| `GET /analytics/kpis`, `GET /search?q=&type=&page=&limit=` | SA/HA/AC; search: all staff | Dashboard KPIs (patients/revenue today, active doctors, 7-day volume, occupancy, patient growth, activity); global search filtered by `type` (patients/doctors/medicines), paginated, with per-type `totals` |
| `PATCH /notifications/:id/read`, `PATCH /notifications/read-all` | all (own) | |
| `GET /files/:hospitalId/:category/:name` | staff of tenant; PT own records only | Stored files |
| `GET /health` | public | Liveness |
