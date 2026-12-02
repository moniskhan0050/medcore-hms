'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { AuthUser } from '@medcore/types';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { FormField } from '@/components/shared/form-field';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { api, ApiError } from '@/lib/api';
import { homeFor } from '@/constants';
import { cleanText } from '@/lib/sanitize';
import { useAuthStore } from '@/store/authStore';

const email = z.string().trim().toLowerCase().email('Enter a valid email');
const password = z.string().regex(/^(?=.*[A-Za-z])(?=.*\d).{8,72}$/, 'At least 8 characters with a letter and a number');

function deviceId(): string {
  try {
    const existing = localStorage.getItem('medcore-device');
    if (existing) return existing;
    const id = crypto.randomUUID();
    localStorage.setItem('medcore-device', id);
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

const errorText = (err: unknown) => (err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
const safePath = (next: string | undefined, fallback: string) => (next && next.startsWith('/') && !next.startsWith('//') ? next : fallback);

// ---------------- Login ----------------
const loginSchema = z.object({ email, password: z.string().min(1, 'Password is required') });

export function LoginForm({ next, error }: { next?: string; error?: string }) {
  const router = useRouter();
  const setUser = useAuthStore((s) => s.setUser);
  const [unverified, setUnverified] = useState<string | null>(null);
  const form = useForm<z.infer<typeof loginSchema>>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const res = await api.post<{ user: AuthUser }>('/auth/login', { ...values, deviceId: deviceId() });
      setUser(res.data.user);
      router.replace(safePath(next, homeFor(res.data.user.role)));
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'EMAIL_NOT_VERIFIED') setUnverified(values.email);
      form.setError('root', { message: errorText(err) });
    }
  });

  return (
    <form method="post" onSubmit={onSubmit} className="space-y-4" noValidate>
      {error === 'google_not_linked' && <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">No MedCore account is linked to that Google email.</p>}
      <FormField id="email" label="Email" error={form.formState.errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" aria-invalid={!!form.formState.errors.email} {...form.register('email')} />
      </FormField>
      <FormField id="password" label="Password" error={form.formState.errors.password?.message}>
        <Input id="password" type="password" autoComplete="current-password" aria-invalid={!!form.formState.errors.password} {...form.register('password')} />
      </FormField>
      {form.formState.errors.root && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {form.formState.errors.root.message}{' '}
          {unverified && (
            <Link className="underline" href={`/verify-email?email=${encodeURIComponent(unverified)}`}>
              Verify now
            </Link>
          )}
        </p>
      )}
      <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>
        Sign in
      </Button>
      <div className="flex items-center gap-3 text-xs text-muted-foreground" aria-hidden>
        <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
      </div>
      <Button type="button" variant="outline" className="w-full" asChild>
        <a href="/api/auth/google">
          <GoogleIcon /> Continue with Google
        </a>
      </Button>
      <div className="flex justify-between text-sm">
        <Link href="/forgot-password" className="font-medium text-primary hover:underline">
          Forgot password?
        </Link>
        <Link href="/register" className="font-medium text-primary hover:underline">
          New patient? Register
        </Link>
      </div>
      <fieldset className="rounded-lg border bg-muted/40 p-3.5">
        <legend className="sr-only">Demo accounts</legend>
        <p className="text-xs text-muted-foreground">
          Demo accounts · password <span className="font-medium text-foreground">{DEMO_PASSWORD}</span>
        </p>
        <div className="mt-2.5 grid grid-cols-4 gap-1.5">
          {DEMO_ACCOUNTS.map(([label, email]) => (
            <button
              key={email}
              type="button"
              title={email}
              className="h-7 truncate rounded-md border bg-card px-1.5 text-xs font-medium shadow-card transition-colors hover:border-primary/40 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => {
                form.setValue('email', email, { shouldValidate: true });
                form.setValue('password', DEMO_PASSWORD, { shouldValidate: true });
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </fieldset>
    </form>
  );
}

// Seeded demo users (apps/api/prisma/seed.ts); safe to show, they only exist in local/demo databases.
const DEMO_PASSWORD = 'MedCore@123';
const DEMO_ACCOUNTS = [
  ['Admin', 'admin@citycare.dev'],
  ['Doctor', 'doctor1@citycare.dev'],
  ['Nurse', 'nurse@citycare.dev'],
  ['Reception', 'reception@citycare.dev'],
  ['Lab', 'lab@citycare.dev'],
  ['Pharmacy', 'pharmacy@citycare.dev'],
  ['Accounts', 'accounts@citycare.dev'],
  ['Patient', 'patient1@citycare.dev'],
] as const;

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.34-2.1V7.06H2.18A11 11 0 0 0 1 12c0 1.77.43 3.45 1.18 4.94l3.66-2.84z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
    </svg>
  );
}

// ---------------- Register ----------------
const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Enter your full name').max(120).transform(cleanText),
    email,
    phone: z
      .string()
      .trim()
      .regex(/^(\+?[1-9]\d{7,14})?$/, 'Use international format, e.g. +919876543210')
      .optional(),
    hospitalSlug: z.string().min(1, 'Choose your hospital'),
    password,
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' });

export function RegisterForm() {
  const router = useRouter();
  const hospitals = useQuery({ queryKey: ['hospitals', 'public'], queryFn: () => api.get<{ id: string; name: string; slug: string }[]>('/hospitals/public') });
  const form = useForm<z.input<typeof registerSchema>, unknown, z.output<typeof registerSchema>>({ resolver: zodResolver(registerSchema), defaultValues: { hospitalSlug: '' } });
  const e = form.formState.errors;

  const onSubmit = form.handleSubmit(async ({ confirm: _confirm, phone, ...values }) => {
    try {
      await api.post('/auth/register', { ...values, ...(phone ? { phone } : {}) });
      toast.success('Account created — check your email for the 6-digit code');
      router.push(`/verify-email?email=${encodeURIComponent(values.email)}`);
    } catch (err) {
      form.setError('root', { message: errorText(err) });
    }
  });

  return (
    <form method="post" onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormField id="fullName" label="Full name" error={e.fullName?.message}>
        <Input id="fullName" autoComplete="name" {...form.register('fullName')} />
      </FormField>
      <FormField id="email" label="Email" error={e.email?.message}>
        <Input id="email" type="email" autoComplete="email" {...form.register('email')} />
      </FormField>
      <FormField id="phone" label="Mobile (optional)" error={e.phone?.message}>
        <Input id="phone" type="tel" autoComplete="tel" placeholder="+919876543210" {...form.register('phone')} />
      </FormField>
      <FormField id="hospitalSlug" label="Hospital" error={e.hospitalSlug?.message}>
        <Select id="hospitalSlug" {...form.register('hospitalSlug')}>
          <option value="">Select a hospital…</option>
          {hospitals.data?.map((h) => (
            <option key={h.id} value={h.slug}>
              {h.name}
            </option>
          ))}
        </Select>
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="password" label="Password" error={e.password?.message}>
          <Input id="password" type="password" autoComplete="new-password" {...form.register('password')} />
        </FormField>
        <FormField id="confirm" label="Confirm password" error={e.confirm?.message}>
          <Input id="confirm" type="password" autoComplete="new-password" {...form.register('confirm')} />
        </FormField>
      </div>
      {e.root && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {e.root.message}
        </p>
      )}
      <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>
        Create account
      </Button>
      <p className="text-center text-sm">
        Already registered?{' '}
        <Link href="/login" className="text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}

// ---------------- Verify email (6-digit OTP) ----------------
const verifySchema = z.object({ email, code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code') });

export function VerifyEmailForm({ initialEmail }: { initialEmail?: string }) {
  const router = useRouter();
  const form = useForm<z.infer<typeof verifySchema>>({ resolver: zodResolver(verifySchema), defaultValues: { email: initialEmail ?? '', code: '' } });
  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await api.post('/auth/verify-email', values);
      toast.success('Email verified — please sign in');
      router.push('/login');
    } catch (err) {
      form.setError('root', { message: errorText(err) });
    }
  });
  const resend = async () => {
    const value = form.getValues('email');
    if (!email.safeParse(value).success) return form.setError('email', { message: 'Enter your email first' });
    await api.post('/auth/resend-otp', { email: value }).catch(() => undefined);
    toast.success('If the account is unverified, a new code is on its way');
  };
  return (
    <form method="post" onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormField id="email" label="Email" error={form.formState.errors.email?.message}>
        <Input id="email" type="email" {...form.register('email')} />
      </FormField>
      <FormField id="code" label="Verification code" error={form.formState.errors.code?.message}>
        <Input id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="text-center text-lg tracking-[0.5em]" {...form.register('code')} />
      </FormField>
      {form.formState.errors.root && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {form.formState.errors.root.message}
        </p>
      )}
      <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>
        Verify email
      </Button>
      <Button type="button" variant="ghost" className="w-full" onClick={resend}>
        Resend code
      </Button>
    </form>
  );
}

// ---------------- Forgot / reset password ----------------
export function ForgotPasswordForm() {
  const [sent, setSent] = useState(false);
  const form = useForm<{ email: string }>({ resolver: zodResolver(z.object({ email })) });
  const onSubmit = form.handleSubmit(async (values) => {
    await api.post('/auth/forgot-password', values).catch(() => undefined);
    setSent(true);
  });
  if (sent) return <p className="rounded-md bg-success/10 p-4 text-sm text-success">If an account exists for that email, a reset link has been sent. It expires in 30 minutes.</p>;
  return (
    <form method="post" onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormField id="email" label="Email" error={form.formState.errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" {...form.register('email')} />
      </FormField>
      <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>
        Send reset link
      </Button>
    </form>
  );
}

const resetSchema = z.object({ password, confirm: z.string() }).refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' });

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const form = useForm<z.infer<typeof resetSchema>>({ resolver: zodResolver(resetSchema) });
  const onSubmit = form.handleSubmit(async ({ password: pw }) => {
    try {
      await api.post('/auth/reset-password', { token, password: pw });
      toast.success('Password updated — please sign in');
      router.push('/login');
    } catch (err) {
      form.setError('root', { message: errorText(err) });
    }
  });
  if (!token) return <p className="text-sm text-destructive">This reset link is missing its token.</p>;
  return (
    <form method="post" onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormField id="password" label="New password" error={form.formState.errors.password?.message}>
        <Input id="password" type="password" autoComplete="new-password" {...form.register('password')} />
      </FormField>
      <FormField id="confirm" label="Confirm new password" error={form.formState.errors.confirm?.message}>
        <Input id="confirm" type="password" autoComplete="new-password" {...form.register('confirm')} />
      </FormField>
      {form.formState.errors.root && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {form.formState.errors.root.message}
        </p>
      )}
      <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>
        Update password
      </Button>
    </form>
  );
}

// ---------------- Session refresh bounce + OAuth callback ----------------
export function RefreshBounce({ next }: { next: string }) {
  const router = useRouter();
  useQuery({
    queryKey: ['refresh-bounce', next],
    queryFn: async () => {
      const csrf = document.cookie.split('; ').find((c) => c.startsWith('csrf='))?.split('=')[1] ?? '';
      const res = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include', headers: { 'x-csrf-token': csrf } });
      const target = safePath(next, '/dashboard');
      router.replace(res.ok ? target : `/login?next=${encodeURIComponent(target)}`);
      return res.ok;
    },
    retry: false,
  });
  return <p className="text-sm text-muted-foreground">Restoring your session…</p>;
}

export function OAuthCallback() {
  const router = useRouter();
  useQuery({
    queryKey: ['oauth-callback'],
    queryFn: async () => {
      const me = await api.get<AuthUser>('/auth/me').catch(() => null);
      router.replace(me ? homeFor(me.role) : '/login?error=google_not_linked');
      return !!me;
    },
    retry: false,
  });
  return <p className="text-sm text-muted-foreground">Signing you in with Google…</p>;
}
