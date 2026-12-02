# MedCore HMS — Entity-relationship diagram

Generated from `apps/api/prisma/schema.prisma` by `pnpm --filter api erd` — do not edit by hand.
25 models · 46 relationships. Every tenant-owned table carries `hospitalId`.

```mermaid
erDiagram
  Address {
    String id PK
    String line1
    String line2 "optional"
    String city
    String state
    String postalCode
    String country
  }
  Hospital {
    String id PK
    String name
    String slug UK
    String phone "optional"
    String email "optional"
    Boolean isVerified
    String addressId FK, UK "optional"
    DateTime createdAt
    DateTime updatedAt
  }
  Department {
    String id PK
    String hospitalId FK
    String name
    String description "optional"
    DateTime createdAt
  }
  Room {
    String id PK
    String hospitalId FK
    String departmentId FK
    String roomNumber
    RoomType type
    Boolean isOccupied
    Decimal dailyRate
  }
  User {
    String id PK
    String hospitalId FK "optional"
    String email UK
    String phone "optional"
    String fullName
    String passwordHash
    String googleId UK "optional"
    Role role
    Boolean isEmailVerified
    Boolean isPhoneVerified
    DateTime deletedAt "optional"
    DateTime createdAt
    DateTime updatedAt
  }
  Doctor {
    String id PK
    String userId FK, UK
    String hospitalId FK
    String departmentId FK
    String specialisation
    String licenseNumber "optional"
    Decimal consultationFee
    String signatureUrl "optional"
    DateTime deletedAt "optional"
    DateTime createdAt
  }
  DoctorAvailability {
    String id PK
    String doctorId FK
    Int dayOfWeek
    String startTime
    String endTime
    Int slotDurationMin
  }
  Patient {
    String id PK
    String userId FK, UK
    String hospitalId FK
    String addressId FK "optional"
    DateTime dateOfBirth "optional"
    String gender "optional"
    String bloodGroup "optional"
    Json allergies "optional"
    Json familyHistory "optional"
    DateTime deletedAt "optional"
    DateTime createdAt
  }
  VaccinationRecord {
    String id PK
    String patientId FK
    String vaccineName
    String batchNumber "optional"
    DateTime administeredAt
    DateTime nextDueDate "optional"
  }
  NursingNote {
    String id PK
    String hospitalId
    String patientId FK
    String roomId FK "optional"
    String nurseUserId FK
    Json vitals "optional"
    String medicationAdministered "optional"
    String wardNote
    DateTime createdAt
  }
  Appointment {
    String id PK
    String hospitalId FK
    String doctorId FK
    String patientId FK
    String departmentId FK
    DateTime scheduledAt
    AppointmentStatus status
    Boolean isEmergency
    String notes "optional"
    DateTime deletedAt "optional"
    DateTime createdAt
    DateTime updatedAt
  }
  MedicalRecord {
    String id PK
    String hospitalId
    String appointmentId FK, UK
    String patientId FK
    String doctorId FK
    Json vitals
    String chiefComplaint
    String symptoms "optional"
    String icd10Code "optional"
    String diagnosis
    String differentialDiagnosis "optional"
    String treatmentPlan
    Json attachments "optional"
    DateTime createdAt
  }
  Prescription {
    String id PK
    String hospitalId
    String medicalRecordId FK
    String pdfUrl "optional"
    Boolean isDispensed
    Decimal dispensedAmount "optional"
    DateTime dispensedAt "optional"
    DateTime createdAt
  }
  PrescriptionItem {
    String id PK
    String prescriptionId FK
    String medicineId FK
    String dosage
    DosageFrequency frequency
    Int durationDays
    String instructions "optional"
  }
  Medicine {
    String id PK
    String hospitalId FK
    String name
    String genericName "optional"
    MedicineForm form
    Int reorderLevel
    DateTime createdAt
  }
  MedicineBatch {
    String id PK
    String medicineId FK
    String batchNumber
    DateTime mfgDate
    DateTime expiryDate
    Int quantity
    Decimal unitCost
    Decimal mrp
    String supplierId FK "optional"
    DateTime createdAt
  }
  Supplier {
    String id PK
    String hospitalId FK
    String name
    String phone "optional"
    String email "optional"
    String addressId FK, UK "optional"
    DateTime createdAt
  }
  LabTest {
    String id PK
    String hospitalId FK
    String name
    String unit
    String referenceRangeMale
    String referenceRangeFemale
    Decimal price
  }
  LabOrder {
    String id PK
    String hospitalId FK
    String medicalRecordId FK
    LabOrderStatus status
    String reportPdfUrl "optional"
    String resultedByUserId "optional"
    String approvedByUserId "optional"
    DateTime createdAt
    DateTime updatedAt
  }
  LabTestItem {
    String id PK
    String labOrderId FK
    String labTestId FK
    String resultValue "optional"
    Boolean isAbnormal
  }
  Invoice {
    String id PK
    String hospitalId FK
    String appointmentId FK, UK
    String patientId FK
    Decimal totalAmount
    InvoiceStatus status
    PaymentProvider paymentProvider "optional"
    String externalPaymentId "optional"
    DateTime paidAt "optional"
    DateTime createdAt
  }
  InvoiceItem {
    String id PK
    String invoiceId FK
    InvoiceDepartment department
    String description
    Int quantity
    Decimal unitPrice
    Decimal lineTotal
  }
  InsuranceClaim {
    String id PK
    String invoiceId FK, UK
    String tpaProvider
    String policyNumber
    Decimal claimAmount
    ClaimStatus status
    DateTime createdAt
  }
  Notification {
    String id PK
    String hospitalId FK "optional"
    String userId FK
    String entityType
    String entityId
    String message
    Boolean isRead
    DateTime createdAt
  }
  AuditLog {
    String id PK
    String hospitalId FK "optional"
    String userId FK
    String action
    String entityType
    String entityId
    String ipAddress "optional"
    Json metadata "optional"
    DateTime createdAt
  }
  Address |o--o| Hospital : hospital
  Address |o--o{ Patient : patients
  Address |o--o| Supplier : supplier
  Hospital ||--o{ Department : departments
  Hospital ||--o{ Room : rooms
  Hospital |o--o{ User : users
  Hospital ||--o{ Doctor : doctors
  Hospital ||--o{ Patient : patients
  Hospital ||--o{ Appointment : appointments
  Hospital ||--o{ Medicine : medicines
  Hospital ||--o{ Supplier : suppliers
  Hospital ||--o{ LabTest : labTests
  Hospital ||--o{ LabOrder : labOrders
  Hospital ||--o{ Invoice : invoices
  Hospital |o--o{ Notification : notifications
  Hospital |o--o{ AuditLog : auditLogs
  Department ||--o{ Doctor : doctors
  Department }o--o{ Doctor : additionalDoctors
  Department ||--o{ Room : rooms
  Department ||--o{ Appointment : appointments
  Room |o--o{ NursingNote : nursingNotes
  User ||--o| Doctor : doctor
  User ||--o| Patient : patient
  User ||--o{ NursingNote : nursingNotes
  User ||--o{ Notification : notifications
  User ||--o{ AuditLog : auditLogs
  Doctor ||--o{ DoctorAvailability : availabilities
  Doctor ||--o{ Appointment : appointments
  Doctor ||--o{ MedicalRecord : medicalRecords
  Patient ||--o{ Appointment : appointments
  Patient ||--o{ MedicalRecord : medicalRecords
  Patient ||--o{ VaccinationRecord : vaccinations
  Patient ||--o{ NursingNote : nursingNotes
  Patient ||--o{ Invoice : invoices
  Appointment ||--o| MedicalRecord : medicalRecord
  Appointment ||--o| Invoice : invoice
  MedicalRecord ||--o{ Prescription : prescriptions
  MedicalRecord ||--o{ LabOrder : labOrders
  Prescription ||--o{ PrescriptionItem : items
  PrescriptionItem }o--|| Medicine : medicine
  Medicine ||--o{ MedicineBatch : batches
  MedicineBatch }o--o| Supplier : supplier
  LabTest ||--o{ LabTestItem : orderItems
  LabOrder ||--o{ LabTestItem : items
  Invoice ||--o{ InvoiceItem : items
  Invoice ||--o| InsuranceClaim : insuranceClaim
```
