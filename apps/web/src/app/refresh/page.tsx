import { RefreshBounce } from '@/components/modules/auth-forms';

export default async function RefreshPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <div className="flex min-h-screen items-center justify-center">
      <RefreshBounce next={next ?? '/dashboard'} />
    </div>
  );
}
