-- Doctors may work in more than one department (PRD 7.2), differential diagnosis encrypted like
-- the confirmed diagnosis (PRD 7.3), and a hospital+date index for dashboard queries.
-- DropIndex
DROP INDEX "Appointment_hospitalId_idx";

-- AlterTable
ALTER TABLE "MedicalRecord" ADD COLUMN     "differentialDiagnosis" TEXT;

-- CreateTable
CREATE TABLE "_DoctorAdditionalDepartments" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_DoctorAdditionalDepartments_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "_DoctorAdditionalDepartments_B_index" ON "_DoctorAdditionalDepartments"("B");

-- CreateIndex
CREATE INDEX "Appointment_hospitalId_scheduledAt_idx" ON "Appointment"("hospitalId", "scheduledAt");

-- AddForeignKey
ALTER TABLE "_DoctorAdditionalDepartments" ADD CONSTRAINT "_DoctorAdditionalDepartments_A_fkey" FOREIGN KEY ("A") REFERENCES "Department"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_DoctorAdditionalDepartments" ADD CONSTRAINT "_DoctorAdditionalDepartments_B_fkey" FOREIGN KEY ("B") REFERENCES "Doctor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

