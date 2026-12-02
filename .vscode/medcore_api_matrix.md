# MedCore HMS — API Endpoints & 9-Role RBAC Permissions Matrix

> **Implementation note:** Use this matrix to implement NestJS `@Roles()` guards, `TenantGuard`, and Supertest RBAC/tenancy integration tests. All endpoints (except `/auth/*` public routes and webhooks) require `JwtAuthGuard` + `TenantGuard` (`hospitalId` scoped from JWT unless `SUPER_ADMIN`).

---

## 1. Role Abbreviations
- **SA:** `SUPER_ADMIN` (Cross-tenant platform owner)
- **HA:** `HOSPITAL_ADMIN` (Single hospital config, staff, beds, analytics)
- **DR:** `DOCTOR` (Encounters, EMR, Rx, Lab orders, availability)
- **NR:** `NURSE` (Vitals, ward/bed notes, medication administration)
- **RC:** `RECEPTIONIST` (Patient registration, appointments, invoices)
- **LT:** `LAB_TECHNICIAN` (Receive orders, upload results, approve reports)
- **PH:** `PHARMACIST` (Verify Rx, FIFO dispense, inventory & expiry)
- **AC:** `ACCOUNTANT` (Financial reports, invoices, TPA insurance claims)
- **PT:** `PATIENT` (Own records, book appointments, download PDFs, pay)

---

## 2. Complete API Endpoints & Permissions Matrix

| Module | Method & Path | SA | HA | DR | NR | RC | LT | PH | AC | PT | Notes / Scope |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **Auth** | `POST /auth/register` | Y | Y | Y | Y | Y | Y | Y | Y | Y | Public; sends 6-digit email OTP |
| **Auth** | `POST /auth/login` | Y | Y | Y | Y | Y | Y | Y | Y | Y | Public; issues 15m JWT + 7d httpOnly RT |
| **Auth** | `POST /auth/refresh` | Y | Y | Y | Y | Y | Y | Y | Y | Y | Rotates Redis `rt:{userId}:{deviceId}` |
| **Auth** | `POST /auth/forgot-password` | Y | Y | Y | Y | Y | Y | Y | Y | Y | Public; sends reset email via Resend |
| **Auth** | `POST /auth/reset-password` | Y | Y | Y | Y | Y | Y | Y | Y | Y | Public; validates token & hashes (`bcrypt` 12) |
| **Auth** | `POST /auth/verify-email` | Y | Y | Y | Y | Y | Y | Y | Y | Y | Public; 6-digit OTP verification |
| **Auth** | `POST /auth/verify-phone` | Y | Y | Y | Y | Y | Y | Y | Y | Y | Twilio SMS OTP verification |
| **Auth** | `POST /auth/logout` | Y | Y | Y | Y | Y | Y | Y | Y | Y | Revokes refresh token in Redis |
| **Auth** | `GET /auth/me` | Y | Y | Y | Y | Y | Y | Y | Y | Y | Returns profile + permissions |
| **Users** | `GET /users/:id` | Y | Y | Self | Self | Self | Self | Self | Self | Self | `HA` scoped to own `hospitalId` |
| **Hospitals** | `GET /hospitals` | Y | - | - | - | - | - | - | - | - | `SA` lists/verifies all tenant hospitals |
| **Hospitals** | `POST /hospitals` | Y | - | - | - | - | - | - | - | - | `SA` onboarding flow |
| **Depts** | `GET /hospitals/:id/departments` | Y | Y | Y | Y | Y | Y | Y | Y | Y | Staff & patients of that hospital |
| **Rooms** | `GET /rooms` & `PATCH /rooms/:id` | - | Y | - | Y | Y | - | - | - | - | Bed occupancy & ward management |
| **Doctors** | `GET /doctors?hospitalId=&specialisation=` | Y | Y | Y | Y | Y | Y | Y | Y | Y | Any authenticated user (tenant-scoped) |
| **Appts** | `POST /appointments` | - | - | - | - | Y | - | - | - | Y | Uses `SELECT FOR UPDATE` slot lock |
| **Appts** | `PATCH /appointments/:id/status` | - | - | Y | - | Y | - | - | - | Cancel | `PENDING -> CONFIRMED -> IN_PROGRESS -> COMPLETED` |
| **EMR** | `POST /medical-records` | - | - | Y | - | - | - | - | - | - | Append-only; `pgcrypto` encrypted notes |
| **EMR** | `GET /medical-records/:patientId` | - | - | Y | Y | - | - | - | - | Own | `PT` can only read own `patientId` |
| **Nursing** | `POST /nursing-notes` | - | - | Y | Y | - | - | - | - | - | Ward vitals & medication admin notes |
| **Rx** | `POST /prescriptions` | - | - | Y | - | - | - | - | - | - | Linked to `MedicalRecord` |
| **Rx** | `GET /prescriptions/:id/pdf` | - | - | Y | - | - | - | Y | - | Own | Puppeteer HTML-to-PDF with signature |
| **Lab** | `POST /lab-orders` | - | - | Y | - | - | - | - | - | - | Creates order with `LabTest` items |
| **Lab** | `PATCH /lab-orders/:id/result` | - | - | - | - | - | Y | - | - | - | Auto-flags abnormal values vs range |
| **Pharmacy** | `GET /medicines?search=&hospitalId=` | - | Y | Y | - | - | - | Y | - | - | Inventory & batch lookup |
| **Pharmacy** | `POST /pharmacy/dispense/:rxId` | - | - | - | - | - | - | Y | - | - | FIFO oldest non-expired batch; blocks expired |
| **Billing** | `POST /invoices` | - | Y | - | - | Y | - | - | Y | - | Aggregates Consult + Lab + Pharmacy + Room |
| **Payments** | `POST /payments/webhook/stripe` | - | - | - | - | - | - | - | - | - | Signature-verified webhook (Stripe/Razorpay) |
| **TPA** | `POST /insurance-claims` | - | - | - | - | Y | - | - | Y | - | Separate TPA claim workflow |
| **Analytics** | `GET /analytics/revenue?from=&to=` | Y | Y | - | - | - | - | - | Y | - | `SA` global; `HA`/`AC` hospital-scoped |
| **Notifs** | `GET /notifications/me` | Y | Y | Y | Y | Y | Y | Y | Y | Y | Own notifications only |
