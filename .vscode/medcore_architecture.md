# MedCore HMS — Complete PRD-Aligned Architecture & Implementation Blueprint

> **Instructions for Claude Code:** Read this entire file before writing any code. It is 100% aligned with the **MedCore HMS v1.0 PRD** — covering the exact component architecture, 3NF database ER diagram, all 9 roles, concurrency & security controls, and monorepo structure. Follow the invariants strictly.

---

## 1. High-Level System Architecture (PRD Section 03 & 04)

```mermaid
flowchart TB
    subgraph Client["Client & Frontend Layer (Browser / PWA -> Vercel)"]
        PWA["Browser / PWA"]
        UI["Next.js 15 (App Router) + React 19 + TypeScript"]
        SHADCN["Shadcn UI + Tailwind CSS + Framer Motion + Recharts"]
        STATE["TanStack Query (Server) + Zustand (Client)"]
        FORM["React Hook Form + Zod + DOMPurify (XSS)"]
        WS_CLIENT["Socket.IO Client (Real-time Alerts)"]
        PWA <--> UI
    end

    subgraph Edge["Edge & Security Layer"]
        NGINX["Nginx Reverse Proxy (HTTPS/SSL Termination + Edge Rate Limit)"]
    end

    subgraph API["Backend Layer (NestJS + TypeScript — Port 3001)"]
        GUARDS["Global Pipeline: Helmet + CORS + RateLimit -> JwtAuthGuard -> TenantGuard (hospitalId) -> RolesGuard (9 Roles)"]

        subgraph Modules["NestJS Feature Modules (No Circular Dependencies)"]
            M_AUTH["AuthModule (JWT + Refresh Rotation + Google OAuth + Email/SMS OTP)"]
            M_HOSP["HospitalModule (Onboarding + Depts + Rooms/Beds + Doctors)"]
            M_APPT["AppointmentModule (Weekly Schedule + Slot Locking + Emergency)"]
            M_EMR["EmrModule (Append-Only Records + pgcrypto + Multer/Sharp)"]
            M_RX["PrescriptionModule (Medicine Search + Signature + Puppeteer PDF)"]
            M_LAB["LabModule (Orders + Results + Senior Approval + Range Flags)"]
            M_PHARM["PharmacyModule (Batch Inventory + FIFO + 30d Expiry Cron)"]
            M_BILL["BillingModule (Unified Invoice + TPA Claims + Webhooks)"]
            M_NOTIF["NotificationModule (Event Bus + Fan-out Queues)"]
            M_ANALYT["AnalyticsModule (KPIs + Revenue + Bed Occupancy)"]
            M_AUDIT["AuditInterceptor (Logs all C/U/D ops with userId & IP)"]
        end

        WS_SERVER["Socket.IO Gateway (Rooms per userId & hospitalId)"]
    end

    subgraph Data["Data, Queues, Storage & Third-Party Services"]
        PG[("PostgreSQL 16 (Prisma ORM, 3NF, Row-level hospitalId, pgcrypto)")]
        REDIS[("Redis 7 (rt:userId:deviceId, 60s Slot Cache, Rate Limits)")]
        BULL["BullMQ Workers (Resend Email, Twilio SMS, 24h/1h Reminders, Nightly Expiry, Puppeteer PDF)"]
        S3["AWS S3 / Cloudinary (EMR Scans <=20MB, Lab PDFs, Doctor Signatures)"]
        PAY["Stripe / Razorpay (Test Mode + Signed Webhooks)"]
        COMMS["Resend (Email) + Twilio (SMS / Phone OTP)"]
        SENTRY["Sentry (Error & Performance Monitoring)"]
    end

    UI <-->|"HTTPS REST + WSS"| NGINX
    NGINX <-->|"Proxy /api & /socket.io"| GUARDS
    GUARDS --> Modules
    Modules <-->|"Prisma Client"| PG
    Modules <-->|"Session & Cache"| REDIS
    Modules -->|"Enqueue Jobs"| BULL
    BULL --> COMMS
    BULL --> PG
    M_NOTIF --> WS_SERVER
    WS_SERVER -.->|"Real-time Push"| WS_CLIENT
    M_EMR --> S3
    M_LAB --> S3
    M_RX --> S3
    M_BILL <-->|"Checkout & Verified Webhooks"| PAY
    API -.->|"Telemetry"| SENTRY
    Client -.->|"Telemetry"| SENTRY
```

---

## 2. Database Entity-Relationship Diagram (PRD Section 05 — 3NF + Multi-Tenant)

**Critical Database Rules from PRD:**
1. **Multi-Tenancy:** Every hospital-specific table MUST carry an indexed `hospitalId` foreign key. `SUPER_ADMIN` operates across tenants; all other 8 roles are scoped to one `hospitalId` at auth time.
2. **Soft Deletes:** `Patient`, `Doctor`, and `Appointment` MUST use `deletedAt DateTime?` — medical records are append-only and never permanently deleted.
3. **Reusable `Address` Model:** Shared by `Hospital`, `Patient`, and pharmacy suppliers instead of duplicating address columns.
4. **Column Encryption:** `MedicalRecord.diagnosis` and clinical notes encrypted at rest using PostgreSQL `pgcrypto`.

```mermaid
erDiagram
    Address ||--o| Hospital : locates
    Address ||--o{ Patient : locates

    Hospital ||--o{ Department : has
    Hospital ||--o{ Room : manages
    Hospital ||--o{ User : employs
    Hospital ||--o{ Patient : registers
    Hospital ||--o{ Medicine : stocks
    Hospital ||--o{ LabTest : defines
    Hospital ||--o{ Invoice : issues

    User ||--o| Doctor : "is a"
    User ||--o| Patient : "is a"
    User ||--o{ Notification : receives
    User ||--o{ AuditLog : triggers

    Department ||--o{ Doctor : contains
    Department ||--o{ Room : owns
    Department ||--o{ Appointment : hosts

    Doctor ||--o{ DoctorAvailability : defines
    Doctor ||--o{ Appointment : conducts
    Doctor ||--o{ MedicalRecord : authors

    Patient ||--o{ Appointment : books
    Patient ||--o{ MedicalRecord : owns
    Patient ||--o{ VaccinationRecord : tracks
    Patient ||--o{ Invoice : billed_to

    Appointment ||--o| MedicalRecord : generates
    Appointment ||--o| Invoice : settles

    MedicalRecord ||--o{ Prescription : includes
    MedicalRecord ||--o{ LabOrder : requests

    Prescription ||--o{ PrescriptionItem : contains
    Medicine ||--o{ PrescriptionItem : prescribed_in
    Medicine ||--o{ MedicineBatch : stocked_as

    LabOrder ||--o{ LabTestItem : contains
    LabTest ||--o{ LabTestItem : templates

    Invoice ||--o{ InvoiceItem : itemizes
    Invoice ||--o| InsuranceClaim : "optional TPA"

    Address {
        string id PK
        string line1
        string city
        string state
        string postalCode
        string country
    }

    Hospital {
        string id PK
        string name
        string slug UK
        string addressId FK
        boolean isVerified
        datetime createdAt
    }

    Room {
        string id PK
        string hospitalId FK
        string departmentId FK
        string roomNumber
        enum type "OPD|WARD|ICU|OT"
        boolean isOccupied
        decimal dailyRate
    }

    User {
        string id PK
        string hospitalId FK "Nullable only for SUPER_ADMIN"
        string email UK
        string phone
        string passwordHash "bcrypt cost 12"
        enum role "SUPER_ADMIN|HOSPITAL_ADMIN|DOCTOR|NURSE|RECEPTIONIST|LAB_TECH|PHARMACIST|ACCOUNTANT|PATIENT"
        boolean isEmailVerified
        boolean isPhoneVerified
        datetime deletedAt
    }

    Doctor {
        string id PK
        string userId FK
        string hospitalId FK
        string departmentId FK
        string specialisation
        decimal consultationFee
        string signatureUrl
        datetime deletedAt
    }

    DoctorAvailability {
        string id PK
        string doctorId FK
        int dayOfWeek "0-6"
        string startTime "09:00"
        string endTime "13:00"
        int slotDurationMin "30"
    }

    Patient {
        string id PK
        string userId FK
        string hospitalId FK
        string addressId FK
        string bloodGroup
        json allergies
        json familyHistory "diabetes, hypertension, cancer, cardiac"
        datetime deletedAt
    }

    VaccinationRecord {
        string id PK
        string patientId FK
        string vaccineName
        string batchNumber
        datetime administeredAt
        datetime nextDueDate
    }

    Appointment {
        string id PK
        string hospitalId FK
        string doctorId FK
        string patientId FK
        string departmentId FK
        datetime scheduledAt
        enum status "PENDING|CONFIRMED|IN_PROGRESS|COMPLETED|CANCELLED|NO_SHOW"
        boolean isEmergency
        datetime deletedAt
    }

    MedicalRecord {
        string id PK
        string hospitalId FK
        string appointmentId FK
        string patientId FK
        string doctorId FK
        json vitals "BP, pulse, temp, SpO2, height, weight, BMI"
        string chiefComplaint
        string icd10Code
        string diagnosis "pgcrypto encrypted"
        string treatmentPlan "pgcrypto encrypted"
        json attachments "S3 URLs max 20MB"
        datetime createdAt
    }

    Prescription {
        string id PK
        string hospitalId FK
        string medicalRecordId FK
        string pdfUrl
        datetime createdAt
    }

    PrescriptionItem {
        string id PK
        string prescriptionId FK
        string medicineId FK
        string dosage "500mg"
        string frequency "OD|BD|TDS|QID|SOS"
        int durationDays
        string instructions
    }

    Medicine {
        string id PK
        string hospitalId FK
        string name
        enum form "TABLET|CAPSULE|SYRUP|INJECTION|TOPICAL"
        int reorderLevel
    }

    MedicineBatch {
        string id PK
        string medicineId FK
        string batchNumber
        datetime mfgDate
        datetime expiryDate
        int quantity
        decimal unitCost
        decimal mrp
    }

    LabTest {
        string id PK
        string hospitalId FK
        string name
        string unit
        string referenceRangeMale
        string referenceRangeFemale
        decimal price
    }

    LabOrder {
        string id PK
        string hospitalId FK
        string medicalRecordId FK
        enum status "ORDERED|SAMPLE_COLLECTED|PROCESSING|APPROVED"
        string reportPdfUrl
        string approvedByUserId
    }

    LabTestItem {
        string id PK
        string labOrderId FK
        string labTestId FK
        string resultValue
        boolean isAbnormal "auto-flagged vs referenceRange"
    }

    Invoice {
        string id PK
        string hospitalId FK
        string appointmentId FK
        string patientId FK
        decimal totalAmount
        enum status "DRAFT|ISSUED|PAID|FAILED"
        string paymentProvider "STRIPE|RAZORPAY|CASH|INSURANCE"
        string externalPaymentId
    }

    InvoiceItem {
        string id PK
        string invoiceId FK
        enum department "CONSULTATION|LAB|PHARMACY|ROOM"
        string description
        int quantity
        decimal unitPrice
        decimal lineTotal
    }

    InsuranceClaim {
        string id PK
        string invoiceId FK
        string tpaProvider
        string policyNumber
        enum status "SUBMITTED|UNDER_REVIEW|APPROVED|REJECTED"
    }

    Notification {
        string id PK
        string userId FK
        string hospitalId FK
        string entityType
        string entityId
        string message
        boolean isRead
        datetime createdAt
    }

    AuditLog {
        string id PK
        string hospitalId FK
        string userId FK
        string action "CREATE|UPDATE|DELETE"
        string entityType
        string entityId
        string ipAddress
        datetime createdAt
    }
```

---

## 3. Critical End-to-End Workflow & Concurrency Sequence

```mermaid
sequenceDiagram
    autonumber
    actor P as Patient / Receptionist
    participant API as NestJS API + Guards
    participant DB as PostgreSQL (Prisma)
    participant Q as Redis + BullMQ
    actor D as Doctor
    actor LP as Lab & Pharmacy
    participant PAY as Stripe / Razorpay

    Note over P,DB: 1. Concurrent Appointment Booking (Zero Double-Booking)
    P->>API: POST /appointments (doctorId, scheduledAt, isEmergency)
    API->>API: Verify JWT + hospitalId + Role
    API->>DB: BEGIN TX -> SELECT ... FOR UPDATE (unless isEmergency)
    alt Slot taken or Patient has overlapping appointment
        DB-->>API: Conflict
        API-->>P: 409 SLOT_UNAVAILABLE
    else Slot free
        DB-->>API: Insert Appointment (CONFIRMED) -> COMMIT
        API->>Q: Fan-out: Resend Email + Twilio SMS + Socket.IO + 24h/1h Reminders
        API-->>P: 201 Appointment Created
    end

    Note over D,LP: 2. Clinical Encounter (EMR + Puppeteer Rx + Lab)
    D->>API: PATCH /appointments/:id/status (IN_PROGRESS)
    D->>API: POST /medical-records (vitals + auto BMI, ICD-10, pgcrypto diagnosis)
    D->>API: POST /prescriptions (medicines, dosage, doctor SVG/PNG signature -> Puppeteer PDF)
    D->>API: POST /lab-orders (LabTest IDs)
    LP->>API: PATCH /lab-orders/:id/result (auto-flag abnormal vs LabTest range -> Senior approval)
    API->>Q: Fan-out Notification (Socket.IO + Email to Doctor & Patient)
    LP->>API: POST /pharmacy/dispense/:rxId (FIFO oldest non-expired MedicineBatch)

    Note over P,PAY: 3. Unified Billing, TPA & Webhook Verification
    API->>DB: Aggregate Consult + Lab + Pharmacy + Room into Invoice (ISSUED)
    P->>PAY: Pay via Stripe Card / Razorpay UPI (or submit InsuranceClaim TPA)
    PAY->>API: POST /payments/webhook (Signed Payload)
    API->>API: Verify Cryptographic Webhook Signature
    API->>DB: Update Invoice = PAID + Write AuditLog
    API->>Q: Fan-out Receipt Email (Resend) + SMS (Twilio) + Socket.IO
```

---

## 4. Monorepo Structure & Non-Negotiable Rules for Claude Code

```text
medcore-hms/
├── pnpm-workspace.yaml
├── docker-compose.yml              # postgres:16-alpine, redis:7-alpine, api, web, nginx
├── .github/workflows/ci.yml        # Lint, tsc --noEmit, Jest unit + integration tests
├── packages/
│   └── types/                      # Shared TypeScript DTOs, Enums, API Response Envelopes
├── apps/
│   ├── api/                        # NestJS Backend (Port 3001)
│   │   ├── prisma/
│   │   │   ├── schema.prisma       # 3NF schema (all 20 models above + indexes)
│   │   │   └── seed.ts             # 2 hospitals, 8 doctors, 30 patients, 14-day history
│   │   └── src/
│   │       ├── common/             # TenantGuard, RolesGuard, AuditInterceptor, LogSanitiser, HttpExceptionFilter
│   │       ├── modules/            # auth, hospitals, appointments, emr, prescriptions, lab, pharmacy, billing, notifications, analytics
│   │       └── main.ts             # Helmet, strict CORS, RateLimit, ValidationPipe, Swagger (/api/docs)
│   └── web/                        # Next.js 15 App Router Frontend (Port 3000)
│       └── src/
│           ├── app/(auth)/         # Login, Register, Forgot Password, MFA/OTP screens
│           ├── app/(dashboard)/    # Role-aware routes (Admin, Doctor, Nurse, Receptionist, Lab, Pharmacy, Accountant)
│           ├── app/(portal)/       # Patient self-service portal
│           ├── components/         # ui/ (Shadcn), shared/ (DataTable, StatCard), modules/
│           ├── hooks/              # useAuth, useRealtime, useDebounce
│           ├── services/           # TanStack Query API hooks
│           └── store/              # Zustand (authStore, notificationStore, sidebarStore)
```

### Mandatory Implementation & Security Invariants (PRD Section 10 & 11)
1. **Standard API Envelope:** Always return `{ success: true, data, message }`, `{ success: false, error: { code, message } }`, or paginated `{ success: true, data, meta: { page, limit, total, totalPages } }`.
2. **Tenancy Isolation:** Never trust `hospitalId` from request body; always enforce `req.user.hospitalId` in `TenantGuard` (except `SUPER_ADMIN`).
3. **Auth & Token Security:** `bcrypt` cost 12, JWT (15m) + Refresh Token (7d, `httpOnly`, `SameSite=Strict`, CSRF token), Redis key `rt:{userId}:{deviceId}` with rotation on `/auth/refresh`. Never log passwords, tokens, or OTPs.
4. **Rate Limiting & Sanitization:** `100 req/15m` on auth endpoints, `1000 req/min` on API. Use `DOMPurify` on frontend HTML inputs and `class-validator` on NestJS DTOs.
5. **FIFO & Expiry Block:** Pharmacy dispense MUST pick the oldest batch with `quantity > 0` and `expiryDate > now()`, plus a nightly BullMQ job alerting on batches expiring within 30 days.
6. **Mandatory Tests:** Jest + Supertest for: (a) cross-hospital tenancy isolation, (b) patient-to-patient record isolation, (c) concurrent double-booking prevention, (d) refresh token reuse rejection, (e) expired medicine dispense rejection, (f) invoice line-item sum integrity, and (g) simulated payment webhook signature test.
