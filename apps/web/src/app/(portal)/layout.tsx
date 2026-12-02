import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { getSessionUser } from '@/lib/server-api';

export default async function PortalLayout({ children }: { children: ReactNode }) {
  const user = await getSessionUser();
  if (user.role !== 'PATIENT') redirect('/dashboard');
  return (
    <AppShell user={user} area="portal">
      {children}
    </AppShell>
  );
}
