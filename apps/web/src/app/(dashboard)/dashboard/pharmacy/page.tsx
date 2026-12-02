import type { MedicineBatchDto, MedicineDto, SupplierDto } from '@medcore/types';
import type { Metadata } from 'next';
import { ExpiringStock, MedicinesView, SuppliersCard } from '@/components/modules/pharmacy';
import { PageHeader } from '@/components/shared/page-header';
import { requireRole, serverGet, serverPage } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Pharmacy' };

export default async function PharmacyPage() {
  const user = await requireRole(['HOSPITAL_ADMIN', 'DOCTOR', 'PHARMACIST']);
  const manages = user.role !== 'DOCTOR';
  const [initial, expiring, suppliers] = await Promise.all([
    serverPage<MedicineDto>('/medicines?page=1&limit=10'),
    manages ? serverGet<MedicineBatchDto[]>('/pharmacy/expiring?days=30&includeExpired=true') : Promise.resolve([]),
    manages ? serverGet<SupplierDto[]>('/suppliers') : Promise.resolve([]),
  ]);
  return (
    <>
      <PageHeader title="Pharmacy inventory" description="Stock counts only include non-expired batches." />
      <div className="grid gap-6 xl:grid-cols-3 [&>*]:min-w-0">
        <div className="xl:col-span-2"><MedicinesView initial={initial} role={user.role} /></div>
        {manages && (
          <div className="space-y-6">
            <ExpiringStock batches={expiring} />
            <SuppliersCard initial={suppliers} />
          </div>
        )}
      </div>
    </>
  );
}
