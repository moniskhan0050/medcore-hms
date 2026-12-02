import type { Role } from './enums';

/**
 * Permission keys mirror MEDCORE_API_MATRIX.md. The API enforces them with @Roles();
 * the web app uses the same map to decide which navigation and actions to show.
 */
export const PERMISSIONS = {
  'users.read': ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST', 'LAB_TECHNICIAN', 'PHARMACIST', 'ACCOUNTANT', 'PATIENT'],
  'users.manage': ['SUPER_ADMIN', 'HOSPITAL_ADMIN'],
  'hospitals.manage': ['SUPER_ADMIN'],
  'departments.read': ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST', 'LAB_TECHNICIAN', 'PHARMACIST', 'ACCOUNTANT', 'PATIENT'],
  'departments.manage': ['HOSPITAL_ADMIN'],
  'rooms.read': ['HOSPITAL_ADMIN', 'NURSE', 'RECEPTIONIST'],
  'rooms.update': ['HOSPITAL_ADMIN', 'NURSE', 'RECEPTIONIST'],
  'rooms.manage': ['HOSPITAL_ADMIN'],
  'doctors.read': ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST', 'LAB_TECHNICIAN', 'PHARMACIST', 'ACCOUNTANT', 'PATIENT'],
  'doctors.manage': ['HOSPITAL_ADMIN'],
  'doctors.availability': ['HOSPITAL_ADMIN', 'DOCTOR'],
  'patients.read': ['HOSPITAL_ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST', 'LAB_TECHNICIAN', 'PHARMACIST', 'ACCOUNTANT'],
  'patients.register': ['HOSPITAL_ADMIN', 'RECEPTIONIST'],
  'patients.update': ['HOSPITAL_ADMIN', 'RECEPTIONIST', 'DOCTOR', 'NURSE'],
  'appointments.read': ['HOSPITAL_ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST', 'ACCOUNTANT', 'PATIENT'],
  'appointments.create': ['RECEPTIONIST', 'PATIENT'],
  'appointments.status': ['DOCTOR', 'RECEPTIONIST', 'PATIENT'],
  'emr.create': ['DOCTOR'],
  'emr.read': ['DOCTOR', 'NURSE', 'PATIENT'],
  'vaccinations.create': ['DOCTOR', 'NURSE'],
  'nursing.create': ['DOCTOR', 'NURSE'],
  'nursing.read': ['DOCTOR', 'NURSE'],
  'prescriptions.create': ['DOCTOR'],
  'prescriptions.read': ['DOCTOR', 'PHARMACIST', 'PATIENT'],
  'prescriptions.pdf': ['DOCTOR', 'PHARMACIST', 'PATIENT'],
  'labTests.read': ['HOSPITAL_ADMIN', 'DOCTOR', 'LAB_TECHNICIAN'],
  'labTests.manage': ['HOSPITAL_ADMIN'],
  'labOrders.create': ['DOCTOR'],
  'labOrders.read': ['HOSPITAL_ADMIN', 'DOCTOR', 'LAB_TECHNICIAN', 'RECEPTIONIST', 'PATIENT'],
  'labOrders.collect': ['LAB_TECHNICIAN', 'RECEPTIONIST'],
  'labOrders.result': ['LAB_TECHNICIAN'],
  'labOrders.approve': ['LAB_TECHNICIAN', 'HOSPITAL_ADMIN'],
  'medicines.read': ['HOSPITAL_ADMIN', 'DOCTOR', 'PHARMACIST'],
  'medicines.manage': ['HOSPITAL_ADMIN', 'PHARMACIST'],
  'pharmacy.dispense': ['PHARMACIST'],
  'invoices.create': ['HOSPITAL_ADMIN', 'RECEPTIONIST', 'ACCOUNTANT'],
  'invoices.read': ['HOSPITAL_ADMIN', 'RECEPTIONIST', 'ACCOUNTANT', 'PATIENT'],
  'invoices.cash': ['RECEPTIONIST', 'ACCOUNTANT'],
  'invoices.checkout': ['RECEPTIONIST', 'PATIENT'],
  'claims.create': ['RECEPTIONIST', 'ACCOUNTANT'],
  'claims.read': ['HOSPITAL_ADMIN', 'RECEPTIONIST', 'ACCOUNTANT'],
  'claims.review': ['ACCOUNTANT'],
  'analytics.read': ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'ACCOUNTANT'],
  'notifications.read': ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST', 'LAB_TECHNICIAN', 'PHARMACIST', 'ACCOUNTANT', 'PATIENT'],
  'search.global': ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST', 'LAB_TECHNICIAN', 'PHARMACIST', 'ACCOUNTANT'],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function rolesFor(permission: Permission): Role[] {
  return [...PERMISSIONS[permission]];
}

export function can(role: Role | undefined | null, permission: Permission): boolean {
  return !!role && (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

export function permissionsForRole(role: Role): Permission[] {
  return (Object.keys(PERMISSIONS) as Permission[]).filter((p) => can(role, p));
}
