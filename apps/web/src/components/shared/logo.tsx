import { cn } from '@/lib/utils';

/** Blue tile with a rounded medical cross. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('h-8 w-8 shrink-0', className)} aria-hidden>
      <rect width="32" height="32" rx="8" fill="hsl(var(--primary))" />
      <path d="M16 9.5v13M9.5 16h13" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ sub, className }: { sub?: string; className?: string }) {
  return (
    <span className={cn('flex min-w-0 items-center gap-2.5', className)}>
      <LogoMark />
      <span className="min-w-0 leading-tight">
        <span className="block text-[15px] font-semibold tracking-tightish">
          MedCore <span className="font-medium text-muted-foreground">HMS</span>
        </span>
        {sub && <span className="block truncate text-xs text-muted-foreground">{sub}</span>}
      </span>
    </span>
  );
}
