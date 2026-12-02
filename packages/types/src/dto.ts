import type {
  AppointmentStatus,
  ClaimStatus,
  DosageFrequency,
  InvoiceDepartment,
  InvoiceStatus,
  LabOrderStatus,
  MedicineForm,
  PaymentProvider,
  Role,
  RoomType,
} from './enums';
import type { Permission } from './permissions';

// ---------- Auth ----------
export interface LoginRequest {
  email: string;
  password: string;
  deviceId?: string;
}
export interface RegisterRequest {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
  hospitalSlug: string;
}
export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: Role;
  hospitalId: string | null;
  hospitalName: string | null;
  isEmailVerified: boolean;
  isPhoneVerified: boolean;
  doctorId: string | null;
  patientId: string | null;
  permissions: Permission[];
}
export interface LoginResponse {
  accessToken: string;
  user: AuthUser;
}

// ---------- Core entities ----------
export interface AddressDto {
  line1: string;
  line2?: string | null;
  city: string;
  state: string;
  postalCode: string;
  country?: string;
}
export interface HospitalDto {
  id: string;
  name: string;
  slug: string;
  phone: string | null;
  email: string | null;
  isVerified: boolean;
  address?: AddressDto | null;
  createdAt: string;
}
export interface DepartmentDto {
  id: string;
  hospitalId: string;
  name: string;
  description: string | null;
}
export interface RoomDto {
  id: string;
  hospitalId: string;
  departmentId: string;
  roomNumber: string;
  type: RoomType;
  isOccupied: boolean;
  dailyRate: string;
  department?: { name: string };
}
export interface UserDto {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: Role;
  hospitalId: string | null;
  isEmailVerified: boolean;
  createdAt: string;
}
export interface DoctorAvailabilityDto {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  slotDurationMin: number;
}
export interface DoctorDto {
  id: string;
  userId: string;
  hospitalId: string;
  departmentId: string;
  specialisation: string;
  licenseNumber: string | null;
  consultationFee: string;
  signatureUrl: string | null;
  user: { fullName: string; email: string; phone: string | null };
  department: { id: string; name: string };
  /** Departments the doctor also works in, besides the primary `department`. */
  additionalDepartments?: { id: string; name: string }[];
  availabilities?: DoctorAvailabilityDto[];
}
export interface SlotDto {
  start: string;
  end: string;
  available: boolean;
}
export interface Allergy {
  allergen: string;
  reaction?: string;
}
export interface FamilyHistory {
  diabetes?: boolean;
  hypertension?: boolean;
  cancer?: boolean;
  cardiac?: boolean;
}
export interface PatientDto {
  id: string;
  userId: string;
  hospitalId: string;
  dateOfBirth: string | null;
  gender: string | null;
  bloodGroup: string | null;
  allergies: Allergy[] | null;
  familyHistory: FamilyHistory | null;
  user: { fullName: string; email: string; phone: string | null };
  address?: AddressDto | null;
  createdAt: string;
}
export interface AppointmentDto {
  id: string;
  hospitalId: string;
  doctorId: string;
  patientId: string;
  departmentId: string;
  scheduledAt: string;
  status: AppointmentStatus;
  isEmergency: boolean;
  notes: string | null;
  doctor: { id: string; specialisation: string; user: { fullName: string } };
  patient: { id: string; user: { fullName: string; phone: string | null } };
  department: { id: string; name: string };
  medicalRecord?: { id: string } | null;
  invoice?: { id: string; status: InvoiceStatus } | null;
}

// ---------- Clinical ----------
export interface Vitals {
  bp?: string;
  pulse?: number;
  temp?: number;
  spo2?: number;
  heightCm?: number;
  weightKg?: number;
  bmi?: number;
}
export interface VaccinationDto {
  id: string;
  vaccineName: string;
  batchNumber: string | null;
  administeredAt: string;
  nextDueDate: string | null;
}
export interface PrescriptionItemDto {
  id: string;
  medicineId: string;
  dosage: string;
  frequency: DosageFrequency;
  durationDays: number;
  instructions: string | null;
  medicine: { name: string; genericName: string | null; form: MedicineForm };
}
export interface PrescriptionDto {
  id: string;
  medicalRecordId: string;
  pdfUrl: string | null;
  isDispensed: boolean;
  dispensedAmount: string | null;
  createdAt: string;
  items: PrescriptionItemDto[];
  medicalRecord?: {
    patient: { id: string; user: { fullName: string } };
    doctor: { user: { fullName: string } };
  };
}
export interface LabTestDto {
  id: string;
  name: string;
  unit: string;
  referenceRangeMale: string;
  referenceRangeFemale: string;
  price: string;
}
export interface LabTestItemDto {
  id: string;
  labTestId: string;
  resultValue: string | null;
  isAbnormal: boolean;
  labTest: LabTestDto;
}
export interface LabOrderDto {
  id: string;
  medicalRecordId: string;
  status: LabOrderStatus;
  reportPdfUrl: string | null;
  approvedByUserId: string | null;
  resultedByUserId: string | null;
  createdAt: string;
  items: LabTestItemDto[];
  medicalRecord?: {
    patient: { id: string; gender: string | null; user: { fullName: string } };
    doctor: { user: { fullName: string } };
  };
}
export interface MedicalRecordDto {
  id: string;
  appointmentId: string;
  patientId: string;
  doctorId: string;
  vitals: Vitals;
  chiefComplaint: string;
  symptoms: string | null;
  icd10Code: string | null;
  diagnosis: string;
  differentialDiagnosis: string | null;
  treatmentPlan: string;
  attachments: string[] | null;
  createdAt: string;
  doctor: { user: { fullName: string }; specialisation: string };
  prescriptions: PrescriptionDto[];
  labOrders: LabOrderDto[];
}
export interface PatientChartDto {
  patient: PatientDto;
  vaccinations: VaccinationDto[];
  records: MedicalRecordDto[];
}
export interface NursingNoteDto {
  id: string;
  patientId: string;
  roomId: string | null;
  vitals: Vitals | null;
  medicationAdministered: string | null;
  wardNote: string;
  createdAt: string;
  nurse: { fullName: string };
  room?: { roomNumber: string } | null;
}

// ---------- Pharmacy ----------
export interface MedicineBatchDto {
  id: string;
  medicineId: string;
  batchNumber: string;
  mfgDate: string;
  expiryDate: string;
  quantity: number;
  unitCost: string;
  mrp: string;
  supplierId?: string | null;
  supplier?: { name: string } | null;
  medicine?: { name: string };
}
export interface MedicineDto {
  id: string;
  name: string;
  genericName: string | null;
  form: MedicineForm;
  reorderLevel: number;
  stock: number;
  batches?: MedicineBatchDto[];
}
export interface SupplierDto {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: AddressDto | null;
  _count?: { batches: number };
}

// ---------- Billing ----------
export interface InvoiceItemDto {
  id: string;
  department: InvoiceDepartment;
  description: string;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
}
export interface InsuranceClaimDto {
  id: string;
  invoiceId: string;
  tpaProvider: string;
  policyNumber: string;
  claimAmount: string;
  status: ClaimStatus;
  createdAt: string;
  invoice?: { id: string; totalAmount: string; patient: { user: { fullName: string } } };
}
export interface InvoiceDto {
  id: string;
  appointmentId: string;
  patientId: string;
  totalAmount: string;
  status: InvoiceStatus;
  paymentProvider: PaymentProvider | null;
  externalPaymentId: string | null;
  paidAt: string | null;
  createdAt: string;
  items: InvoiceItemDto[];
  patient?: { user: { fullName: string } };
  insuranceClaim?: InsuranceClaimDto | null;
}
export interface CheckoutResponse {
  provider: 'STRIPE' | 'RAZORPAY';
  clientSecret?: string;
  orderId?: string;
  keyId?: string;
  amount: number;
  currency: string;
}

// ---------- Notifications & analytics ----------
export interface NotificationDto {
  id: string;
  entityType: string;
  entityId: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}
export interface RevenueReport {
  from: string;
  to: string;
  total: string;
  byDepartment: { department: InvoiceDepartment; total: string }[];
  daily: { date: string; total: number }[];
}
export interface KpiReport {
  hospitals: number;
  patients: number;
  doctors: number;
  appointmentsToday: number;
  bedOccupancyPct: number;
  occupiedBeds: number;
  totalBeds: number;
  pendingLabOrders: number;
  lowStockMedicines: number;
  revenueThisMonth: string;
  appointmentsByStatus: { status: AppointmentStatus; count: number }[];
  /** Distinct patients with a (not cancelled) visit today. */
  patientsToday: number;
  revenueToday: string;
  /** Doctors whose weekly schedule includes today. */
  activeDoctors: number;
  appointmentsLast7Days: { date: string; count: number }[];
  /** Ward + ICU beds per department. */
  departmentOccupancy: { department: string; occupied: number; total: number }[];
  /** New patient registrations per month, last 6 months (YYYY-MM). */
  patientGrowth: { month: string; count: number }[];
  recentActivity: { id: string; action: string; entityType: string; createdAt: string; user: string }[];
}
export const SEARCH_TYPES = ['patients', 'doctors', 'medicines'] as const;
export type SearchType = (typeof SEARCH_TYPES)[number];
export interface SearchResults {
  patients: { id: string; fullName: string; email: string }[];
  doctors: { id: string; fullName: string; specialisation: string }[];
  medicines: { id: string; name: string; genericName: string | null }[];
  /** Matches per type, so callers can paginate (`?type=&page=`). */
  totals: Record<SearchType, number>;
  page: number;
  limit: number;
}
