'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { PatientChartDto, PatientDto, Role } from '@medcore/types';
import { can } from '@medcore/types';
import { AlertTriangle, FileText, Plus, Syringe } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { DataTable } from '@/components/shared/data-table';
import { FormField } from '@/components/shared/form-field';
import { StatusBadge } from '@/components/shared/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input, Select } from '@/components/ui/input';
import { useDebounce } from '@/hooks/useDebounce';
import { api, qs, type Page } from '@/lib/api';
import { cleanText } from '@/lib/sanitize';
import { formatDate, formatDateTime } from '@/lib/utils';
import { useMutate, useResource } from '@/services/hooks';

export function PatientsView({ initial, role }: { initial?: Page<PatientDto>; role: Role }) {
  return (
    <DataTable<PatientDto>
      resource="patients"
      path="/patients"
      initial={initial}
      searchPlaceholder="Search name, email or phone…"
      toolbar={can(role, 'patients.register') && <RegisterPatientDialog />}
      columns={[
        { header: 'Patient', cell: (p) => <Link className="font-medium text-primary hover:underline" href={`/dashboard/patients/${p.id}`}>{p.user.fullName}</Link> },
        { header: 'Contact', cell: (p) => <span className="text-sm">{p.user.email}<br /><span className="text-muted-foreground">{p.user.phone ?? '—'}</span></span> },
        { header: 'Sex / DOB', cell: (p) => `${p.gender ?? '—'} · ${formatDate(p.dateOfBirth)}` },
        { header: 'Blood', cell: (p) => p.bloodGroup ?? '—' },
        { header: 'Allergies', cell: (p) => (p.allergies?.length ? <Badge variant="destructive">{p.allergies.map((a) => a.allergen).join(', ')}</Badge> : <span className="text-muted-foreground">None</span>) },
      ]}
    />
  );
}

const patientSchema = z.object({
  fullName: z.string().trim().min(2).max(120).transform(cleanText),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().regex(/^(\+?[1-9]\d{7,14})?$/, 'E.164 format').optional(),
  dateOfBirth: z.string().optional(),
  gender: z.enum(['', 'MALE', 'FEMALE', 'OTHER']).optional(),
  bloodGroup: z.string().optional(),
  allergies: z.string().max(300).transform(cleanText).optional(),
  line1: z.string().max(200).transform(cleanText).optional(),
  city: z.string().max(100).transform(cleanText).optional(),
  state: z.string().max(100).transform(cleanText).optional(),
  postalCode: z.string().max(20).optional(),
  diabetes: z.boolean().optional(),
  hypertension: z.boolean().optional(),
  cancer: z.boolean().optional(),
  cardiac: z.boolean().optional(),
});

export function RegisterPatientDialog() {
  const [open, setOpen] = useState(false);
  const form = useForm<z.input<typeof patientSchema>, unknown, z.output<typeof patientSchema>>({ resolver: zodResolver(patientSchema) });
  const mutation = useMutate((v: z.output<typeof patientSchema>) => {
    const { line1, city, state, postalCode, allergies, diabetes, hypertension, cancer, cardiac, gender, dateOfBirth, phone, bloodGroup, ...rest } = v;
    return api.post('/patients', {
      ...rest,
      ...(phone ? { phone } : {}),
      ...(gender ? { gender } : {}),
      ...(bloodGroup ? { bloodGroup } : {}),
      ...(dateOfBirth ? { dateOfBirth } : {}),
      allergies: (allergies ?? '').split(',').map((a) => a.trim()).filter(Boolean).map((allergen) => ({ allergen })),
      familyHistory: { diabetes: !!diabetes, hypertension: !!hypertension, cancer: !!cancer, cardiac: !!cardiac },
      ...(line1 && city && state && postalCode ? { address: { line1, city, state, postalCode } } : {}),
    });
  }, { invalidate: ['patients'], success: 'Patient registered — portal invite emailed', onSuccess: () => { setOpen(false); form.reset(); } });
  const e = form.formState.errors;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button><Plus /> Register patient</Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader><DialogTitle>Register patient</DialogTitle></DialogHeader>
        <form onSubmit={form.handleSubmit((v) => mutation.mutate(v))} className="grid gap-4 sm:grid-cols-2" noValidate>
          <FormField id="p-name" label="Full name" error={e.fullName?.message}><Input id="p-name" {...form.register('fullName')} /></FormField>
          <FormField id="p-email" label="Email" error={e.email?.message}><Input id="p-email" type="email" {...form.register('email')} /></FormField>
          <FormField id="p-phone" label="Phone" error={e.phone?.message}><Input id="p-phone" placeholder="+91…" {...form.register('phone')} /></FormField>
          <FormField id="p-dob" label="Date of birth"><Input id="p-dob" type="date" {...form.register('dateOfBirth')} /></FormField>
          <FormField id="p-gender" label="Sex">
            <Select id="p-gender" {...form.register('gender')}><option value="">—</option><option value="MALE">Male</option><option value="FEMALE">Female</option><option value="OTHER">Other</option></Select>
          </FormField>
          <FormField id="p-blood" label="Blood group">
            <Select id="p-blood" {...form.register('bloodGroup')}><option value="">—</option>{['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((b) => <option key={b}>{b}</option>)}</Select>
          </FormField>
          <div className="sm:col-span-2"><FormField id="p-allergies" label="Allergies (comma separated)"><Input id="p-allergies" placeholder="Penicillin, Peanuts" {...form.register('allergies')} /></FormField></div>
          <fieldset className="sm:col-span-2">
            <legend className="mb-2 text-sm font-medium">Family history</legend>
            <div className="flex flex-wrap gap-4 text-sm">
              {(['diabetes', 'hypertension', 'cancer', 'cardiac'] as const).map((k) => (
                <label key={k} className="flex items-center gap-2 capitalize"><input type="checkbox" {...form.register(k)} /> {k}</label>
              ))}
            </div>
          </fieldset>
          <FormField id="p-line1" label="Address"><Input id="p-line1" {...form.register('line1')} /></FormField>
          <FormField id="p-city" label="City"><Input id="p-city" {...form.register('city')} /></FormField>
          <FormField id="p-state" label="State"><Input id="p-state" {...form.register('state')} /></FormField>
          <FormField id="p-pin" label="Postal code"><Input id="p-pin" {...form.register('postalCode')} /></FormField>
          <DialogFooter className="sm:col-span-2"><Button type="submit" loading={mutation.isPending}>Register</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Debounced patient search used by booking, nursing and billing forms. */
export function PatientPicker({ value, onChange }: { value?: string; onChange: (id: string, name: string) => void }) {
  const [term, setTerm] = useState('');
  const [label, setLabel] = useState('');
  const q = useDebounce(term);
  const { data } = useResource<PatientDto[]>(['patients', 'picker', q], q.length >= 2 ? `/patients${qs({ search: q, limit: 8 })}` : null);
  return (
    <div className="relative">
      <Input aria-label="Search patient" placeholder={value ? label : 'Type at least 2 letters…'} value={term} onChange={(e) => setTerm(e.target.value)} />
      {value && !term && <p className="mt-1 text-xs text-muted-foreground">Selected: {label}</p>}
      {term.length >= 2 && data && (
        <div className="absolute z-50 mt-1 max-h-56 w-full overflow-y-auto rounded-md border bg-popover p-1 shadow-md" role="listbox">
          {!data.length && <p className="p-2 text-sm text-muted-foreground">No patients found</p>}
          {data.map((p) => (
            <button type="button" key={p.id} role="option" aria-selected={p.id === value} className="block w-full rounded px-2 py-1.5 text-left text-sm hover:bg-accent"
              onClick={() => { onChange(p.id, p.user.fullName); setLabel(p.user.fullName); setTerm(''); }}>
              {p.user.fullName} <span className="text-muted-foreground">· {p.user.email}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function PatientChartView({ chart, role }: { chart: PatientChartDto; role: Role }) {
  const { patient, records, vaccinations } = chart;
  const fh = patient.familyHistory ?? {};
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6">
        <Card>
          <CardHeader><CardTitle>{patient.user.fullName}</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>{patient.gender ?? '—'} · DOB {formatDate(patient.dateOfBirth)} · Blood {patient.bloodGroup ?? '—'}</p>
            <p className="text-muted-foreground">{patient.user.email} · {patient.user.phone ?? 'no phone'}</p>
            {!!patient.allergies?.length && (
              <p className="flex items-center gap-2 rounded-md bg-destructive/10 p-2 text-destructive"><AlertTriangle className="h-4 w-4" /> Allergies: {patient.allergies.map((a) => `${a.allergen}${a.reaction ? ` (${a.reaction})` : ''}`).join(', ')}</p>
            )}
            <div className="flex flex-wrap gap-1">
              {Object.entries(fh).filter(([, v]) => v).map(([k]) => <Badge key={k} variant="warning" className="capitalize">Family: {k}</Badge>)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="flex items-center gap-2"><Syringe className="h-4 w-4" /> Vaccinations</CardTitle>
            {can(role, 'vaccinations.create') && <VaccinationDialog patientId={patient.id} />}
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {!vaccinations.length && <p className="text-muted-foreground">No vaccinations recorded.</p>}
            {vaccinations.map((v) => (
              <div key={v.id} className="rounded-md border p-2">
                <p className="font-medium">{v.vaccineName}</p>
                <p className="text-xs text-muted-foreground">Given {formatDate(v.administeredAt)} · Next due {formatDate(v.nextDueDate)} · Batch {v.batchNumber ?? '—'}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
      <div className="space-y-4 lg:col-span-2">
        <h2 className="text-lg font-medium">Encounters ({records.length})</h2>
        {!records.length && <p className="text-sm text-muted-foreground">No medical records yet.</p>}
        {records.map((r) => (
          <Card key={r.id}>
            <CardHeader>
              <CardTitle className="text-base">{r.chiefComplaint}</CardTitle>
              <p className="text-xs text-muted-foreground">{formatDateTime(r.createdAt)} · Dr. {r.doctor.user.fullName.replace(/^Dr\.?\s*/, '')} · {r.doctor.specialisation}</p>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex flex-wrap gap-2 text-xs">
                {r.vitals.bp && <Badge variant="outline">BP {r.vitals.bp}</Badge>}
                {r.vitals.pulse && <Badge variant="outline">Pulse {r.vitals.pulse}</Badge>}
                {r.vitals.temp && <Badge variant="outline">Temp {r.vitals.temp}°C</Badge>}
                {r.vitals.spo2 && <Badge variant="outline">SpO₂ {r.vitals.spo2}%</Badge>}
                {r.vitals.bmi && <Badge variant="outline">BMI {r.vitals.bmi}</Badge>}
                {r.icd10Code && <Badge>ICD-10 {r.icd10Code}</Badge>}
              </div>
              {r.symptoms && <p><span className="font-medium">Symptoms:</span> {r.symptoms}</p>}
              {r.differentialDiagnosis && <p><span className="font-medium">Differential:</span> {r.differentialDiagnosis}</p>}
              <p><span className="font-medium">Diagnosis:</span> {r.diagnosis}</p>
              <p><span className="font-medium">Plan:</span> {r.treatmentPlan}</p>
              {r.prescriptions.map((rx) => (
                <div key={rx.id} className="rounded-md bg-muted/50 p-2">
                  <div className="flex items-center justify-between">
                    <p className="font-medium">Prescription {rx.isDispensed ? '· dispensed' : ''}</p>
                    <a className="flex items-center gap-1 text-xs text-primary hover:underline" href={`/api/prescriptions/${rx.id}/pdf`} target="_blank" rel="noreferrer"><FileText className="h-3 w-3" /> PDF</a>
                  </div>
                  <ul className="list-inside list-disc text-xs">{rx.items.map((i) => <li key={i.id}>{i.medicine.name} — {i.dosage}, {i.frequency} × {i.durationDays}d{i.instructions ? ` (${i.instructions})` : ''}</li>)}</ul>
                </div>
              ))}
              {r.labOrders.map((o) => (
                <div key={o.id} className="rounded-md border p-2">
                  <div className="flex items-center justify-between"><p className="font-medium">Lab order</p><StatusBadge status={o.status} /></div>
                  <ul className="text-xs">{o.items.map((i) => <li key={i.id} className={i.isAbnormal ? 'font-medium text-destructive' : ''}>{i.labTest.name}: {i.resultValue ?? 'pending'} {i.labTest.unit} {i.isAbnormal && '· Abnormal'}</li>)}</ul>
                  {o.reportPdfUrl && o.status === 'APPROVED' && <a className="text-xs text-primary hover:underline" href={`/api/lab-orders/${o.id}/report`} target="_blank" rel="noreferrer">Download report</a>}
                </div>
              ))}
              {!!r.attachments?.length && <p className="text-xs">Attachments: {r.attachments.map((a, i) => <a key={a} className="mr-2 text-primary hover:underline" href={a} target="_blank" rel="noreferrer">File {i + 1}</a>)}</p>}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

const vaccineSchema = z.object({ vaccineName: z.string().trim().min(2).transform(cleanText), batchNumber: z.string().optional(), administeredAt: z.string().min(1, 'Required'), nextDueDate: z.string().optional() });

function VaccinationDialog({ patientId }: { patientId: string }) {
  const [open, setOpen] = useState(false);
  const form = useForm<z.input<typeof vaccineSchema>, unknown, z.output<typeof vaccineSchema>>({ resolver: zodResolver(vaccineSchema) });
  const m = useMutate((v: z.output<typeof vaccineSchema>) => api.post('/vaccinations', { patientId, ...v, nextDueDate: v.nextDueDate || undefined, batchNumber: v.batchNumber || undefined }), {
    invalidate: ['chart'], success: 'Vaccination recorded', onSuccess: () => { setOpen(false); window.location.reload(); },
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="outline"><Plus /> Add</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Record vaccination</DialogTitle></DialogHeader>
        <form onSubmit={form.handleSubmit((v) => m.mutate(v))} className="space-y-3">
          <FormField id="v-name" label="Vaccine" error={form.formState.errors.vaccineName?.message}><Input id="v-name" {...form.register('vaccineName')} /></FormField>
          <FormField id="v-batch" label="Batch number"><Input id="v-batch" {...form.register('batchNumber')} /></FormField>
          <FormField id="v-at" label="Administered on" error={form.formState.errors.administeredAt?.message}><Input id="v-at" type="date" {...form.register('administeredAt')} /></FormField>
          <FormField id="v-next" label="Next due"><Input id="v-next" type="date" {...form.register('nextDueDate')} /></FormField>
          <DialogFooter><Button type="submit" loading={m.isPending}>Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

