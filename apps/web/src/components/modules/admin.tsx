'use client';

import type { DepartmentDto, DoctorAvailabilityDto, DoctorDto, HospitalDto, Role, UserDto } from '@medcore/types';
import { BadgeCheck, CalendarClock, Plus, UserMinus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { DataTable } from '@/components/shared/data-table';
import { FormField } from '@/components/shared/form-field';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input, Select } from '@/components/ui/input';
import { api, ApiError, type Page } from '@/lib/api';
import { cleanText } from '@/lib/sanitize';
import { formatCurrency, formatDate, titleCase } from '@/lib/utils';
import { useMutate, useResource } from '@/services/hooks';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
type Hospital = HospitalDto & { _count?: { doctors: number; patients: number; users: number } };

export function HospitalsAdmin({ initial }: { initial?: Page<Hospital> }) {
  const verify = useMutate(({ id, isVerified }: { id: string; isVerified: boolean }) => api.patch(`/hospitals/${id}/verify`, { isVerified }), { invalidate: ['hospitals'], success: 'Hospital updated' });
  return (
    <DataTable<Hospital>
      resource="hospitals"
      path="/hospitals"
      initial={initial}
      toolbar={<CreateHospitalDialog />}
      columns={[
        { header: 'Hospital', cell: (h) => <span className="font-medium">{h.name}<br /><span className="text-xs text-muted-foreground">{h.slug} · {h.address?.city ?? '—'}</span></span> },
        { header: 'Contact', cell: (h) => <span className="text-sm">{h.email ?? '—'}<br />{h.phone ?? ''}</span> },
        { header: 'Size', cell: (h) => `${h._count?.doctors ?? 0} doctors · ${h._count?.patients ?? 0} patients` },
        { header: 'Onboarded', cell: (h) => formatDate(h.createdAt) },
        { header: 'Status', cell: (h) => (h.isVerified ? <Badge variant="success">Verified</Badge> : <Badge variant="warning">Pending</Badge>) },
        { header: '', cell: (h) => <Button size="sm" variant={h.isVerified ? 'outline' : 'default'} onClick={() => verify.mutate({ id: h.id, isVerified: !h.isVerified })}>{h.isVerified ? 'Suspend' : <><BadgeCheck /> Verify</>}</Button> },
      ]}
    />
  );
}

function CreateHospitalDialog() {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({ name: '', slug: '', email: '', phone: '', line1: '', city: '', state: '', postalCode: '', adminName: '', adminEmail: '' });
  const f = (k: keyof typeof v) => ({ value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value }) });
  const m = useMutate(
    () =>
      api.post('/hospitals', {
        name: cleanText(v.name),
        slug: v.slug.toLowerCase(),
        ...(v.email ? { email: v.email } : {}),
        ...(v.phone ? { phone: v.phone } : {}),
        ...(v.line1 ? { address: { line1: cleanText(v.line1), city: cleanText(v.city), state: cleanText(v.state), postalCode: v.postalCode } } : {}),
        admin: { fullName: cleanText(v.adminName), email: v.adminEmail.toLowerCase() },
      }),
    { invalidate: ['hospitals'], success: 'Hospital onboarded — admin invite emailed', onSuccess: () => setOpen(false) },
  );
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button><Plus /> Onboard hospital</Button></DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader><DialogTitle>Onboard hospital</DialogTitle><DialogDescription>Creates the tenant and emails its first Hospital Admin a set-password link.</DialogDescription></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField id="h-name" label="Name"><Input id="h-name" {...f('name')} /></FormField>
          <FormField id="h-slug" label="Slug" hint="lowercase-with-dashes"><Input id="h-slug" {...f('slug')} /></FormField>
          <FormField id="h-email" label="Email"><Input id="h-email" type="email" {...f('email')} /></FormField>
          <FormField id="h-phone" label="Phone"><Input id="h-phone" {...f('phone')} /></FormField>
          <FormField id="h-line1" label="Address"><Input id="h-line1" {...f('line1')} /></FormField>
          <FormField id="h-city" label="City"><Input id="h-city" {...f('city')} /></FormField>
          <FormField id="h-state" label="State"><Input id="h-state" {...f('state')} /></FormField>
          <FormField id="h-pin" label="Postal code"><Input id="h-pin" {...f('postalCode')} /></FormField>
          <FormField id="h-admin" label="Admin full name"><Input id="h-admin" {...f('adminName')} /></FormField>
          <FormField id="h-admin-email" label="Admin email"><Input id="h-admin-email" type="email" {...f('adminEmail')} /></FormField>
        </div>
        <DialogFooter><Button disabled={!v.name || !/^[a-z0-9-]{2,60}$/.test(v.slug) || !v.adminName || !v.adminEmail} loading={m.isPending} onClick={() => m.mutate(undefined)}>Create</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function StaffAdmin({ initial, hospitalId, departments }: { initial?: Page<UserDto>; hospitalId: string; departments: DepartmentDto[] }) {
  const deactivate = useMutate((id: string) => api.del(`/users/${id}`), { invalidate: ['users'], success: 'Account deactivated and signed out' });
  return (
    <div className="grid gap-6 xl:grid-cols-3 [&>*]:min-w-0">
      <div className="xl:col-span-2">
        <DataTable<UserDto>
          resource="users"
          path="/users"
          initial={initial}
          toolbar={<CreateStaffDialog />}
          columns={[
            { header: 'Name', cell: (u) => <span className="font-medium">{u.fullName}<br /><span className="text-xs text-muted-foreground">{u.email}</span></span> },
            { header: 'Role', cell: (u) => <Badge variant="secondary">{titleCase(u.role)}</Badge> },
            { header: 'Phone', cell: (u) => u.phone ?? '—' },
            { header: 'Since', cell: (u) => formatDate(u.createdAt) },
            { header: '', cell: (u) => u.role !== 'HOSPITAL_ADMIN' && <Button size="sm" variant="ghost" aria-label={`Deactivate ${u.fullName}`} onClick={() => confirm(`Deactivate ${u.fullName}?`) && deactivate.mutate(u.id)}><UserMinus /></Button> },
          ]}
        />
      </div>
      <DepartmentsCard hospitalId={hospitalId} initial={departments} />
    </div>
  );
}

function CreateStaffDialog() {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({ fullName: '', email: '', phone: '', role: 'NURSE' });
  const m = useMutate(() => api.post('/users', { fullName: cleanText(v.fullName), email: v.email.toLowerCase(), role: v.role, ...(v.phone ? { phone: v.phone } : {}) }), {
    invalidate: ['users'], success: 'Staff account created — invite emailed', onSuccess: () => setOpen(false),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button><Plus /> Add staff</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Add staff member</DialogTitle><DialogDescription>Doctors are added from the Doctors page.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <FormField id="s-name" label="Full name"><Input id="s-name" value={v.fullName} onChange={(e) => setV({ ...v, fullName: e.target.value })} /></FormField>
          <FormField id="s-email" label="Email"><Input id="s-email" type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} /></FormField>
          <FormField id="s-phone" label="Phone"><Input id="s-phone" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} /></FormField>
          <FormField id="s-role" label="Role">
            <Select id="s-role" value={v.role} onChange={(e) => setV({ ...v, role: e.target.value })}>{['NURSE', 'RECEPTIONIST', 'LAB_TECHNICIAN', 'PHARMACIST', 'ACCOUNTANT'].map((r) => <option key={r} value={r}>{titleCase(r)}</option>)}</Select>
          </FormField>
        </div>
        <DialogFooter><Button disabled={!v.fullName || !v.email} loading={m.isPending} onClick={() => m.mutate(undefined)}>Create account</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DepartmentsCard({ hospitalId, initial }: { hospitalId: string; initial: DepartmentDto[] }) {
  const { data } = useResource<DepartmentDto[]>(['departments', hospitalId], `/hospitals/${hospitalId}/departments`, initial);
  const [name, setName] = useState('');
  const m = useMutate(() => api.post(`/hospitals/${hospitalId}/departments`, { name: cleanText(name) }), { invalidate: ['departments'], success: 'Department added', onSuccess: () => setName('') });
  return (
    <Card>
      <CardHeader><CardTitle>Departments</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="flex gap-2"><Input aria-label="New department" placeholder="New department" value={name} onChange={(e) => setName(e.target.value)} /><Button disabled={name.trim().length < 2} onClick={() => m.mutate(undefined)} loading={m.isPending}>Add</Button></div>
        <ul className="divide-y text-sm">{data?.map((d) => <li key={d.id} className="py-2">{d.name}</li>)}</ul>
      </CardContent>
    </Card>
  );
}

export function DoctorsView({ initial, role, hospitalId, myDoctorId }: { initial?: Page<DoctorDto>; role: Role; hospitalId: string | null; myDoctorId: string | null }) {
  return (
    <div className="space-y-4">
      {role === 'DOCTOR' && <SignatureUpload />}
      <DataTable<DoctorDto>
        resource="doctors"
        path="/doctors"
        initial={initial}
        searchPlaceholder="Search doctor…"
        toolbar={role === 'HOSPITAL_ADMIN' && hospitalId && <CreateDoctorDialog hospitalId={hospitalId} />}
        columns={[
          { header: 'Doctor', cell: (d) => <span className="font-medium">{d.user.fullName}<br /><span className="text-xs text-muted-foreground">{d.specialisation} · {[d.department, ...(d.additionalDepartments ?? [])].map((x) => x.name).join(', ')}</span></span> },
          { header: 'Fee', cell: (d) => formatCurrency(d.consultationFee) },
          { header: 'Weekly schedule', cell: (d) => <span className="text-xs">{(d.availabilities ?? []).map((a) => `${DAYS[a.dayOfWeek]} ${a.startTime}-${a.endTime}`).join(', ') || 'Not set'}</span> },
          { header: '', cell: (d) => (role === 'HOSPITAL_ADMIN' || d.id === myDoctorId) && <AvailabilityDialog doctor={d} /> },
        ]}
      />
    </div>
  );
}

function CreateDoctorDialog({ hospitalId }: { hospitalId: string }) {
  const [open, setOpen] = useState(false);
  const depts = useResource<DepartmentDto[]>(['departments', hospitalId], `/hospitals/${hospitalId}/departments`);
  const [v, setV] = useState({ fullName: '', email: '', phone: '', departmentId: '', specialisation: '', licenseNumber: '', consultationFee: '500' });
  const [extra, setExtra] = useState<string[]>([]);
  const f = (k: keyof typeof v) => ({ value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value }) });
  const others = depts.data?.filter((d) => d.id !== v.departmentId) ?? [];
  const m = useMutate(
    () => api.post('/doctors', { ...v, additionalDepartmentIds: extra.filter((id) => id !== v.departmentId), fullName: cleanText(v.fullName), specialisation: cleanText(v.specialisation), email: v.email.toLowerCase(), consultationFee: Number(v.consultationFee), phone: v.phone || undefined, licenseNumber: v.licenseNumber || undefined }),
    { invalidate: ['doctors'], success: 'Doctor added — invite emailed', onSuccess: () => setOpen(false) },
  );
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button><Plus /> Add doctor</Button></DialogTrigger>
      <DialogContent className="max-w-xl">
        <DialogHeader><DialogTitle>Add doctor</DialogTitle></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField id="d-name" label="Full name"><Input id="d-name" {...f('fullName')} /></FormField>
          <FormField id="d-email" label="Email"><Input id="d-email" type="email" {...f('email')} /></FormField>
          <FormField id="d-phone" label="Phone"><Input id="d-phone" {...f('phone')} /></FormField>
          <FormField id="d-dept" label="Primary department"><Select id="d-dept" {...f('departmentId')}><option value="">Select…</option>{depts.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></FormField>
          <FormField id="d-spec" label="Specialisation"><Input id="d-spec" {...f('specialisation')} /></FormField>
          <FormField id="d-lic" label="Registration no."><Input id="d-lic" {...f('licenseNumber')} /></FormField>
          <FormField id="d-fee" label="Consultation fee (₹)"><Input id="d-fee" type="number" min={0} {...f('consultationFee')} /></FormField>
          {v.departmentId && others.length > 0 && (
            <fieldset className="sm:col-span-2">
              <legend className="mb-1.5 text-sm font-medium">Also works in <span className="font-normal text-muted-foreground">(optional)</span></legend>
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {others.map((d) => (
                  <label key={d.id} className="inline-flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-input accent-primary"
                      checked={extra.includes(d.id)}
                      onChange={(e) => setExtra(e.target.checked ? [...extra, d.id] : extra.filter((x) => x !== d.id))}
                    />
                    {d.name}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
        </div>
        <DialogFooter><Button disabled={!v.fullName || !v.email || !v.departmentId || !v.specialisation} loading={m.isPending} onClick={() => m.mutate(undefined)}>Add doctor</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AvailabilityDialog({ doctor }: { doctor: DoctorDto }) {
  const [open, setOpen] = useState(false);
  const [slots, setSlots] = useState<DoctorAvailabilityDto[]>(doctor.availabilities ?? []);
  const m = useMutate(() => api.put(`/doctors/${doctor.id}/availability`, { slots }), { invalidate: ['doctors', 'slots'], success: 'Schedule saved', onSuccess: () => setOpen(false) });
  const set = (i: number, patch: Partial<DoctorAvailabilityDto>) => setSlots((s) => s.map((x, idx) => (idx === i ? { ...x, ...patch } : x)));
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="outline"><CalendarClock /> Schedule</Button></DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader><DialogTitle>Weekly availability — {doctor.user.fullName}</DialogTitle><DialogDescription>Slots are generated from these windows in the hospital timezone.</DialogDescription></DialogHeader>
        <div className="space-y-2">
          {slots.map((s, i) => (
            <div key={i} className="grid grid-cols-12 items-center gap-2">
              <Select className="col-span-3" aria-label="Day" value={s.dayOfWeek} onChange={(e) => set(i, { dayOfWeek: Number(e.target.value) })}>{DAYS.map((d, idx) => <option key={d} value={idx}>{d}</option>)}</Select>
              <Input className="col-span-3" aria-label="Start" type="time" value={s.startTime} onChange={(e) => set(i, { startTime: e.target.value })} />
              <Input className="col-span-3" aria-label="End" type="time" value={s.endTime} onChange={(e) => set(i, { endTime: e.target.value })} />
              <Select className="col-span-2" aria-label="Slot minutes" value={s.slotDurationMin} onChange={(e) => set(i, { slotDurationMin: Number(e.target.value) })}>{[10, 15, 20, 30, 45, 60].map((n) => <option key={n} value={n}>{n}m</option>)}</Select>
              <Button className="col-span-1" size="icon" variant="ghost" aria-label="Remove window" onClick={() => setSlots((x) => x.filter((_, idx) => idx !== i))}>×</Button>
            </div>
          ))}
          <Button variant="outline" size="sm" onClick={() => setSlots((s) => [...s, { dayOfWeek: 1, startTime: '09:00', endTime: '13:00', slotDurationMin: 30 }])}><Plus /> Add window</Button>
        </div>
        <DialogFooter><Button loading={m.isPending} onClick={() => m.mutate(undefined)}>Save schedule</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SignatureUpload() {
  const [busy, setBusy] = useState(false);
  const upload = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      await api.upload('/doctors/me/signature', file, 'PUT');
      toast.success('Signature saved — it will appear on new prescription PDFs');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card>
      <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div><p className="font-medium">Prescription signature</p><p className="text-sm text-muted-foreground">PNG, JPG or SVG. SVGs are rasterised for safety.</p></div>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-accent">
          {busy ? 'Uploading…' : 'Upload signature'}
          <input type="file" className="sr-only" accept=".png,.jpg,.jpeg,.svg" onChange={(e) => upload(e.target.files?.[0])} />
        </label>
      </CardContent>
    </Card>
  );
}
