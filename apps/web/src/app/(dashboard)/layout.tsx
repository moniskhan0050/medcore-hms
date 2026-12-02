import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { getSessionUser } from '@/lib/server-api';

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const user = await getSessionUser();
  if (user.role === 'PATIENT') redirect('/portal');
  return (
    <AppShell user={user} area="dashboard">
      {children}
    </AppShell>
  );
}
