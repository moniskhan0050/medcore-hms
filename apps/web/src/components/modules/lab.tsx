'use client';

import { can, type LabOrderDto, type LabOrderStatus, type Role } from '@medcore/types';
import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { DataTable } from '@/components/shared/data-table';
import { StatusBadge } from '@/components/shared/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input, Select } from '@/components/ui/input';
import { api, type Page } from '@/lib/api';
import { cleanText } from '@/lib/sanitize';
import { formatDateTime } from '@/lib/utils';
import { useMutate } from '@/services/hooks';

export function LabQueue({ initial, role, userId }: { initial?: Page<LabOrderDto>; role: Role; userId: string }) {
  const [status, setStatus] = useState('');
  const advance = useMutate(({ id, to }: { id: string; to: LabOrderStatus }) => api.patch(`/lab-orders/${id}/status`, { status: to }), { invalidate: ['lab-orders'], success: 'Lab order updated' });
  const approve = useMutate((id: string) => api.patch(`/lab-orders/${id}/approve`), { invalidate: ['lab-orders'], success: 'Report approved and released to patient' });
  const isLab = role === 'LAB_TECHNICIAN';
  return (
    <DataTable<LabOrderDto>
      resource="lab-orders"
      path="/lab-orders"
      initial={initial}
      searchable={false}
      filters={status ? { status } : {}}
      toolbar={
        <Select aria-label="Filter status" className="w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All</option>{['ORDERED', 'SAMPLE_COLLECTED', 'PROCESSING', 'APPROVED'].map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
        </Select>
      }
      columns={[
        { header: 'Ordered', cell: (o) => formatDateTime(o.createdAt) },
        { header: 'Patient', cell: (o) => <span>{o.medicalRecord?.patient.user.fullName}<br /><span className="text-xs text-muted-foreground">{o.medicalRecord?.patient.gender ?? '—'} · {o.medicalRecord?.doctor.user.fullName}</span></span> },
        {
          header: 'Tests',
          cell: (o) => (
            <ul className="text-xs">
              {o.items.map((i) => <li key={i.id} className={i.isAbnormal ? 'font-medium text-destructive' : ''}>{i.labTest.name}{i.resultValue ? `: ${i.resultValue} ${i.labTest.unit}` : ''}{i.isAbnormal ? ' · Abnormal' : ''}</li>)}
            </ul>
          ),
        },
        { header: 'Status', cell: (o) => <StatusBadge status={o.status} /> },
        {
          header: 'Actions',
          cell: (o) => (
            <div className="flex flex-wrap gap-1">
              {can(role, 'labOrders.collect') && o.status === 'ORDERED' && <Button size="sm" loading={advance.isPending && advance.variables?.id === o.id} onClick={() => advance.mutate({ id: o.id, to: 'SAMPLE_COLLECTED' })}>Collect sample</Button>}
              {isLab && ['SAMPLE_COLLECTED', 'PROCESSING'].includes(o.status) && <ResultsDialog order={o} />}
              {(isLab || role === 'HOSPITAL_ADMIN') && o.status === 'PROCESSING' && o.items.every((i) => i.resultValue) && (
                <Button size="sm" variant="outline" disabled={o.resultedByUserId === userId && role !== 'HOSPITAL_ADMIN'} title={o.resultedByUserId === userId ? 'A different senior technician must approve' : undefined}
                  onClick={() => approve.mutate(o.id)} loading={approve.isPending && approve.variables === o.id}>
                  <CheckCircle2 /> Approve
                </Button>
              )}
              {o.status === 'APPROVED' && o.reportPdfUrl && <Button size="sm" variant="link" asChild><a href={`/api/lab-orders/${o.id}/report`} target="_blank" rel="noreferrer">Report PDF</a></Button>}
            </div>
          ),
        },
      ]}
    />
  );
}

function ResultsDialog({ order }: { order: LabOrderDto }) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, string>>(Object.fromEntries(order.items.map((i) => [i.id, i.resultValue ?? ''])));
  const save = useMutate(
    () => api.patch(`/lab-orders/${order.id}/result`, { results: Object.entries(values).filter(([, v]) => v.trim()).map(([labTestItemId, v]) => ({ labTestItemId, resultValue: cleanText(v) })) }),
    { invalidate: ['lab-orders'], success: 'Results saved; abnormal values flagged automatically', onSuccess: () => setOpen(false) },
  );
  const female = order.medicalRecord?.patient.gender === 'FEMALE';
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm">Enter results</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Results — {order.medicalRecord?.patient.user.fullName}</DialogTitle>
          <DialogDescription>Reference ranges shown for {female ? 'female' : 'male'} patients. A different technician must approve.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {order.items.map((i) => (
            <div key={i.id} className="grid grid-cols-5 items-center gap-2">
              <label htmlFor={`res-${i.id}`} className="col-span-2 text-sm font-medium">{i.labTest.name}</label>
              <Input id={`res-${i.id}`} className="col-span-2" value={values[i.id]} onChange={(e) => setValues({ ...values, [i.id]: e.target.value })} />
              <Badge variant="outline" className="justify-center">{female ? i.labTest.referenceRangeFemale : i.labTest.referenceRangeMale} {i.labTest.unit}</Badge>
            </div>
          ))}
        </div>
        <DialogFooter><Button loading={save.isPending} onClick={() => save.mutate(undefined)}>Save results</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
