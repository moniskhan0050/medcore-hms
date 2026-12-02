'use client';

import type { AppointmentDto, AuthUser, InvoiceDto, LabOrderDto } from '@medcore/types';
import { ArrowRight, FileText } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { FadeIn } from '@/components/shared/motion';
import { StatCard } from '@/components/shared/stat-card';
import { StatusBadge } from '@/components/shared/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import { BookAppointmentDialog } from './appointments';

export function PortalHome({
  user,
  upcoming,
  invoices,
  labs,
}: {
  user: AuthUser;
  upcoming: AppointmentDto[];
  invoices: InvoiceDto[];
  labs: LabOrderDto[];
}) {
  const due = invoices.filter((i) => ['ISSUED', 'FAILED'].includes(i.status));
  const dueTotal = due.reduce((s, i) => s + Number(i.totalAmount), 0);
  return (
    <FadeIn>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-medium leading-tight tracking-tightish">My health</h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {user.fullName} · {user.hospitalName}
            </p>
          </div>
          <BookAppointmentDialog role="PATIENT" />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 [&>*]:min-w-0">
          <StatCard
            label="Upcoming visits"
            value={upcoming.length}
            hint={upcoming[0] ? `Next ${formatDateTime(upcoming[0].scheduledAt)}` : 'Nothing booked'}
          />
          <StatCard label="Reports ready" value={labs.length} hint="Approved lab reports" />
          <div className="col-span-2 sm:col-span-1">
            <StatCard
              label="Amount due"
              value={formatCurrency(dueTotal)}
              hint={
                due.length ? `${due.length} unpaid invoice${due.length === 1 ? '' : 's'}` : 'All bills paid'
              }
            />
          </div>
        </div>
        <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
          <ListCard
            title="Upcoming appointments"
            href="/portal/appointments"
            action="All appointments"
            empty="No upcoming appointments"
          >
            {upcoming.map((a) => (
              <li key={a.id} className="flex items-center gap-4 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-[13px] tabular-nums">
                    {formatDateTime(a.scheduledAt)}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {a.doctor.user.fullName} · {a.department.name}
                  </p>
                </div>
                <StatusBadge status={a.status} />
              </li>
            ))}
          </ListCard>
          <ListCard
            title="Latest lab reports"
            href="/portal/records"
            action="Health records"
            empty="No approved reports yet"
          >
            {labs.map((o) => (
              <li key={o.id} className="flex items-center gap-4 px-5 py-3">
                <FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                <p className="min-w-0 flex-1 truncate text-sm">
                  {o.items.map((i) => i.labTest.name).join(', ')}
                </p>
                {o.items.some((i) => i.isAbnormal) && <Badge variant="destructive">Abnormal</Badge>}
                <Button size="sm" variant="outline" asChild>
                  <a href={`/api/lab-orders/${o.id}/report`} target="_blank" rel="noreferrer">
                    PDF
                  </a>
                </Button>
              </li>
            ))}
          </ListCard>
        </div>
      </div>
    </FadeIn>
  );
}

function ListCard({
  title,
  href,
  action,
  empty,
  children,
}: {
  title: string;
  href: string;
  action: string;
  empty: string;
  children: ReactNode[];
}) {
  return (
    <Card className="flex flex-col">
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle>{title}</CardTitle>
        <Link
          href={href}
          aria-label={action}
          className="-mr-1 flex shrink-0 items-center gap-1.5 rounded-md px-1 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
        >
          <span className="max-sm:hidden">{action}</span>
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </CardHeader>
      {children.length ? (
        <ul className="divide-y border-t">{children}</ul>
      ) : (
        <p className="border-t px-5 py-10 text-center text-sm text-muted-foreground">{empty}</p>
      )}
    </Card>
  );
}
