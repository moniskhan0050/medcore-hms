'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { AppointmentDto, LabTestDto, MedicalRecordDto, MedicineDto, PatientChartDto } from '@medcore/types';
import { FlaskConical, Paperclip, Pill, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { FormField } from '@/components/shared/form-field';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Select, Textarea } from '@/components/ui/input';
import { useDebounce } from '@/hooks/useDebounce';
import { api, ApiError, qs } from '@/lib/api';
import { cleanText } from '@/lib/sanitize';
import { useMutate, useResource } from '@/services/hooks';
import { PatientChartView } from './patients';

const num = (min: number, max: number) =>
  z.preprocess((v) => (v === '' || v === undefined || Number.isNaN(v) ? undefined : Number(v)), z.number().min(min).max(max).optional());

const recordSchema = z.object({
  bp: z.string().regex(/^(\d{2,3}\/\d{2,3})?$/, 'e.g. 120/80').optional(),
  pulse: num(20, 250),
  temp: num(30, 45),
  spo2: num(50, 100),
  heightCm: num(30, 250),
  weightKg: num(1, 400),
  chiefComplaint: z.string().trim().min(2, 'Required').max(500).transform(cleanText),
  symptoms: z.string().max(2000).transform(cleanText).optional(),
  icd10Code: z.string().regex(/^([A-Z][0-9][0-9AB](\.[0-9A-Z]{1,4})?)?$/, 'Invalid ICD-10').optional(),
  differentialDiagnosis: z.string().max(5000).transform(cleanText).optional(),
  diagnosis: z.string().trim().min(2, 'Required').max(5000).transform(cleanText),
  treatmentPlan: z.string().trim().min(2, 'Required').max(5000).transform(cleanText),
});
type RecordInput = z.input<typeof recordSchema>;
type RecordOutput = z.output<typeof recordSchema>;

export function EncounterWorkspace({ appointment, chart }: { appointment: AppointmentDto; chart: PatientChartDto }) {
  const record = chart.records.find((r) => r.appointmentId === appointment.id);
  return (
    <div className="space-y-6">
      {record ? <OrdersPanel record={record} appointment={appointment} /> : <RecordForm appointment={appointment} />}
      <PatientChartView chart={chart} role="DOCTOR" />
    </div>
  );
}

function RecordForm({ appointment }: { appointment: AppointmentDto }) {
  const router = useRouter();
  const [attachments, setAttachments] = useState<string[]>([]);
  const [icdTerm, setIcdTerm] = useState('');
  const icdQ = useDebounce(icdTerm);
  const icd = useResource<{ code: string; description: string }[]>(['icd10', icdQ], icdQ.length >= 2 ? `/icd10${qs({ search: icdQ })}` : null);
  const form = useForm<RecordInput, unknown, RecordOutput>({ resolver: zodResolver(recordSchema) });
  const [h, w] = form.watch(['heightCm', 'weightKg']).map(Number);
  const bmi = h > 0 && w > 0 ? Math.round(((w * 10000) / (h * h)) * 10) / 10 : null;

  const save = useMutate(
    ({ bp, pulse, temp, spo2, heightCm, weightKg, icd10Code, symptoms, differentialDiagnosis, ...rest }: RecordOutput) =>
      api.post('/medical-records', {
        appointmentId: appointment.id,
        vitals: Object.fromEntries(Object.entries({ bp: bp || undefined, pulse, temp, spo2, heightCm, weightKg }).filter(([, v]) => v !== undefined)),
        ...(icd10Code ? { icd10Code } : {}),
        ...(symptoms ? { symptoms } : {}),
        ...(differentialDiagnosis ? { differentialDiagnosis } : {}),
        attachments,
        ...rest,
      }),
    { invalidate: ['chart'], success: 'Medical record saved (encrypted)', onSuccess: () => router.refresh() },
  );

  const upload = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) return toast.error('Files must be 20MB or smaller');
    try {
      const res = await api.upload<{ url: string }>('/medical-records/attachments', file);
      setAttachments((a) => [...a, res.url]);
      toast.success(`${file.name} attached`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Upload failed');
    }
  };

  const e = form.formState.errors;
  return (
    <Card>
      <CardHeader><CardTitle>Encounter note — {appointment.patient.user.fullName}</CardTitle></CardHeader>
      <CardContent>
        <form onSubmit={form.handleSubmit((v) => save.mutate(v))} className="grid gap-4 md:grid-cols-6" noValidate>
          <div className="md:col-span-1"><FormField id="bp" label="BP" error={e.bp?.message}><Input id="bp" placeholder="120/80" {...form.register('bp')} /></FormField></div>
          <div className="md:col-span-1"><FormField id="pulse" label="Pulse" error={e.pulse?.message}><Input id="pulse" type="number" {...form.register('pulse')} /></FormField></div>
          <div className="md:col-span-1"><FormField id="temp" label="Temp °C" error={e.temp?.message}><Input id="temp" type="number" step="0.1" {...form.register('temp')} /></FormField></div>
          <div className="md:col-span-1"><FormField id="spo2" label="SpO₂ %" error={e.spo2?.message}><Input id="spo2" type="number" {...form.register('spo2')} /></FormField></div>
          <div className="md:col-span-1"><FormField id="height" label="Height cm" error={e.heightCm?.message}><Input id="height" type="number" {...form.register('heightCm')} /></FormField></div>
          <div className="md:col-span-1"><FormField id="weight" label="Weight kg" hint={bmi ? `BMI ${bmi}` : undefined} error={e.weightKg?.message}><Input id="weight" type="number" {...form.register('weightKg')} /></FormField></div>
          <div className="md:col-span-3"><FormField id="complaint" label="Chief complaint" error={e.chiefComplaint?.message}><Input id="complaint" {...form.register('chiefComplaint')} /></FormField></div>
          <div className="relative md:col-span-3">
            <FormField id="icd" label="ICD-10" error={e.icd10Code?.message} hint={form.watch('icd10Code') ? `Selected ${form.watch('icd10Code')}` : 'Search by code or description'}>
              <Input id="icd" value={icdTerm} onChange={(ev) => setIcdTerm(ev.target.value)} placeholder="e.g. diabetes or E11" />
            </FormField>
            {icdTerm.length >= 2 && !!icd.data?.length && (
              <div className="absolute z-40 mt-1 max-h-56 w-full overflow-y-auto rounded-md border bg-popover p-1 shadow-md">
                {icd.data.map((c) => (
                  <button key={c.code} type="button" className="block w-full rounded px-2 py-1 text-left text-sm hover:bg-accent" onClick={() => { form.setValue('icd10Code', c.code); setIcdTerm(''); }}>
                    <span className="font-mono font-medium">{c.code}</span> {c.description}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="md:col-span-6"><FormField id="symptoms" label="Symptoms / history"><Textarea id="symptoms" {...form.register('symptoms')} /></FormField></div>
          <div className="md:col-span-3"><FormField id="differential" label="Differential diagnosis (optional, encrypted)" error={e.differentialDiagnosis?.message}><Textarea id="differential" placeholder="Conditions still being ruled out" {...form.register('differentialDiagnosis')} /></FormField></div>
          <div className="md:col-span-3"><FormField id="diagnosis" label="Confirmed diagnosis (encrypted at rest)" error={e.diagnosis?.message}><Textarea id="diagnosis" {...form.register('diagnosis')} /></FormField></div>
          <div className="md:col-span-6"><FormField id="plan" label="Treatment plan (encrypted at rest)" error={e.treatmentPlan?.message}><Textarea id="plan" {...form.register('treatmentPlan')} /></FormField></div>
          <div className="flex flex-wrap items-center gap-3 md:col-span-6">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-accent">
              <Paperclip className="h-4 w-4" /> Attach scan/report (PDF, PNG, JPG ≤20MB)
              <input type="file" className="sr-only" accept=".pdf,.png,.jpg,.jpeg,.webp" onChange={(ev) => upload(ev.target.files?.[0])} />
            </label>
            {attachments.map((a, i) => <Badge key={a} variant="secondary">File {i + 1}</Badge>)}
            <Button type="submit" className="ml-auto" loading={save.isPending}>Save record</Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function OrdersPanel({ record, appointment }: { record: MedicalRecordDto; appointment: AppointmentDto }) {
  const router = useRouter();
  const complete = useMutate(() => api.patch(`/appointments/${appointment.id}/status`, { status: 'COMPLETED' }), { invalidate: ['appointments'], success: 'Visit completed', onSuccess: () => router.push('/dashboard/appointments') });
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <PrescriptionForm recordId={record.id} />
      <LabOrderForm recordId={record.id} />
      {appointment.status === 'IN_PROGRESS' && (
        <div className="lg:col-span-2"><Button onClick={() => complete.mutate(undefined)} loading={complete.isPending}>Complete visit</Button></div>
      )}
    </div>
  );
}

interface RxRow { medicineId: string; name: string; dosage: string; frequency: string; durationDays: number; instructions: string }

function PrescriptionForm({ recordId }: { recordId: string }) {
  const router = useRouter();
  const [rows, setRows] = useState<RxRow[]>([]);
  const [term, setTerm] = useState('');
  const q = useDebounce(term);
  const meds = useResource<MedicineDto[]>(['medicines', 'rx', q], q.length >= 2 ? `/medicines${qs({ search: q, limit: 8 })}` : null);
  const save = useMutate(() => api.post('/prescriptions', { medicalRecordId: recordId, items: rows.map(({ name: _n, instructions, ...r }) => ({ ...r, ...(instructions ? { instructions: cleanText(instructions) } : {}) })) }), {
    invalidate: ['prescriptions'], success: 'Prescription created — PDF is being generated', onSuccess: () => { setRows([]); router.refresh(); },
  });
  const update = (i: number, patch: Partial<RxRow>) => setRows((r) => r.map((row, idx) => (idx === i ? { ...row, ...patch } : row)));
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><Pill className="h-4 w-4" /> Prescription</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="relative">
          <Input aria-label="Search medicine" placeholder="Search medicine to add…" value={term} onChange={(e) => setTerm(e.target.value)} />
          {term.length >= 2 && meds.data && (
            <div className="absolute z-40 mt-1 w-full rounded-md border bg-popover p-1 shadow-md">
              {meds.data.map((m) => (
                <button key={m.id} type="button" className="flex w-full justify-between rounded px-2 py-1 text-left text-sm hover:bg-accent"
                  onClick={() => { setRows((r) => [...r, { medicineId: m.id, name: m.name, dosage: m.name.match(/\d+\s?mg/)?.[0] ?? '1 unit', frequency: 'BD', durationDays: 5, instructions: 'After food' }]); setTerm(''); }}>
                  <span>{m.name}</span><span className={m.stock < m.reorderLevel ? 'text-destructive' : 'text-muted-foreground'}>stock {m.stock}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        {rows.map((r, i) => (
          <div key={`${r.medicineId}-${i}`} className="grid grid-cols-12 items-end gap-2 rounded-md border p-2">
            <p className="col-span-12 text-sm font-medium">{r.name}</p>
            <Input className="col-span-3" aria-label="Dosage" value={r.dosage} onChange={(e) => update(i, { dosage: e.target.value })} />
            <Select className="col-span-3" aria-label="Frequency" value={r.frequency} onChange={(e) => update(i, { frequency: e.target.value })}>{['OD', 'BD', 'TDS', 'QID', 'SOS'].map((f) => <option key={f}>{f}</option>)}</Select>
            <Input className="col-span-2" aria-label="Days" type="number" min={1} value={r.durationDays} onChange={(e) => update(i, { durationDays: Number(e.target.value) })} />
            <Input className="col-span-3" aria-label="Instructions" value={r.instructions} onChange={(e) => update(i, { instructions: e.target.value })} />
            <Button className="col-span-1" type="button" variant="ghost" size="icon" aria-label="Remove" onClick={() => setRows((x) => x.filter((_, idx) => idx !== i))}><Trash2 /></Button>
          </div>
        ))}
        <Button disabled={!rows.length} loading={save.isPending} onClick={() => save.mutate(undefined)}><Plus /> Issue prescription</Button>
      </CardContent>
    </Card>
  );
}

function LabOrderForm({ recordId }: { recordId: string }) {
  const router = useRouter();
  const tests = useResource<LabTestDto[]>(['lab-tests', 'all'], '/lab-tests?limit=100');
  const [picked, setPicked] = useState<string[]>([]);
  const order = useMutate(() => api.post('/lab-orders', { medicalRecordId: recordId, labTestIds: picked }), { invalidate: ['lab-orders'], success: 'Lab order sent', onSuccess: () => { setPicked([]); router.refresh(); } });
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><FlaskConical className="h-4 w-4" /> Lab order</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-2">
          {tests.data?.map((t) => (
            <label key={t.id} className="flex items-center gap-2 rounded-md border p-2 text-sm">
              <input type="checkbox" checked={picked.includes(t.id)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, t.id] : p.filter((x) => x !== t.id)))} />
              {t.name} <span className="ml-auto text-xs text-muted-foreground">₹{t.price}</span>
            </label>
          ))}
        </div>
        <Button disabled={!picked.length} loading={order.isPending} onClick={() => order.mutate(undefined)}>Order {picked.length || ''} test(s)</Button>
      </CardContent>
    </Card>
  );
}
