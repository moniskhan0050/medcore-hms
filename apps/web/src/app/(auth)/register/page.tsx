import type { Metadata } from 'next';
import { RegisterForm } from '@/components/modules/auth-forms';

export const metadata: Metadata = { title: 'Patient registration' };

export default function RegisterPage() {
  return (
    <>
      <h1 className="text-2xl font-medium tracking-tightish">Create your patient account</h1>
      <p className="mb-6 mt-1 text-sm text-muted-foreground">We will email you a 6-digit code to verify your address.</p>
      <RegisterForm />
    </>
  );
}
