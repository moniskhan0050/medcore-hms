'use client';

import type { DepartmentDto, NursingNoteDto, Role, RoomDto } from '@medcore/types';
import { BedDouble, Plus } from 'lucide-react';
import { useState } from 'react';
import { DataTable } from '@/components/shared/data-table';
import { FormField } from '@/components/shared/form-field';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input, Select, Textarea } from '@/components/ui/input';
import { api, type Page } from '@/lib/api';
import { cleanText } from '@/lib/sanitize';
import { cn, formatCurrency, formatDateTime } from '@/lib/utils';
import { usePaged, useMutate, useResource } from '@/services/hooks';
import { PatientPicker } from './patients';

export function RoomsBoard({ initial, role, hospitalId }: { initial: Page<RoomDto>; role: Role; hospitalId: string }) {
  const [type, setType] = useState('');
  const params = { page: 1, limit: 100, ...(type ? { type } : {}) };
  const { data } = usePaged<RoomDto>('rooms', '/rooms', params, { page: initial, params: { page: 1, limit: 100 } });
  const toggle = useMutate(({ id, isOccupied }: { id: string; isOccupied: boolean }) => api.patch(`/rooms/${id}`, { isOccupied }), { invalidate: ['rooms'], success: 'Bed status updated' });
  const rooms = data?.data ?? [];
  const beds = rooms.filter((r) => r.type === 'WARD' || r.type === 'ICU');
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Select aria-label="Room type" className="w-auto" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">All types</option>{['OPD', 'WARD', 'ICU', 'OT'].map((t) => <option key={t}>{t}</option>)}
        </Select>
        <Badge variant="secondary">{beds.filter((b) => b.isOccupied).length}/{beds.length} beds occupied</Badge>
        {role === 'HOSPITAL_ADMIN' && <CreateRoomDialog hospitalId={hospitalId} />}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {rooms.map((r) => (
          <Card key={r.id} className={cn('transition-colors', r.isOccupied ? 'border-warning/60 bg-warning/10' : 'border-success/40 bg-success/5')}>
            <CardContent className="space-y-2 p-4">
              <div className="flex items-center justify-between"><p className="font-medium">{r.roomNumber}</p><BedDouble className="h-4 w-4 text-muted-foreground" /></div>
              <p className="text-xs text-muted-foreground">{r.type} · {r.department?.name} · {formatCurrency(r.dailyRate)}/day</p>
              {r.type !== 'OPD' && (
                <Button size="sm" variant={r.isOccupied ? 'outline' : 'default'} className="w-full" onClick={() => toggle.mutate({ id: r.id, isOccupied: !r.isOccupied })}>
                  {r.isOccupied ? 'Mark free' : 'Mark occupied'}
                </Button>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

function CreateRoomDialog({ hospitalId }: { hospitalId: string }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({ roomNumber: '', type: 'WARD', departmentId: '', dailyRate: '2500' });
  const depts = useResource<DepartmentDto[]>(['departments', hospitalId], `/hospitals/${hospitalId}/departments`);
  const m = useMutate(() => api.post('/rooms', { ...v, roomNumber: cleanText(v.roomNumber), dailyRate: Number(v.dailyRate) }), { invalidate: ['rooms'], success: 'Room added', onSuccess: () => setOpen(false) });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button><Plus /> Add room</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Add room / bed</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <FormField id="r-num" label="Room number"><Input id="r-num" value={v.roomNumber} onChange={(e) => setV({ ...v, roomNumber: e.target.value })} /></FormField>
          <FormField id="r-type" label="Type"><Select id="r-type" value={v.type} onChange={(e) => setV({ ...v, type: e.target.value })}>{['OPD', 'WARD', 'ICU', 'OT'].map((t) => <option key={t}>{t}</option>)}</Select></FormField>
          <FormField id="r-dept" label="Department"><Select id="r-dept" value={v.departmentId} onChange={(e) => setV({ ...v, departmentId: e.target.value })}><option value="">Select…</option>{depts.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></FormField>
          <FormField id="r-rate" label="Daily rate (₹)"><Input id="r-rate" type="number" min={0} value={v.dailyRate} onChange={(e) => setV({ ...v, dailyRate: e.target.value })} /></FormField>
        </div>
        <DialogFooter><Button disabled={!v.roomNumber || !v.departmentId} loading={m.isPending} onClick={() => m.mutate(undefined)}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function NursingView({ initial, patientId }: { initial?: Page<NursingNoteDto & { patient?: { user: { fullName: string } } }>; patientId?: string }) {
  return (
    <DataTable<NursingNoteDto & { patient?: { user: { fullName: string } } }>
      resource="nursing-notes"
      path="/nursing-notes"
      initial={initial}
      searchable={false}
      filters={patientId ? { patientId } : {}}
      toolbar={<NursingNoteDialog />}
      columns={[
        { header: 'Time', cell: (n) => formatDateTime(n.createdAt) },
        { header: 'Patient', cell: (n) => n.patient?.user.fullName ?? '—' },
        { header: 'Bed', cell: (n) => n.room?.roomNumber ?? '—' },
        { header: 'Vitals', cell: (n) => (n.vitals ? Object.entries(n.vitals).map(([k, v]) => `${k} ${v}`).join(' · ') : '—') },
        { header: 'Medication', cell: (n) => n.medicationAdministered ?? '—' },
        { header: 'Note', cell: (n) => <span className="line-clamp-2 max-w-xs">{n.wardNote}</span> },
        { header: 'By', cell: (n) => n.nurse.fullName },
      ]}
    />
  );
}

function NursingNoteDialog() {
  const [open, setOpen] = useState(false);
  const [patientId, setPatientId] = useState('');
  const [v, setV] = useState({ roomId: '', bp: '', pulse: '', temp: '', spo2: '', medicationAdministered: '', wardNote: '' });
  const rooms = useResource<RoomDto[]>(['rooms', 'beds'], '/rooms?limit=100&type=WARD');
  const m = useMutate(() => {
    const vitals = Object.fromEntries(Object.entries({ bp: v.bp || undefined, pulse: v.pulse ? Number(v.pulse) : undefined, temp: v.temp ? Number(v.temp) : undefined, spo2: v.spo2 ? Number(v.spo2) : undefined }).filter(([, x]) => x !== undefined));
    return api.post('/nursing-notes', {
      patientId,
      ...(v.roomId ? { roomId: v.roomId } : {}),
      ...(Object.keys(vitals).length ? { vitals } : {}),
      ...(v.medicationAdministered ? { medicationAdministered: cleanText(v.medicationAdministered) } : {}),
      wardNote: cleanText(v.wardNote),
    });
  }, { invalidate: ['nursing-notes'], success: 'Ward note saved', onSuccess: () => setOpen(false) });
  const field = (k: keyof typeof v) => ({ value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value }) });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button><Plus /> Ward note</Button></DialogTrigger>
      <DialogContent className="max-w-xl">
        <DialogHeader><DialogTitle>Nursing note</DialogTitle></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="sm:col-span-4"><FormField id="n-patient" label="Patient"><PatientPicker value={patientId} onChange={(id) => setPatientId(id)} /></FormField></div>
          <div className="sm:col-span-4"><FormField id="n-room" label="Bed"><Select id="n-room" {...field('roomId')}><option value="">—</option>{rooms.data?.map((r) => <option key={r.id} value={r.id}>{r.roomNumber}</option>)}</Select></FormField></div>
          <FormField id="n-bp" label="BP"><Input id="n-bp" placeholder="120/80" {...field('bp')} /></FormField>
          <FormField id="n-pulse" label="Pulse"><Input id="n-pulse" type="number" {...field('pulse')} /></FormField>
          <FormField id="n-temp" label="Temp"><Input id="n-temp" type="number" step="0.1" {...field('temp')} /></FormField>
          <FormField id="n-spo2" label="SpO₂"><Input id="n-spo2" type="number" {...field('spo2')} /></FormField>
          <div className="sm:col-span-4"><FormField id="n-med" label="Medication administered"><Input id="n-med" {...field('medicationAdministered')} /></FormField></div>
          <div className="sm:col-span-4"><FormField id="n-note" label="Ward note"><Textarea id="n-note" {...field('wardNote')} /></FormField></div>
        </div>
        <DialogFooter><Button disabled={!patientId || v.wardNote.trim().length < 2} loading={m.isPending} onClick={() => m.mutate(undefined)}>Save note</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
