'use client';

import type { AuthUser, NotificationDto } from '@medcore/types';
import { CheckCheck, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { DataTable } from '@/components/shared/data-table';
import { FormField } from '@/components/shared/form-field';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { api, type Page } from '@/lib/api';
import { cleanText } from '@/lib/sanitize';
import { cn, formatDateTime, titleCase } from '@/lib/utils';
import { useMutate } from '@/services/hooks';
import { useNotificationStore } from '@/store/notificationStore';

export function ProfileForm({ user }: { user: AuthUser }) {
  const router = useRouter();
  const [fullName, setFullName] = useState(user.fullName);
  const [phone, setPhone] = useState(user.phone ?? '');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const save = useMutate(() => api.patch('/users/me', { fullName: cleanText(fullName), ...(phone && phone !== user.phone ? { phone } : {}) }), { invalidate: ['me'], success: 'Profile saved', onSuccess: () => router.refresh() });
  const sendOtp = useMutate(() => api.post('/auth/verify-phone/send'), { invalidate: [], success: 'SMS code sent', onSuccess: () => setSent(true) });
  const verify = useMutate(() => api.post('/auth/verify-phone', { code }), { invalidate: ['me'], success: 'Phone verified', onSuccess: () => router.refresh() });
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>Profile</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">{user.email} · {titleCase(user.role)} {user.hospitalName ? `· ${user.hospitalName}` : ''}</p>
          <FormField id="pf-name" label="Full name"><Input id="pf-name" value={fullName} onChange={(e) => setFullName(e.target.value)} /></FormField>
          <FormField id="pf-phone" label="Mobile number" hint="International format, e.g. +919876543210"><Input id="pf-phone" value={phone} onChange={(e) => setPhone(e.target.value)} /></FormField>
          <Button loading={save.isPending} disabled={fullName.trim().length < 2} onClick={() => save.mutate(undefined)}>Save changes</Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><ShieldCheck className="h-4 w-4" /> Verification</CardTitle></CardHeader>
        <CardContent className="space-y-4 text-sm">
          <p>Email {user.isEmailVerified ? <Badge variant="success">verified</Badge> : <Badge variant="warning">unverified</Badge>}</p>
          <p>Phone {user.isPhoneVerified ? <Badge variant="success">verified</Badge> : <Badge variant="warning">{user.phone ? 'unverified' : 'not added'}</Badge>}</p>
          {user.phone && !user.isPhoneVerified && (
            <div className="space-y-3">
              <Button variant="outline" loading={sendOtp.isPending} onClick={() => sendOtp.mutate(undefined)}>{sent ? 'Resend SMS code' : 'Send SMS code'}</Button>
              {sent && (
                <div className="flex gap-2">
                  <Input aria-label="SMS code" inputMode="numeric" maxLength={6} placeholder="6-digit code" value={code} onChange={(e) => setCode(e.target.value)} />
                  <Button disabled={!/^\d{6}$/.test(code)} loading={verify.isPending} onClick={() => verify.mutate(undefined)}>Verify</Button>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function NotificationsList({ initial }: { initial?: Page<NotificationDto> }) {
  const { markRead, markAllRead } = useNotificationStore();
  const read = useMutate((id: string) => api.patch(`/notifications/${id}/read`), { invalidate: ['notifications'], onSuccess: () => undefined });
  const readAll = useMutate(() => api.patch('/notifications/read-all'), { invalidate: ['notifications'], success: 'All caught up', onSuccess: () => markAllRead() });
  return (
    <DataTable<NotificationDto>
      resource="notifications"
      path="/notifications/me"
      initial={initial}
      searchable={false}
      toolbar={<Button variant="outline" onClick={() => readAll.mutate(undefined)}><CheckCheck /> Mark all read</Button>}
      columns={[
        { header: 'When', cell: (n) => formatDateTime(n.createdAt) },
        { header: 'Type', cell: (n) => <Badge variant="secondary">{n.entityType}</Badge> },
        { header: 'Message', cell: (n) => <span className={cn(!n.isRead && 'font-medium')}>{n.message}</span> },
        { header: '', cell: (n) => !n.isRead && <Button size="sm" variant="ghost" onClick={() => { read.mutate(n.id); markRead(n.id); }}>Mark read</Button> },
      ]}
    />
  );
}
