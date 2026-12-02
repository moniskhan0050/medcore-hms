import type { NotificationDto } from '@medcore/types';
import type { Metadata } from 'next';
import { NotificationsList } from '@/components/modules/account';
import { PageHeader } from '@/components/shared/page-header';
import { serverPage } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Notifications' };

export default async function NotificationsPage() {
  const initial = await serverPage<NotificationDto>('/notifications/me?page=1&limit=10');
  return (
    <>
      <PageHeader title="Notifications" description="Live updates arrive instantly over a secure WebSocket." />
      <NotificationsList initial={initial} />
    </>
  );
}
