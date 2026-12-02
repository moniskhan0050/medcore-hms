'use client';

import type { AppointmentDto, CheckoutResponse, InsuranceClaimDto, InvoiceDto, Role, RoomDto } from '@medcore/types';
import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js';
import { loadStripe } from '@stripe/stripe-js';
import { CreditCard, FilePlus2, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { DataTable } from '@/components/shared/data-table';
import { FormField } from '@/components/shared/form-field';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input, Select } from '@/components/ui/input';
import { api, ApiError, type Page } from '@/lib/api';
import { cleanText } from '@/lib/sanitize';
import { formatCurrency, formatDateTime, titleCase } from '@/lib/utils';
import { useMutate, useResource } from '@/services/hooks';

const STRIPE_KEY = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
const stripePromise = STRIPE_KEY ? loadStripe(STRIPE_KEY) : null;

export function InvoicesView({ initial, role, portal }: { initial?: Page<InvoiceDto>; role: Role; portal?: boolean }) {
  const [status, setStatus] = useState('');
  const cash = useMutate((id: string) => api.post(`/invoices/${id}/pay-cash`), { invalidate: ['invoices'], success: 'Cash payment recorded' });
  const finalize = useMutate((id: string) => api.post(`/invoices/${id}/finalize`), { invalidate: ['invoices'], success: 'Invoice issued and sent to the patient' });
  const staff = role !== 'PATIENT';
  return (
    <DataTable<InvoiceDto>
      resource="invoices"
      path="/invoices"
      initial={initial}
      searchable={staff}
      filters={status ? { status } : {}}
      searchPlaceholder="Search patient…"
      toolbar={
        <>
          <Select aria-label="Status" className="w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All</option>{[...(staff ? ['DRAFT'] : []), 'ISSUED', 'PAID', 'FAILED'].map((s) => <option key={s}>{s}</option>)}
          </Select>
          {staff && <CreateInvoiceDialog />}
        </>
      }
      columns={[
        { header: 'Date', cell: (i) => formatDateTime(i.createdAt) },
        ...(portal ? [] : [{ header: 'Patient', cell: (i: InvoiceDto) => i.patient?.user.fullName }]),
        { header: 'Items', cell: (i) => <ul className="text-xs">{i.items.map((it) => <li key={it.id}>{titleCase(it.department)} · {it.description} · {it.quantity} × {formatCurrency(it.unitPrice)}</li>)}</ul> },
        { header: 'Total', cell: (i) => <span className="font-medium">{formatCurrency(i.totalAmount)}</span> },
        { header: 'Status', cell: (i) => <span className="flex flex-col gap-1"><StatusBadge status={i.status} />{i.paymentProvider && <span className="text-xs text-muted-foreground">{i.paymentProvider}</span>}{i.insuranceClaim && <span className="text-xs">TPA: {titleCase(i.insuranceClaim.status)}</span>}</span> },
        {
          header: 'Actions',
          cell: (i) =>
            i.status === 'DRAFT' ? (
              staff && <Button size="sm" loading={finalize.isPending && finalize.variables === i.id} onClick={() => finalize.mutate(i.id)}>Finalise &amp; send</Button>
            ) : ['ISSUED', 'FAILED'].includes(i.status) && (
              <div className="flex flex-wrap gap-1">
                {(role === 'RECEPTIONIST' || role === 'ACCOUNTANT') && <Button size="sm" variant="outline" onClick={() => cash.mutate(i.id)}>Cash</Button>}
                {(role === 'RECEPTIONIST' || role === 'PATIENT') && <PayOnlineDialog invoice={i} />}
                {(role === 'RECEPTIONIST' || role === 'ACCOUNTANT') && !i.insuranceClaim && <ClaimDialog invoice={i} />}
              </div>
            ),
        },
      ]}
    />
  );
}

function CreateInvoiceDialog() {
  const [open, setOpen] = useState(false);
  const [appointmentId, setAppointmentId] = useState('');
  const [roomId, setRoomId] = useState('');
  const [roomDays, setRoomDays] = useState('1');
  const appts = useResource<AppointmentDto[]>(['appointments', 'billable'], open ? '/appointments?status=COMPLETED&when=past&limit=50' : null);
  const rooms = useResource<RoomDto[]>(['rooms', 'billing'], open ? '/rooms?limit=100' : null);
  const unbilled = appts.data?.filter((a) => !a.invoice) ?? [];
  const m = useMutate(() => api.post('/invoices', { appointmentId, ...(roomId ? { roomId, roomDays: Number(roomDays) } : {}) }), {
    invalidate: ['invoices', 'appointments'], success: 'Draft invoice opened', onSuccess: () => setOpen(false),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button><FilePlus2 /> New invoice</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Generate unified invoice</DialogTitle>
          <DialogDescription>Opens a draft with the consultation, lab tests and dispensed medicines so far. Finalising re-adds anything rendered since and sends it to the patient.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <FormField id="inv-appt" label="Completed visit">
            <Select id="inv-appt" value={appointmentId} onChange={(e) => setAppointmentId(e.target.value)}>
              <option value="">Select…</option>
              {unbilled.map((a) => <option key={a.id} value={a.id}>{formatDateTime(a.scheduledAt)} · {a.patient.user.fullName} · {a.doctor.user.fullName}</option>)}
            </Select>
          </FormField>
          <FormField id="inv-room" label="Ward stay (optional)">
            <Select id="inv-room" value={roomId} onChange={(e) => setRoomId(e.target.value)}>
              <option value="">No room charge</option>
              {rooms.data?.filter((r) => r.type !== 'OPD').map((r) => <option key={r.id} value={r.id}>{r.roomNumber} ({r.type}) · {formatCurrency(r.dailyRate)}/day</option>)}
            </Select>
          </FormField>
          {roomId && <FormField id="inv-days" label="Days"><Input id="inv-days" type="number" min={1} max={365} value={roomDays} onChange={(e) => setRoomDays(e.target.value)} /></FormField>}
        </div>
        <DialogFooter><Button disabled={!appointmentId} loading={m.isPending} onClick={() => m.mutate(undefined)}>Open draft</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ClaimDialog({ invoice }: { invoice: InvoiceDto }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({ tpaProvider: '', policyNumber: '', claimAmount: invoice.totalAmount });
  const m = useMutate(() => api.post('/insurance-claims', { invoiceId: invoice.id, tpaProvider: cleanText(v.tpaProvider), policyNumber: cleanText(v.policyNumber), claimAmount: Number(v.claimAmount) }), {
    invalidate: ['invoices', 'insurance-claims'], success: 'TPA claim submitted', onSuccess: () => setOpen(false),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="outline"><ShieldCheck /> TPA</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Submit insurance claim</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <FormField id="c-tpa" label="TPA / insurer"><Input id="c-tpa" value={v.tpaProvider} onChange={(e) => setV({ ...v, tpaProvider: e.target.value })} /></FormField>
          <FormField id="c-pol" label="Policy number"><Input id="c-pol" value={v.policyNumber} onChange={(e) => setV({ ...v, policyNumber: e.target.value })} /></FormField>
          <FormField id="c-amt" label={`Claim amount (max ${formatCurrency(invoice.totalAmount)})`}><Input id="c-amt" type="number" step="0.01" value={v.claimAmount} onChange={(e) => setV({ ...v, claimAmount: e.target.value })} /></FormField>
        </div>
        <DialogFooter><Button disabled={!v.tpaProvider || !v.policyNumber} loading={m.isPending} onClick={() => m.mutate(undefined)}>Submit claim</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
  }
}

function loadRazorpay(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

/** Online payment (test mode). Settlement only happens via the signed gateway webhook, never the browser. */
function PayOnlineDialog({ invoice }: { invoice: InvoiceDto }) {
  const [open, setOpen] = useState(false);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const start = async (provider: 'STRIPE' | 'RAZORPAY') => {
    setBusy(true);
    try {
      const res = (await api.post<CheckoutResponse>(`/invoices/${invoice.id}/checkout`, { provider })).data;
      if (provider === 'STRIPE') setClientSecret(res.clientSecret ?? null);
      else {
        if (!(await loadRazorpay()) || !window.Razorpay) throw new Error('Could not load Razorpay checkout');
        new window.Razorpay({
          key: res.keyId,
          amount: res.amount,
          currency: res.currency,
          order_id: res.orderId,
          name: 'MedCore HMS',
          description: `Invoice ${invoice.id.slice(-6).toUpperCase()}`,
          handler: () => toast.success('Payment received — confirmation will appear shortly'),
        }).open();
        setOpen(false);
      }
    } catch (err) {
      toast.error(err instanceof ApiError || err instanceof Error ? err.message : 'Payment could not start');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setClientSecret(null); }}>
      <DialogTrigger asChild><Button size="sm"><CreditCard /> Pay {formatCurrency(invoice.totalAmount)}</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Pay {formatCurrency(invoice.totalAmount)}</DialogTitle>
          <DialogDescription>Test mode — use gateway test cards/UPI. The invoice is marked paid once the gateway confirms via signed webhook.</DialogDescription>
        </DialogHeader>
        {clientSecret && stripePromise ? (
          <Elements stripe={stripePromise} options={{ clientSecret }}>
            <StripeConfirm onDone={() => setOpen(false)} />
          </Elements>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            <Button variant="outline" disabled={!STRIPE_KEY} loading={busy} onClick={() => start('STRIPE')}>Card (Stripe)</Button>
            <Button variant="outline" loading={busy} onClick={() => start('RAZORPAY')}>UPI / Card (Razorpay)</Button>
            {!STRIPE_KEY && <p className="text-xs text-muted-foreground sm:col-span-2">Stripe publishable key not configured.</p>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function StripeConfirm({ onDone }: { onDone: () => void }) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    if (!stripe || !elements) return;
    setBusy(true);
    const { error } = await stripe.confirmPayment({ elements, redirect: 'if_required' });
    setBusy(false);
    if (error) return toast.error(error.message ?? 'Payment failed');
    toast.success('Payment submitted — awaiting confirmation');
    onDone();
  };
  return (
    <div className="space-y-4">
      <PaymentElement />
      <DialogFooter><Button loading={busy} disabled={!stripe} onClick={confirm}>Pay now</Button></DialogFooter>
    </div>
  );
}

export function ClaimsView({ initial, role }: { initial?: Page<InsuranceClaimDto>; role: Role }) {
  const update = useMutate(({ id, status }: { id: string; status: string }) => api.patch(`/insurance-claims/${id}/status`, { status }), { invalidate: ['insurance-claims', 'invoices'], success: 'Claim updated' });
  const next: Record<string, string[]> = { SUBMITTED: ['UNDER_REVIEW', 'REJECTED'], UNDER_REVIEW: ['APPROVED', 'REJECTED'] };
  return (
    <DataTable<InsuranceClaimDto>
      resource="insurance-claims"
      path="/insurance-claims"
      initial={initial}
      searchPlaceholder="Search TPA or policy…"
      columns={[
        { header: 'Submitted', cell: (c) => formatDateTime(c.createdAt) },
        { header: 'Patient', cell: (c) => c.invoice?.patient.user.fullName },
        { header: 'TPA / Policy', cell: (c) => <span>{c.tpaProvider}<br /><span className="text-xs text-muted-foreground">{c.policyNumber}</span></span> },
        { header: 'Claim / Invoice', cell: (c) => <span>{formatCurrency(c.claimAmount)} <span className="text-xs text-muted-foreground">of {formatCurrency(c.invoice?.totalAmount)}</span></span> },
        { header: 'Status', cell: (c) => <StatusBadge status={c.status} /> },
        {
          header: 'Actions',
          cell: (c) =>
            role === 'ACCOUNTANT' && (
              <div className="flex gap-1">
                {(next[c.status] ?? []).map((s) => (
                  <Button key={s} size="sm" variant={s === 'REJECTED' ? 'destructive' : 'default'} onClick={() => update.mutate({ id: c.id, status: s })}>{titleCase(s)}</Button>
                ))}
              </div>
            ),
        },
      ]}
    />
  );
}
