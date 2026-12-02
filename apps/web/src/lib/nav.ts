import { can, type Role } from '@medcore/types';
import {
  BarChart3,
  BedDouble,
  Bell,
  Building2,
  CalendarDays,
  ClipboardList,
  FlaskConical,
  HeartPulse,
  LayoutDashboard,
  Pill,
  Receipt,
  ShieldCheck,
  Stethoscope,
  UserCog,
  UserRound,
  Users,
} from 'lucide-react';
import type { NavItem } from '@/types';

export const DASHBOARD_NAV: NavItem[] = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { href: '/dashboard/appointments', label: 'Appointments', icon: CalendarDays, permission: 'appointments.read', group: 'Clinical' },
  { href: '/dashboard/patients', label: 'Patients', icon: Users, permission: 'patients.read', group: 'Clinical' },
  { href: '/dashboard/doctors', label: 'Doctors', icon: Stethoscope, roles: ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'RECEPTIONIST', 'NURSE', 'DOCTOR'], group: 'Clinical' },
  { href: '/dashboard/nursing', label: 'Nursing notes', icon: HeartPulse, permission: 'nursing.read', group: 'Clinical' },
  { href: '/dashboard/lab', label: 'Laboratory', icon: FlaskConical, roles: ['LAB_TECHNICIAN', 'DOCTOR', 'HOSPITAL_ADMIN', 'RECEPTIONIST'], group: 'Clinical' },
  { href: '/dashboard/prescriptions', label: 'Prescriptions', icon: ClipboardList, roles: ['DOCTOR', 'PHARMACIST'], group: 'Clinical' },
  { href: '/dashboard/hospitals', label: 'Hospitals', icon: Building2, permission: 'hospitals.manage', group: 'Operations' },
  { href: '/dashboard/rooms', label: 'Wards & beds', icon: BedDouble, permission: 'rooms.read', group: 'Operations' },
  { href: '/dashboard/pharmacy', label: 'Pharmacy', icon: Pill, permission: 'medicines.read', group: 'Operations' },
  { href: '/dashboard/staff', label: 'Staff & departments', icon: UserCog, roles: ['HOSPITAL_ADMIN'], group: 'Operations' },
  { href: '/dashboard/billing', label: 'Billing', icon: Receipt, permission: 'invoices.create', group: 'Finance' },
  { href: '/dashboard/insurance', label: 'Insurance (TPA)', icon: ShieldCheck, permission: 'claims.read', group: 'Finance' },
  { href: '/dashboard/analytics', label: 'Analytics', icon: BarChart3, permission: 'analytics.read', group: 'Finance' },
  { href: '/dashboard/notifications', label: 'Notifications', icon: Bell, group: 'Account' },
  { href: '/dashboard/profile', label: 'My profile', icon: UserRound, group: 'Account' },
];

export const PORTAL_NAV: NavItem[] = [
  { href: '/portal', label: 'Home', icon: LayoutDashboard },
  { href: '/portal/appointments', label: 'Appointments', icon: CalendarDays },
  { href: '/portal/records', label: 'Health records', icon: ClipboardList },
  { href: '/portal/invoices', label: 'Bills & payments', icon: Receipt },
  { href: '/portal/notifications', label: 'Notifications', icon: Bell },
  { href: '/portal/profile', label: 'Profile', icon: UserRound },
];

export function navFor(role: Role, items: NavItem[] = DASHBOARD_NAV): NavItem[] {
  return items.filter((i) => (i.roles ? i.roles.includes(role) : i.permission ? can(role, i.permission) : true));
}

