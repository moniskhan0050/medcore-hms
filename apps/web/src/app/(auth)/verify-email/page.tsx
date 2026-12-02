import type { Metadata } from 'next';
import { VerifyEmailForm } from '@/components/modules/auth-forms';

export const metadata: Metadata = { title: 'Verify email' };

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email } = await searchParams;
  return (
    <>
      <h1 className="text-2xl font-medium tracking-tightish">Verify your email</h1>
      <p className="mb-6 mt-1 text-sm text-muted-foreground">Enter the 6-digit code we sent you. It expires in 10 minutes.</p>
      <VerifyEmailForm initialEmail={email} />
    </>
  );
}
