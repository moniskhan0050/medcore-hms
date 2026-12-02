import type { Metadata } from 'next';
import { ProfileForm } from '@/components/modules/account';
import { PageHeader } from '@/components/shared/page-header';
import { getSessionUser } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Profile' };

export default async function PortalProfilePage() {
  const user = await getSessionUser();
  return (
    <>
      <PageHeader title="Profile" />
      <ProfileForm user={user} />
    </>
  );
}
