import type { Metadata } from 'next';
import Link from 'next/link';
import { ForgotPasswordForm } from '@/components/modules/auth-forms';

export const metadata: Metadata = { title: 'Forgot password' };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="text-2xl font-medium tracking-tightish">Reset your password</h1>
      <p className="mb-6 mt-1 text-sm text-muted-foreground">We will email you a secure link.</p>
      <ForgotPasswordForm />
      <Link href="/login" className="mt-4 block text-center text-sm text-primary hover:underline">
        Back to sign in
      </Link>
    </>
  );
}
