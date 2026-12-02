'use client';

import type { MedicineBatchDto, MedicineDto, PrescriptionDto, Role, SupplierDto } from '@medcore/types';
import { AlertTriangle, PackagePlus, Plus } from 'lucide-react';
import { useState } from 'react';
import { DataTable } from '@/components/shared/data-table';
import { FormField } from '@/components/shared/form-field';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input, Select } from '@/components/ui/input';
import { api, type Page } from '@/lib/api';
import { cleanText } from '@/lib/sanitize';
import { formatCurrency, formatDate, formatDateTime } from '@/lib/utils';
import { useMutate, useResource } from '@/services/hooks';

export function MedicinesView({ initial, role }: { initial?: Page<MedicineDto>; role: Role }) {
  const canManage = role === 'HOSPITAL_ADMIN' || role === 'PHARMACIST';
  const [lowStock, setLowStock] = useState(false);
  return (
    <DataTable<MedicineDto>
      resource="medicines"
      path="/medicines"
      initial={initial}
      filters={lowStock ? { lowStock: 'true' } : {}}
      searchPlaceholder="Search medicine or generic…"
      toolbar={
        <>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={lowStock} onChange={(e) => setLowStock(e.target.checked)} /> Low stock only</label>
          {canManage && <AddMedicineDialog />}
        </>
      }
      columns={[
        { header: 'Medicine', cell: (m) => <span className="font-medium">{m.name}<br /><span className="text-xs text-muted-foreground">{m.genericName ?? '—'} · {m.form}</span></span> },
        { header: 'Stock', cell: (m) => <span className={m.stock < m.reorderLevel ? 'font-medium text-destructive' : ''}>{m.stock} {m.stock < m.reorderLevel && <AlertTriangle className="inline h-3 w-3" />}</span> },
        { header: 'Reorder at', cell: (m) => m.reorderLevel },
        { header: 'Batches (FIFO order)', cell: (m) => <BatchList batches={m.batches ?? []} /> },
        ...(canManage ? [{ header: '', cell: (m: MedicineDto) => <AddBatchDialog medicine={m} /> }] : []),
      ]}
    />
  );
}

function BatchList({ batches }: { batches: MedicineBatchDto[] }) {
  const now = Date.now();
  return (
    <div className="flex flex-wrap gap-1">
      {batches.map((b) => {
        const exp = new Date(b.expiryDate).getTime();
        const variant = exp <= now ? 'destructive' : exp - now < 30 * 86_400_000 ? 'warning' : 'secondary';
        return <Badge key={b.id} variant={variant} title={`Expires ${formatDate(b.expiryDate)}${b.supplier ? ` · from ${b.supplier.name}` : ''}`}>{b.batchNumber}: {b.quantity}{exp <= now ? ' (expired)' : ''}</Badge>;
      })}
    </div>
  );
}

function AddMedicineDialog() {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({ name: '', genericName: '', form: 'TABLET', reorderLevel: '20' });
  const m = useMutate(() => api.post('/medicines', { name: cleanText(v.name), ...(v.genericName ? { genericName: cleanText(v.genericName) } : {}), form: v.form, reorderLevel: Number(v.reorderLevel) }), {
    invalidate: ['medicines'], success: 'Medicine added', onSuccess: () => setOpen(false),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button><Plus /> Medicine</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Add medicine</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <FormField id="m-name" label="Brand / name"><Input id="m-name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></FormField>
          <FormField id="m-gen" label="Generic name"><Input id="m-gen" value={v.genericName} onChange={(e) => setV({ ...v, genericName: e.target.value })} /></FormField>
          <FormField id="m-form" label="Form"><Select id="m-form" value={v.form} onChange={(e) => setV({ ...v, form: e.target.value })}>{['TABLET', 'CAPSULE', 'SYRUP', 'INJECTION', 'TOPICAL'].map((f) => <option key={f}>{f}</option>)}</Select></FormField>
          <FormField id="m-reorder" label="Reorder level"><Input id="m-reorder" type="number" min={0} value={v.reorderLevel} onChange={(e) => setV({ ...v, reorderLevel: e.target.value })} /></FormField>
        </div>
        <DialogFooter><Button disabled={v.name.trim().length < 2} loading={m.isPending} onClick={() => m.mutate(undefined)}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AddBatchDialog({ medicine }: { medicine: MedicineDto }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({ batchNumber: '', mfgDate: '', expiryDate: '', quantity: '100', unitCost: '', mrp: '', supplierId: '' });
  // Same key and path as SuppliersCard: one shared, deduplicated query (a null path here made refetches hit `/apinull`).
  const suppliers = useResource<SupplierDto[]>(['suppliers'], '/suppliers');
  const valid = v.batchNumber && v.mfgDate && v.expiryDate && v.expiryDate > v.mfgDate && Number(v.quantity) > 0 && v.mrp;
  const m = useMutate(() => api.post(`/medicines/${medicine.id}/batches`, { ...v, supplierId: v.supplierId || undefined, batchNumber: cleanText(v.batchNumber), quantity: Number(v.quantity), unitCost: Number(v.unitCost || 0), mrp: Number(v.mrp) }), {
    invalidate: ['medicines'], success: 'Batch received into stock', onSuccess: () => setOpen(false),
  });
  const f = (k: keyof typeof v) => ({ value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value }) });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="outline"><PackagePlus /> Batch</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Receive batch — {medicine.name}</DialogTitle></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField id="bt-no" label="Batch number"><Input id="bt-no" {...f('batchNumber')} /></FormField>
          <FormField id="bt-qty" label="Quantity"><Input id="bt-qty" type="number" min={1} {...f('quantity')} /></FormField>
          <FormField id="bt-mfg" label="Manufactured"><Input id="bt-mfg" type="date" {...f('mfgDate')} /></FormField>
          <FormField id="bt-exp" label="Expires"><Input id="bt-exp" type="date" {...f('expiryDate')} /></FormField>
          <FormField id="bt-cost" label="Unit cost (₹)"><Input id="bt-cost" type="number" step="0.01" {...f('unitCost')} /></FormField>
          <FormField id="bt-mrp" label="MRP (₹)"><Input id="bt-mrp" type="number" step="0.01" {...f('mrp')} /></FormField>
          <div className="sm:col-span-2">
            <FormField id="bt-sup" label="Supplier">
              <Select id="bt-sup" value={v.supplierId} onChange={(e) => setV({ ...v, supplierId: e.target.value })}>
                <option value="">Not recorded</option>
                {(suppliers.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </FormField>
          </div>
        </div>
        <DialogFooter><Button disabled={!valid} loading={m.isPending} onClick={() => m.mutate(undefined)}>Add to stock</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function DispenseQueue({ initial, role }: { initial?: Page<PrescriptionDto>; role: Role }) {
  const [status, setStatus] = useState<'pending' | 'dispensed' | ''>(role === 'PHARMACIST' ? 'pending' : '');
  const dispense = useMutate((id: string) => api.post<{ amount: string }>(`/pharmacy/dispense/${id}`), { invalidate: ['prescriptions', 'medicines'], success: 'Dispensed from oldest non-expired batches' });
  return (
    <DataTable<PrescriptionDto>
      resource="prescriptions"
      path="/prescriptions"
      initial={role === 'PHARMACIST' ? undefined : initial}
      filters={status ? { status } : {}}
      searchPlaceholder="Search patient…"
      toolbar={
        <Select aria-label="Status" className="w-auto" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
          <option value="">All</option><option value="pending">Pending</option><option value="dispensed">Dispensed</option>
        </Select>
      }
      columns={[
        { header: 'Issued', cell: (r) => formatDateTime(r.createdAt) },
        { header: 'Patient', cell: (r) => <span>{r.medicalRecord?.patient.user.fullName}<br /><span className="text-xs text-muted-foreground">{r.medicalRecord?.doctor.user.fullName}</span></span> },
        { header: 'Items', cell: (r) => <ul className="text-xs">{r.items.map((i) => <li key={i.id}>{i.medicine.name} · {i.dosage} · {i.frequency} × {i.durationDays}d</li>)}</ul> },
        { header: 'Status', cell: (r) => (r.isDispensed ? <Badge variant="success">Dispensed {r.dispensedAmount ? formatCurrency(r.dispensedAmount) : ''}</Badge> : <Badge variant="warning">Pending</Badge>) },
        {
          header: 'Actions',
          cell: (r) => (
            <div className="flex gap-1">
              <Button size="sm" variant="link" asChild><a href={`/api/prescriptions/${r.id}/pdf`} target="_blank" rel="noreferrer">PDF</a></Button>
              {role === 'PHARMACIST' && !r.isDispensed && <Button size="sm" loading={dispense.isPending && dispense.variables === r.id} onClick={() => dispense.mutate(r.id)}>Dispense</Button>}
            </div>
          ),
        },
      ]}
    />
  );
}

export function ExpiringStock({ batches }: { batches: MedicineBatchDto[] }) {
  return (
    <Card className="flex flex-col">
      <CardHeader className="flex-row items-center space-y-0">
        <CardTitle className="flex items-baseline gap-2">
          Expiring within 30 days
          <span className="font-mono text-[13px] font-normal tabular-nums text-muted-foreground">{batches.length}</span>
        </CardTitle>
      </CardHeader>
      {!batches.length && <p className="border-t px-5 py-10 text-center text-sm text-muted-foreground">No batches expiring soon</p>}
      {!!batches.length && (
        <ul className="divide-y border-t text-sm">
          {batches.map((b) => (
            <li key={b.id} className="flex items-center justify-between gap-4 px-5 py-3">
              <span className="min-w-0">
                <span className="block truncate font-medium">{b.medicine?.name}</span>
                <span className="block text-xs text-muted-foreground tabular-nums">Batch {b.batchNumber} · {b.quantity} units</span>
              </span>
              <Badge variant={new Date(b.expiryDate) <= new Date() ? 'destructive' : 'warning'}>{formatDate(b.expiryDate)}</Badge>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function SuppliersCard({ initial }: { initial: SupplierDto[] }) {
  const { data: suppliers = [] } = useResource<SupplierDto[]>(['suppliers'], '/suppliers', initial);
  return (
    <Card className="flex flex-col">
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="flex items-baseline gap-2">
          Suppliers
          <span className="font-mono text-[13px] font-normal tabular-nums text-muted-foreground">{suppliers.length}</span>
        </CardTitle>
        <AddSupplierDialog />
      </CardHeader>
      {!suppliers.length && <p className="border-t px-5 py-10 text-center text-sm text-muted-foreground">No suppliers yet</p>}
      {!!suppliers.length && (
        <ul className="divide-y border-t text-sm">
          {suppliers.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-4 px-5 py-3">
              <span className="min-w-0">
                <span className="block truncate font-medium">{s.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {[s.phone, s.address && `${s.address.city}, ${s.address.state}`].filter(Boolean).join(' · ') || 'No contact details'}
                </span>
              </span>
              <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">{s._count?.batches ?? 0} batches</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

const EMPTY_SUPPLIER = { name: '', phone: '', email: '', line1: '', city: '', state: '', postalCode: '' };

function AddSupplierDialog() {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(EMPTY_SUPPLIER);
  // The address is optional, but when any part is filled the API needs all four parts.
  const hasAddress = !!(v.line1 || v.city || v.state || v.postalCode);
  const addressOk = !hasAddress || !!(v.line1.trim() && v.city.trim() && v.state.trim() && v.postalCode.trim());
  const m = useMutate(
    () =>
      api.post('/suppliers', {
        name: cleanText(v.name),
        ...(v.phone.trim() ? { phone: v.phone.trim() } : {}),
        ...(v.email.trim() ? { email: v.email.trim() } : {}),
        ...(hasAddress ? { address: { line1: cleanText(v.line1), city: cleanText(v.city), state: cleanText(v.state), postalCode: v.postalCode.trim() } } : {}),
      }),
    { invalidate: ['suppliers'], success: 'Supplier added', onSuccess: () => { setOpen(false); setV(EMPTY_SUPPLIER); } },
  );
  const f = (k: keyof typeof v) => ({ value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value }) });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="outline"><Plus /> Supplier</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Add supplier</DialogTitle></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2"><FormField id="sp-name" label="Name"><Input id="sp-name" {...f('name')} /></FormField></div>
          <FormField id="sp-phone" label="Phone" hint="With country code, e.g. +919812345678"><Input id="sp-phone" type="tel" {...f('phone')} /></FormField>
          <FormField id="sp-email" label="Email"><Input id="sp-email" type="email" {...f('email')} /></FormField>
          <div className="sm:col-span-2"><FormField id="sp-line1" label="Address"><Input id="sp-line1" {...f('line1')} /></FormField></div>
          <FormField id="sp-city" label="City"><Input id="sp-city" {...f('city')} /></FormField>
          <FormField id="sp-state" label="State"><Input id="sp-state" {...f('state')} /></FormField>
          <FormField id="sp-pin" label="PIN code" error={addressOk ? undefined : 'Fill address, city, state and PIN code, or leave all four empty'}>
            <Input id="sp-pin" inputMode="numeric" {...f('postalCode')} aria-describedby={addressOk ? undefined : 'sp-pin-error'} />
          </FormField>
        </div>
        <DialogFooter><Button disabled={v.name.trim().length < 2 || !addressOk} loading={m.isPending} onClick={() => m.mutate(undefined)}>Save supplier</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
