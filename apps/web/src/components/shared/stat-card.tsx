import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

/** KPI tile: a label, one figure, and a quiet line of context. `alert` recolours the figure when it needs attention. */
export function StatCard({ label, value, hint, alert }: { label: string; value: string | number; hint?: string; alert?: boolean }) {
  return (
    <Card className="p-5">
      <p className="text-[13px] leading-snug text-muted-foreground">{label}</p>
      <p className={cn('mt-3 truncate text-[28px] font-medium leading-none tracking-tightish tabular-nums', alert && 'text-destructive')} data-testid={`stat-${label}`}>
        {value}
      </p>
      {hint && <p className="mt-3 text-xs leading-snug text-muted-foreground">{hint}</p>}
    </Card>
  );
}
