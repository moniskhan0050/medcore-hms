import type { Metadata } from 'next';
import { ResetPasswordForm } from '@/components/modules/auth-forms';

export const metadata: Metadata = { title: 'Set a new password' };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <>
      <h1 className="text-2xl font-medium tracking-tightish">Choose a new password</h1>
      <p className="mb-6 mt-1 text-sm text-muted-foreground">All other sessions will be signed out.</p>
      <ResetPasswordForm token={token ?? ''} />
    </>
  );
}
