import type { Metadata } from 'next';
import { LoginForm } from '@/components/modules/auth-forms';

export const metadata: Metadata = { title: 'Sign in' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  return (
    <>
      <h1 className="text-2xl font-medium tracking-tightish">Sign in to MedCore</h1>
      <p className="mb-7 mt-1.5 text-sm text-muted-foreground">Use your staff or patient account</p>
      <LoginForm next={next} error={error} />
    </>
  );
}
