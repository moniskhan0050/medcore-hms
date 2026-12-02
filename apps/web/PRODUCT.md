# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Nine roles inside one multi-tenant hospital system: Super Admin (platform owner across hospitals), Hospital Admin, Doctor, Nurse, Receptionist, Lab Technician, Pharmacist, Accountant, and Patient. Staff work mostly on desktop at hospital counters, wards and labs; doctors and patients also use phones. Every staff role lands on its own role-aware dashboard; patients use a separate self-service portal.

## Product Purpose

MedCore HMS runs a hospital's daily flow end to end: patient registration, appointment booking with zero double-booking, the clinical encounter (vitals, ICD-10 diagnosis, prescriptions, lab orders), lab results with senior approval, FIFO pharmacy dispensing, unified billing with TPA insurance claims and online payment, and analytics. It is a portfolio / college project: success means a reviewer opening it is impressed by both the engineering and the craft of the interface.

## Positioning

One workspace where every hospital role sees only its own slice of the same patient journey: booking → encounter → lab → pharmacy → invoice, isolated per hospital and audited.

## Operating Context

- Hospital front desk, wards, lab benches, pharmacy counters, accounts office: desktop monitors in bright indoor light, used all day.
- Doctors moving between consultations; patients checking appointments, records and bills on their phones.
- Real-time notifications (Socket.IO) for bookings, lab results and payments.
- Documents produced: prescription PDFs with doctor signature, lab report PDFs, invoices.

## Capabilities and Constraints

- Stack: Next.js 15 App Router, React 19, Tailwind 3, Radix primitives, TanStack Query, Zustand, Recharts, Framer Motion, lucide icons.
- Routes: `(auth)` login/register/verify/forgot/reset, `(dashboard)` role-aware staff screens, `(portal)` patient screens. The root `/` is the public landing page.
- Currency INR; hospital timezone Asia/Kolkata.
- Terminology: appointment statuses PENDING → CONFIRMED → IN_PROGRESS → COMPLETED (plus CANCELLED, NO_SHOW); lab orders ORDERED → SAMPLE_COLLECTED → PROCESSING → APPROVED; invoices DRAFT / ISSUED / PAID / FAILED; rooms OPD / WARD / ICU / OT.
- Security behaviour (tenant isolation, RBAC, CSRF, encrypted diagnosis) must not change.

## Brand Commitments

Product name "MedCore HMS". No logo, palette, or typeface is binding; the existing teal look is not a commitment.

Standing preference (user chose it on 2026-11-18): the category standard, a clean light clinical SaaS look, executed at full craft. Quality bar: Stripe Dashboard, Linear, Vercel Dashboard, and modern healthtech (Practo / One Medical). Convention is the commitment; no novelty world.

## Evidence on Hand

- Seeded demo data: 2 hospitals (CityCare Multispeciality, Sunrise), 8 doctors, 30 patients, 14 days of appointments, invoices, lab orders.
- No real customers, testimonials, hospital partners, uptime figures or pricing exist. Never invent them.

## Product Principles

1. Each role sees its own work first; nothing on screen belongs to another role's job.
2. Clinical and money states are never ambiguous: status, abnormal flags and amounts read at a glance.
3. Show the real system working (live data, real flows) instead of claiming capabilities.
4. Desktop is the primary workspace; every screen still works on a phone.

## Accessibility & Inclusion

WCAG 2.2 AA contrast and keyboard access; status never conveyed by colour alone.
