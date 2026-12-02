import { Badge, type BadgeProps } from '@/components/ui/badge';
import { titleCase } from '@/lib/utils';

const TONE: Record<string, BadgeProps['variant']> = {
  CONFIRMED: 'default',
  PENDING: 'warning',
  IN_PROGRESS: 'warning',
  COMPLETED: 'success',
  CANCELLED: 'destructive',
  NO_SHOW: 'secondary',
  ORDERED: 'secondary',
  SAMPLE_COLLECTED: 'warning',
  PROCESSING: 'warning',
  APPROVED: 'success',
  DRAFT: 'secondary',
  ISSUED: 'warning',
  PAID: 'success',
  FAILED: 'destructive',
  SUBMITTED: 'secondary',
  UNDER_REVIEW: 'warning',
  REJECTED: 'destructive',
  ABNORMAL: 'destructive',
  NORMAL: 'success',
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <Badge variant={TONE[status] ?? 'outline'}>
      <span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden />
      {titleCase(status)}
    </Badge>
  );
}
