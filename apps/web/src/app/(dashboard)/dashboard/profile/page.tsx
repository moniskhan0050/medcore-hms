import type { Metadata } from 'next';
import { ProfileForm } from '@/components/modules/account';
import { PageHeader } from '@/components/shared/page-header';
import { getSessionUser } from '@/lib/server-api';

export const metadata: Metadata = { title: 'My profile' };

export default async function ProfilePage() {
  const user = await getSessionUser();
  return (
    <>
      <PageHeader title="My profile" />
      <ProfileForm user={user} />
    </>
  );
}
