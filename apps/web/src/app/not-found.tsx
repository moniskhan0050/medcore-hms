import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-6xl font-medium tabular-nums text-muted-foreground">404</p>
      <h1 className="text-xl font-medium">Page not found</h1>
      <Button asChild>
        <Link href="/dashboard">Back to MedCore</Link>
      </Button>
    </div>
  );
}
