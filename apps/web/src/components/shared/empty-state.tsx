import { Inbox } from 'lucide-react';

export function EmptyState({ title = 'Nothing here yet', description }: { title?: string; description?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1.5 px-6 py-14 text-center text-muted-foreground">
      <Inbox className="mb-2 h-8 w-8 stroke-[1.5] opacity-50" aria-hidden />
      <p className="text-sm font-medium text-foreground">{title}</p>
      {description && <p className="max-w-sm text-[13px]">{description}</p>}
    </div>
  );
}
