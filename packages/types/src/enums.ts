// Mirrors the Prisma enums so the web app never imports the Prisma client.
export const Role = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  HOSPITAL_ADMIN: 'HOSPITAL_ADMIN',
  DOCTOR: 'DOCTOR',
  NURSE: 'NURSE',
  RECEPTIONIST: 'RECEPTIONIST',
  LAB_TECHNICIAN: 'LAB_TECHNICIAN',
  PHARMACIST: 'PHARMACIST',
  ACCOUNTANT: 'ACCOUNTANT',
  PATIENT: 'PATIENT',
} as const;
export type Role = (typeof Role)[keyof typeof Role];
export const ROLES = Object.values(Role) as Role[];
export const STAFF_ROLES: Role[] = ROLES.filter((r) => r !== 'SUPER_ADMIN' && r !== 'PATIENT');

export const AppointmentStatus = {
  PENDING: 'PENDING',
  CONFIRMED: 'CONFIRMED',
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
  NO_SHOW: 'NO_SHOW',
} as const;
export type AppointmentStatus = (typeof AppointmentStatus)[keyof typeof AppointmentStatus];

export const RoomType = { OPD: 'OPD', WARD: 'WARD', ICU: 'ICU', OT: 'OT' } as const;
export type RoomType = (typeof RoomType)[keyof typeof RoomType];

export const MedicineForm = {
  TABLET: 'TABLET',
  CAPSULE: 'CAPSULE',
  SYRUP: 'SYRUP',
  INJECTION: 'INJECTION',
  TOPICAL: 'TOPICAL',
} as const;
export type MedicineForm = (typeof MedicineForm)[keyof typeof MedicineForm];

export const DosageFrequency = { OD: 'OD', BD: 'BD', TDS: 'TDS', QID: 'QID', SOS: 'SOS' } as const;
export type DosageFrequency = (typeof DosageFrequency)[keyof typeof DosageFrequency];

/** Units dispensed per day for each frequency (SOS dispensed as one unit per day of course). */
export const FREQUENCY_PER_DAY: Record<DosageFrequency, number> = { OD: 1, BD: 2, TDS: 3, QID: 4, SOS: 1 };

export const LabOrderStatus = {
  ORDERED: 'ORDERED',
  SAMPLE_COLLECTED: 'SAMPLE_COLLECTED',
  PROCESSING: 'PROCESSING',
  APPROVED: 'APPROVED',
} as const;
export type LabOrderStatus = (typeof LabOrderStatus)[keyof typeof LabOrderStatus];

export const InvoiceStatus = { DRAFT: 'DRAFT', ISSUED: 'ISSUED', PAID: 'PAID', FAILED: 'FAILED' } as const;
export type InvoiceStatus = (typeof InvoiceStatus)[keyof typeof InvoiceStatus];

export const InvoiceDepartment = {
  CONSULTATION: 'CONSULTATION',
  LAB: 'LAB',
  PHARMACY: 'PHARMACY',
  ROOM: 'ROOM',
} as const;
export type InvoiceDepartment = (typeof InvoiceDepartment)[keyof typeof InvoiceDepartment];

export const PaymentProvider = {
  STRIPE: 'STRIPE',
  RAZORPAY: 'RAZORPAY',
  CASH: 'CASH',
  INSURANCE: 'INSURANCE',
} as const;
export type PaymentProvider = (typeof PaymentProvider)[keyof typeof PaymentProvider];

export const ClaimStatus = {
  SUBMITTED: 'SUBMITTED',
  UNDER_REVIEW: 'UNDER_REVIEW',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
} as const;
export type ClaimStatus = (typeof ClaimStatus)[keyof typeof ClaimStatus];
