import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '@/components/shared/logo';
import { ProductPreview } from '@/components/shared/product-preview';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen bg-card lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <div className="flex flex-col px-6 py-6 sm:px-10 lg:px-14">
        <Link href="/" className="w-fit rounded-md" aria-label="MedCore HMS home">
          <Logo />
        </Link>
        <main className="flex flex-1 items-center justify-center py-12">
          <div className="w-full max-w-[380px] animate-fade-up">{children}</div>
        </main>
        <p className="text-xs text-muted-foreground">
          Encrypted records · Role-based access · Every change audit-logged ·{' '}
          <a href="/api/docs" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-foreground">
            REST API docs (Swagger)
          </a>
        </p>
      </div>
      <aside className="relative hidden flex-col justify-center overflow-hidden border-l bg-background py-16 pl-14 lg:flex">
        <div className="max-w-[460px] pr-14">
          <h2 className="text-[28px] font-medium leading-tight tracking-[-0.02em]">One workspace for every team in the hospital</h2>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
            Appointments, encrypted medical records, lab, pharmacy and billing, each role seeing only its own work, isolated per hospital.
          </p>
        </div>
        <ProductPreview className="mt-10 w-[860px] max-w-none" />
        <p className="mt-3 text-xs text-muted-foreground">Sample data</p>
      </aside>
    </div>
  );
}
