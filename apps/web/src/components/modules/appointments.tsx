'use client';

import type { AppointmentDto, AppointmentStatus, DepartmentDto, DoctorDto, Role, SlotDto } from '@medcore/types';
import { can } from '@medcore/types';
import { CalendarPlus, Siren } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { DataTable } from '@/components/shared/data-table';
import { FormField } from '@/components/shared/form-field';
import { StatusBadge } from '@/components/shared/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input, Select, Textarea } from '@/components/ui/input';
import { api, qs, type Page } from '@/lib/api';
import { cleanText } from '@/lib/sanitize';
import { cn, formatDateTime, formatTime, todayInHospital } from '@/lib/utils';
import { useMutate, useResource } from '@/services/hooks';
import { PatientPicker } from './patients';

const ACTIONS: Partial<Record<Role, { from: AppointmentStatus[]; to: AppointmentStatus; label: string; variant?: 'outline' | 'destructive' }[]>> = {
  DOCTOR: [
    { from: ['CONFIRMED'], to: 'IN_PROGRESS', label: 'Start visit' },
    { from: ['IN_PROGRESS'], to: 'COMPLETED', label: 'Complete' },
    { from: ['CONFIRMED'], to: 'NO_SHOW', label: 'No-show', variant: 'outline' },
  ],
  RECEPTIONIST: [
    { from: ['PENDING'], to: 'CONFIRMED', label: 'Confirm' },
    { from: ['PENDING', 'CONFIRMED'], to: 'CANCELLED', label: 'Cancel', variant: 'destructive' },
    { from: ['CONFIRMED'], to: 'NO_SHOW', label: 'No-show', variant: 'outline' },
  ],
  PATIENT: [{ from: ['PENDING', 'CONFIRMED'], to: 'CANCELLED', label: 'Cancel', variant: 'destructive' }],
};

export function AppointmentsView({ initial, role, defaultDate, portal }: { initial?: Page<AppointmentDto>; role: Role; defaultDate?: string; portal?: boolean }) {
  const [date, setDate] = useState(defaultDate ?? '');
  const [status, setStatus] = useState('');
  const setStatusMutation = useMutate(({ id, to }: { id: string; to: AppointmentStatus }) => api.patch(`/appointments/${id}/status`, { status: to }), {
    invalidate: ['appointments', 'slots'],
    success: 'Appointment updated',
  });
  const filters = { ...(date ? { date } : {}), ...(status ? { status } : {}) };
  return (
    <DataTable<AppointmentDto>
      resource="appointments"
      path="/appointments"
      initial={initial}
      filters={filters}
      searchable={!portal}
      searchPlaceholder="Search patient…"
      toolbar={
        <>
          <Input type="date" aria-label="Filter by date" className="w-auto" value={date} onChange={(e) => setDate(e.target.value)} />
          <Select aria-label="Filter by status" className="w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {['PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW'].map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
          </Select>
          {can(role, 'appointments.create') && <BookAppointmentDialog role={role} />}
        </>
      }
      columns={[
        { header: 'When', cell: (a) => <span className="whitespace-nowrap">{formatDateTime(a.scheduledAt)}</span> },
        ...(portal ? [] : [{ header: 'Patient', cell: (a: AppointmentDto) => a.patient.user.fullName }]),
        { header: 'Doctor', cell: (a) => <span>{a.doctor.user.fullName}<br /><span className="text-xs text-muted-foreground">{a.department.name}</span></span> },
        { header: 'Status', cell: (a) => <span className="flex items-center gap-1"><StatusBadge status={a.status} />{a.isEmergency && <Badge variant="destructive"><Siren className="mr-1 h-3 w-3" />ER</Badge>}</span> },
        {
          header: 'Actions',
          cell: (a) => (
            <div className="flex flex-wrap gap-1">
              {(ACTIONS[role] ?? []).filter((x) => x.from.includes(a.status)).map((x) => (
                <Button key={x.to} size="sm" variant={x.variant ?? 'default'} loading={setStatusMutation.isPending && setStatusMutation.variables?.id === a.id}
                  onClick={() => setStatusMutation.mutate({ id: a.id, to: x.to })}>
                  {x.label}
                </Button>
              ))}
              {role === 'DOCTOR' && ['IN_PROGRESS', 'COMPLETED'].includes(a.status) && (
                <Button size="sm" variant="outline" asChild><Link href={`/dashboard/encounter/${a.id}`}>{a.medicalRecord ? 'Open record' : 'Write record'}</Link></Button>
              )}
            </div>
          ),
        },
      ]}
    />
  );
}

export function BookAppointmentDialog({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);
  const [departmentId, setDepartmentId] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [date, setDate] = useState(todayInHospital(1));
  const [slot, setSlot] = useState('');
  const [patientId, setPatientId] = useState('');
  const [isEmergency, setEmergency] = useState(false);
  const [notes, setNotes] = useState('');
  const me = useResource<{ hospitalId: string }>(['me'], '/auth/me');
  const departments = useResource<DepartmentDto[]>(['departments', me.data?.hospitalId], me.data ? `/hospitals/${me.data.hospitalId}/departments` : null);
  const doctors = useResource<DoctorDto[]>(['doctors', 'by-dept', departmentId], `/doctors${qs({ limit: 100, departmentId })}`);
  const slots = useResource<SlotDto[]>(['slots', doctorId, date], doctorId && date ? `/doctors/${doctorId}/slots?date=${date}` : null);
  const isReception = role === 'RECEPTIONIST';

  const book = useMutate(
    () =>
      api.post('/appointments', {
        doctorId,
        ...(departmentId ? { departmentId } : {}),
        scheduledAt: isEmergency ? new Date().toISOString() : slot,
        ...(isReception ? { patientId, isEmergency } : {}),
        ...(notes ? { notes: cleanText(notes) } : {}),
      }),
    { invalidate: ['appointments', 'slots'], success: isEmergency ? 'Emergency registered — doctor alerted' : 'Appointment booked', onSuccess: () => { setOpen(false); setSlot(''); setNotes(''); } },
  );
  const ready = doctorId && (isEmergency || slot) && (!isReception || patientId);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button><CalendarPlus /> Book appointment</Button></DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Book an appointment</DialogTitle>
          <DialogDescription>Slots refresh every minute; a slot taken by someone else is rejected safely.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          {isReception && (
            <div className="sm:col-span-2"><FormField id="b-patient" label="Patient"><PatientPicker value={patientId} onChange={(id) => setPatientId(id)} /></FormField></div>
          )}
          <FormField id="b-dept" label="Department">
            <Select id="b-dept" value={departmentId} onChange={(e) => { setDepartmentId(e.target.value); setDoctorId(''); setSlot(''); }}>
              <option value="">All departments</option>
              {departments.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Select>
          </FormField>
          <FormField id="b-doctor" label="Doctor">
            <Select id="b-doctor" value={doctorId} onChange={(e) => { setDoctorId(e.target.value); setSlot(''); }}>
              <option value="">Select a doctor…</option>
              {doctors.data?.map((d) => <option key={d.id} value={d.id}>{d.user.fullName} — {d.specialisation} (₹{d.consultationFee})</option>)}
            </Select>
          </FormField>
          {isReception && (
            <label className="flex items-center gap-2 text-sm font-medium text-destructive sm:col-span-2">
              <input type="checkbox" checked={isEmergency} onChange={(e) => setEmergency(e.target.checked)} /> Emergency — see now, override slots and alert the doctor
            </label>
          )}
          {!isEmergency && (
            <>
              <FormField id="b-date" label="Date"><Input id="b-date" type="date" min={todayInHospital()} value={date} onChange={(e) => { setDate(e.target.value); setSlot(''); }} /></FormField>
              <div className="sm:col-span-2">
                <p className="mb-2 text-sm font-medium">Available slots</p>
                {!doctorId && <p className="text-sm text-muted-foreground">Choose a doctor to see slots.</p>}
                {doctorId && slots.data && !slots.data.some((s) => s.available) && <p className="text-sm text-muted-foreground">No free slots on this day.</p>}
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6" role="radiogroup" aria-label="Time slots">
                  {slots.data?.filter((s) => s.available).map((s) => (
                    <button type="button" key={s.start} role="radio" aria-checked={slot === s.start} onClick={() => setSlot(s.start)}
                      className={cn('rounded-md border px-2 py-1.5 text-sm transition-colors', slot === s.start ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-accent')}>
                      {formatTime(s.start)}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
          <div className="sm:col-span-2"><FormField id="b-notes" label="Notes (optional)"><Textarea id="b-notes" maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} /></FormField></div>
        </div>
        <DialogFooter><Button disabled={!ready} loading={book.isPending} onClick={() => book.mutate(undefined)} variant={isEmergency ? 'destructive' : 'default'}>{isEmergency ? 'Register emergency' : 'Confirm booking'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
