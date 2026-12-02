'use client';

import type {
  AppointmentDto,
  AuthUser,
  KpiReport,
  LabOrderDto,
  MedicineBatchDto,
  MedicineDto,
  PrescriptionDto,
  RevenueReport,
} from '@medcore/types';
import { ArrowRight, FileText, Search } from 'lucide-react';
import Form from 'next/form';
import Link from 'next/link';
import { Fragment, type ReactNode } from 'react';
import { AppointmentVolumeChart, PatientGrowthChart, RevenueChart } from '@/components/shared/charts';
import { Input } from '@/components/ui/input';
import { StatCard } from '@/components/shared/stat-card';
import { StatusBadge } from '@/components/shared/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { cn, dateInHospital, formatDateTime, formatRupees, formatShortDate, formatTime, titleCase, todayInHospital } from '@/lib/utils';
import { ExpiringStock } from './pharmacy';

export interface DashboardData {
  kpis?: KpiReport;
  revenue?: RevenueReport;
  today?: AppointmentDto[];
  labQueue?: LabOrderDto[];
  expiring?: MedicineBatchDto[];
  pendingRx?: PrescriptionDto[];
  /** Doctor only: next confirmed visits, recent approved lab results, and orders still in the lab. */
  upcoming?: AppointmentDto[];
  labResults?: LabOrderDto[];
  labPending?: number;
  /** Doctor only: visits for the follow-up calendar and the latest prescriptions written. */
  followUps?: AppointmentDto[];
  recentRx?: PrescriptionDto[];
  /** Medicines below their reorder level (pharmacist / admin). */
  lowStock?: MedicineDto[];
}

const inactive = (a: AppointmentDto) => a.status === 'CANCELLED' || a.status === 'NO_SHOW';
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

export function RoleDashboard({ user, data }: { user: AuthUser; data: DashboardData }) {
  const { kpis, revenue } = data;
  const doctor = user.role === 'DOCTOR';
  const today = doctor ? undefined : data.today;
  const todayBesideRevenue = !!(revenue && today);
  // Without KPIs (pharmacist) the low-stock list joins the work queues instead of the admin row.
  const lowStockQueue = !kpis && data.lowStock;
  const queues = [!todayBesideRevenue && today, data.labQueue, data.pendingRx, data.expiring, lowStockQueue].filter(
    Boolean,
  ).length;

  return (
    <div className="space-y-6">
      {doctor && <DoctorOverview user={user} data={data} />}

      {kpis && (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4 [&>*]:min-w-0">
          <StatCard
            label="Patients today"
            value={kpis.patientsToday}
            hint={`${plural(kpis.appointmentsToday, 'appointment')} · ${kpis.patients} registered${user.role === 'SUPER_ADMIN' ? ` in ${kpis.hospitals} hospitals` : ''}`}
          />
          <StatCard
            label="Revenue today"
            value={formatRupees(kpis.revenueToday)}
            hint={`${formatRupees(kpis.revenueThisMonth)} this month`}
          />
          <StatCard
            label="Occupied beds"
            value={`${kpis.occupiedBeds} / ${kpis.totalBeds}`}
            hint={`${kpis.bedOccupancyPct}% of ward and ICU beds`}
          />
          <StatCard
            label="Active doctors"
            value={kpis.activeDoctors}
            hint={`Scheduled today, of ${kpis.doctors} on staff`}
          />
        </div>
      )}

      {revenue && (
        <div className="grid gap-6 xl:grid-cols-5 [&>*]:min-w-0">
          <Card className="xl:col-span-3">
            <CardHeader className="flex-row items-start justify-between space-y-0">
              <div>
                <CardTitle>Revenue</CardTitle>
                <p className="mt-1 text-[13px] text-muted-foreground">Daily collections, last 30 days</p>
              </div>
              <p className="text-xl font-medium tabular-nums">{formatRupees(revenue.total)}</p>
            </CardHeader>
            <div className="px-3 pb-4">
              <RevenueChart data={revenue.daily} />
            </div>
          </Card>
          {todayBesideRevenue ? (
            <TodayCard user={user} rows={today!} className="xl:col-span-2" />
          ) : (
            <DepartmentCard data={revenue.byDepartment} className="xl:col-span-2" />
          )}
        </div>
      )}

      {kpis && (
        <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
          <ChartCard
            title="Appointment volume"
            subtitle={`Last 7 days, ${plural(kpis.appointmentsLast7Days.reduce((s, d) => s + d.count, 0), 'appointment')}`}
          >
            <AppointmentVolumeChart data={kpis.appointmentsLast7Days} />
          </ChartCard>
          <ChartCard
            title="Patient growth"
            subtitle={`New registrations per month, ${kpis.patientGrowth.reduce((s, d) => s + d.count, 0)} in 6 months`}
          >
            <PatientGrowthChart data={kpis.patientGrowth} />
          </ChartCard>
        </div>
      )}

      {kpis && (
        <div className="grid gap-6 lg:grid-cols-3 [&>*]:min-w-0">
          <OccupancyCard data={kpis.departmentOccupancy} />
          {data.lowStock && <LowStockCard rows={data.lowStock} total={kpis.lowStockMedicines} />}
          <ActivityCard rows={kpis.recentActivity} className={data.lowStock ? undefined : 'lg:col-span-2'} />
        </div>
      )}

      {kpis && (
        <div
          className={cn('grid gap-6 [&>*]:min-w-0', todayBesideRevenue ? 'lg:grid-cols-3' : 'lg:grid-cols-2')}
        >
          {todayBesideRevenue && revenue && <DepartmentCard data={revenue.byDepartment} />}
          {!!kpis.appointmentsByStatus.length && <StatusCard data={kpis.appointmentsByStatus} />}
          <Card>
            <CardHeader>
              <CardTitle>At a glance</CardTitle>
            </CardHeader>
            <div className="divide-y border-t text-sm">
              {user.role === 'SUPER_ADMIN' && (
                <Glance label="Hospitals on the platform" value={kpis.hospitals} />
              )}
              <Glance label="Pending lab orders" value={kpis.pendingLabOrders} href="/dashboard/lab" />
              <Glance
                label="Low-stock medicines"
                value={kpis.lowStockMedicines}
                alert={kpis.lowStockMedicines > 0}
                href="/dashboard/pharmacy"
              />
              <Glance label="Beds free" value={kpis.totalBeds - kpis.occupiedBeds} href="/dashboard/rooms" />
            </div>
          </Card>
        </div>
      )}

      {queues > 0 && (
        <div className={cn('grid gap-6 [&>*]:min-w-0', queues > 1 && 'lg:grid-cols-2')}>
          {today && !todayBesideRevenue && <TodayCard user={user} rows={today} />}
          {data.labQueue && (
            <QueueCard
              title="Lab work queue"
              count={data.labQueue.length}
              action={{ href: '/dashboard/lab', label: 'Open lab' }}
              empty="The lab queue is clear"
            >
              {data.labQueue.map((o) => (
                <Row
                  key={o.id}
                  lead={plural(o.items.length, 'test')}
                  title={o.medicalRecord?.patient.user.fullName ?? 'Patient'}
                  meta={o.items.map((i) => i.labTest.name).join(', ')}
                  trail={<StatusBadge status={o.status} />}
                />
              ))}
            </QueueCard>
          )}
          {data.pendingRx && (
            <QueueCard
              title="Prescriptions to dispense"
              count={data.pendingRx.length}
              action={{ href: '/dashboard/prescriptions', label: 'Dispense' }}
              empty="Nothing waiting to be dispensed"
            >
              {data.pendingRx.map((r) => (
                <Row
                  key={r.id}
                  lead={plural(r.items.length, 'item')}
                  title={r.medicalRecord?.patient.user.fullName ?? 'Patient'}
                  meta={r.items.map((i) => i.medicine.name).join(', ')}
                />
              ))}
            </QueueCard>
          )}
          {data.expiring && <ExpiringStock batches={data.expiring} />}
          {lowStockQueue && <LowStockCard rows={lowStockQueue} total={lowStockQueue.length} />}
        </div>
      )}
    </div>
  );
}

function DoctorOverview({ user, data }: { user: AuthUser; data: DashboardData }) {
  const today = data.today ?? [];
  const upcoming = data.upcoming ?? [];
  const results = data.labResults ?? [];
  const abnormal = results.filter((o) => o.items.some((i) => i.isAbnormal)).length;
  return (
    <>
      <Form action="/dashboard/search" role="search" className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input type="hidden" name="type" value="patients" />
        <Input name="q" required minLength={2} maxLength={100} aria-label="Find a patient" placeholder="Find a patient by name, phone or email" className="pl-9" />
      </Form>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 [&>*]:min-w-0">
        <StatCard
          label="Patients today"
          value={today.filter((a) => !inactive(a)).length}
          hint={`${today.filter((a) => a.status === 'COMPLETED').length} seen so far`}
        />
        <StatCard
          label="Upcoming visits"
          value={upcoming.length}
          hint={upcoming[0] ? `Next ${formatDateTime(upcoming[0].scheduledAt)}` : 'Nothing booked'}
        />
        <div className="col-span-2 lg:col-span-1">
          <StatCard
            label="Abnormal results"
            value={abnormal}
            hint={`${plural(data.labPending ?? 0, 'order')} still in the lab`}
            alert={abnormal > 0}
          />
        </div>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-2 [&>*]:min-w-0">
        <div className="space-y-6">
          <TodayCard user={user} rows={today} />
          <QueueCard
            title="Up next"
            count={upcoming.length}
            action={{ href: '/dashboard/appointments', label: 'All visits' }}
            empty="No confirmed visits coming up"
          >
            {upcoming.map((a) => (
              <Row
                key={a.id}
                lead={<time dateTime={a.scheduledAt}>{formatShortDate(a.scheduledAt)}</time>}
                title={a.patient.user.fullName}
                meta={`${formatTime(a.scheduledAt)} · ${a.notes || a.department.name}`}
                trail={<StatusBadge status={a.status} />}
              />
            ))}
          </QueueCard>
        </div>
        <div className="space-y-6">
        <FollowUpCalendar visits={data.followUps ?? []} />
        <QueueCard
          title="Lab results to review"
          count={results.length}
          action={{ href: '/dashboard/lab', label: 'Open lab' }}
          empty="No approved results yet"
        >
          {results.map((o) => (
            <Row
              key={o.id}
              lead={plural(o.items.length, 'test')}
              title={o.medicalRecord?.patient.user.fullName ?? 'Patient'}
              wrapMeta
              meta={[...o.items]
                .sort((a, b) => Number(b.isAbnormal) - Number(a.isAbnormal))
                .map((i, n) => (
                  <Fragment key={i.id}>
                    {n > 0 && <span className="max-sm:hidden"> · </span>}
                    <span className={cn('max-sm:block sm:whitespace-nowrap', i.isAbnormal && 'text-destructive')}>
                      {i.labTest.name}
                      {i.resultValue && ' '}
                      {i.resultValue && (
                        <span className={cn('whitespace-nowrap font-mono', i.isAbnormal && 'font-medium')}>
                          {i.resultValue} {i.labTest.unit ?? ''}
                        </span>
                      )}
                    </span>
                  </Fragment>
                ))}
              trail={
                <>
                  {o.items.some((i) => i.isAbnormal) && <Badge variant="destructive">Abnormal</Badge>}
                  <Button size="sm" variant="outline" className="max-sm:w-8 max-sm:px-0" asChild>
                    <a
                      href={`/api/lab-orders/${o.id}/report`}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="Open report"
                    >
                      <FileText /> <span className="max-sm:hidden">Report</span>
                    </a>
                  </Button>
                </>
              }
            />
          ))}
        </QueueCard>
        <QueueCard
          title="Recent prescriptions"
          count={data.recentRx?.length ?? 0}
          action={{ href: '/dashboard/prescriptions', label: 'All prescriptions' }}
          empty="No prescriptions written yet"
        >
          {(data.recentRx ?? []).map((r) => (
            <Row
              key={r.id}
              lead={<time dateTime={r.createdAt}>{formatShortDate(r.createdAt)}</time>}
              title={r.medicalRecord?.patient.user.fullName ?? 'Patient'}
              meta={r.items.map((i) => `${i.medicine.name} ${i.dosage} ${i.frequency}`).join(', ')}
              trail={
                <>
                  <span className="text-xs text-muted-foreground max-sm:hidden">{r.isDispensed ? 'Dispensed' : 'Not dispensed'}</span>
                  <Button size="sm" variant="outline" className="max-sm:w-8 max-sm:px-0" asChild>
                    <a href={`/api/prescriptions/${r.id}/pdf`} target="_blank" rel="noreferrer" aria-label="Open prescription PDF">
                      <FileText /> <span className="max-sm:hidden">PDF</span>
                    </a>
                  </Button>
                </>
              }
            />
          ))}
        </QueueCard>
        </div>
      </div>
    </>
  );
}

function TodayCard({
  user,
  rows,
  className,
}: {
  user: AuthUser;
  rows: AppointmentDto[];
  className?: string;
}) {
  const doctor = user.role === 'DOCTOR';
  const active = rows.filter((a) => !inactive(a));
  const closed = rows.filter(inactive);
  return (
    <QueueCard
      className={className}
      title={doctor ? 'My patients today' : "Today's appointments"}
      count={active.length}
      action={{ href: '/dashboard/appointments', label: 'Open schedule' }}
      empty="No appointments booked for today"
      showEmpty={!rows.length}
    >
      {!active.length && (
        <li className="px-5 py-6 text-center text-sm text-muted-foreground">No active visits today</li>
      )}
      {[...active, ...closed].map((a, i) => (
        <Fragment key={a.id}>
          {i === active.length && (
            <li className="bg-muted/40 px-5 py-1.5 text-xs text-muted-foreground">Cancelled or no-show</li>
          )}
          <Row
            lead={<time dateTime={a.scheduledAt}>{formatTime(a.scheduledAt)}</time>}
            title={a.patient.user.fullName}
            meta={
              doctor
                ? `${a.isEmergency ? 'Emergency · ' : ''}${a.notes || a.department.name}`
                : `${a.doctor.user.fullName} · ${a.department.name}`
            }
            trail={
              <>
                <StatusBadge status={a.status} />
                {doctor && ['IN_PROGRESS', 'COMPLETED'].includes(a.status) && (
                  <Button size="sm" variant="outline" asChild>
                    <Link href={`/dashboard/encounter/${a.id}`}>Open</Link>
                  </Button>
                )}
              </>
            }
          />
        </Fragment>
      ))}
    </QueueCard>
  );
}

/** Ranked list with thin bars: the leader carries the accent, the rest stay neutral. */
function DepartmentCard({ data, className }: { data: RevenueReport['byDepartment']; className?: string }) {
  const rows = data
    .map((d) => ({ name: titleCase(d.department), total: Number(d.total) }))
    .sort((a, b) => b.total - a.total);
  const max = rows[0]?.total || 1;
  const sum = rows.reduce((s, r) => s + r.total, 0);
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Revenue by department</CardTitle>
        <p className="text-[13px] text-muted-foreground">Last 30 days</p>
      </CardHeader>
      {rows.length ? (
        <ul className="space-y-4 px-5 pb-5">
          {rows.map((r, i) => (
            <li key={r.name}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="truncate">{r.name}</span>
                <span className="shrink-0 font-mono text-[13px] tabular-nums">
                  {formatRupees(r.total)} <span className="text-muted-foreground">{pct(r.total, sum)}%</span>
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                <div
                  className={cn('h-full rounded-full', i === 0 ? 'bg-primary' : 'bg-foreground/20')}
                  style={{ width: `${(r.total / max) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="border-t px-5 py-10 text-center text-sm text-muted-foreground">
          No collections in this period
        </p>
      )}
    </Card>
  );
}

/** Same meaning as the status pills. */
const STATUS_FILL: Record<string, string> = {
  COMPLETED: 'bg-success',
  CONFIRMED: 'bg-primary',
  PENDING: 'bg-warning',
  IN_PROGRESS: 'bg-chart-4',
  CANCELLED: 'bg-destructive',
  NO_SHOW: 'bg-muted-foreground',
};

/** One stacked bar for the share, a legend list for the counts. */
function StatusCard({ data }: { data: KpiReport['appointmentsByStatus'] }) {
  const rows = [...data].sort((a, b) => b.count - a.count);
  const total = rows.reduce((s, r) => s + r.count, 0);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Appointments by status</CardTitle>
        <p className="text-[13px] text-muted-foreground">Last 30 days, {plural(total, 'visit')}</p>
      </CardHeader>
      <div className="px-5 pb-5">
        <div className="flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden>
          {rows.map((r) => (
            <span
              key={r.status}
              className={STATUS_FILL[r.status] ?? 'bg-foreground/30'}
              style={{ width: `${pct(r.count, total)}%` }}
            />
          ))}
        </div>
        <ul className="mt-5 space-y-3 text-sm">
          {rows.map((r) => (
            <li key={r.status} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <span
                  className={cn('size-2 shrink-0 rounded-full', STATUS_FILL[r.status] ?? 'bg-foreground/30')}
                  aria-hidden
                />
                {titleCase(r.status)}
              </span>
              <span className="font-mono text-[13px] tabular-nums">
                {r.count} <span className="text-muted-foreground">{pct(r.count, total)}%</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

function QueueCard({
  title,
  count,
  action,
  empty,
  showEmpty = !count,
  className,
  children,
}: {
  title: string;
  count: number;
  action?: { href: string; label: string };
  empty: string;
  showEmpty?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card className={cn('flex flex-col', className)}>
      <CardHeader className="flex-row items-center justify-between gap-3 space-y-0">
        <CardTitle className="flex min-w-0 items-baseline gap-2">
          <span className="truncate">{title}</span>
          <span className="font-mono text-[13px] font-normal tabular-nums text-muted-foreground">
            {count}
          </span>
        </CardTitle>
        {action && (
          <Link
            href={action.href}
            aria-label={action.label}
            className="-mr-1 flex shrink-0 items-center gap-1.5 rounded-md px-1 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
          >
            <span className="max-sm:hidden">{action.label}</span>
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        )}
      </CardHeader>
      {showEmpty ? (
        <p className="border-t px-5 py-10 text-center text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="flex-1 divide-y border-t">{children}</ul>
      )}
    </Card>
  );
}

function Row({
  lead,
  title,
  meta,
  wrapMeta,
  trail,
}: {
  lead: ReactNode;
  title: string;
  meta: ReactNode;
  /** Let the meta line wrap in full when it carries values that must not be cut, such as lab results. */
  wrapMeta?: boolean;
  trail?: ReactNode;
}) {
  return (
    <li className="flex items-center gap-4 px-5 py-3 transition-colors hover:bg-muted/40">
      <span className="w-[4.5rem] shrink-0 whitespace-nowrap font-mono text-[13px] tabular-nums text-muted-foreground">
        {lead}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{title}</p>
        <p className={cn('text-xs text-muted-foreground', wrapMeta ? 'leading-snug' : 'truncate')}>{meta}</p>
      </div>
      {trail && <div className="flex shrink-0 items-center gap-2">{trail}</div>}
    </li>
  );
}

function ChartCard({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <p className="text-[13px] text-muted-foreground">{subtitle}</p>
      </CardHeader>
      <div className="px-3 pb-4">{children}</div>
    </Card>
  );
}

/** Heat map: one cell per department, one hue from light (empty) to dark (full); every cell also carries its number. */
function OccupancyCard({ data }: { data: KpiReport['departmentOccupancy'] }) {
  const shade = (p: number) => `hsl(var(--primary) / ${(0.06 + (p / 100) * 0.5).toFixed(2)})`;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Department occupancy</CardTitle>
        <p className="text-[13px] text-muted-foreground">Ward and ICU beds in use, by department</p>
      </CardHeader>
      {data.length ? (
        <div className="px-5 pb-5">
          <ul className="grid grid-cols-2 gap-1.5">
            {data.map((d) => {
              const p = pct(d.occupied, d.total);
              return (
                <li
                  key={d.department}
                  title={`${d.department}: ${d.occupied} of ${d.total} beds occupied`}
                  className="rounded-md p-2.5"
                  style={{ backgroundColor: shade(p) }}
                >
                  <p className="truncate text-[13px] font-medium">{d.department}</p>
                  <p className="font-mono text-xs tabular-nums text-foreground/80">
                    {p}% · {d.occupied}/{d.total}
                  </p>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex items-center gap-2 font-mono text-[11px] text-muted-foreground" aria-hidden>
            0%
            <span className="h-1.5 flex-1 rounded-full" style={{ background: `linear-gradient(to right, ${shade(0)}, ${shade(100)})` }} />
            100%
          </div>
        </div>
      ) : (
        <p className="border-t px-5 py-10 text-center text-sm text-muted-foreground">No ward or ICU beds set up yet</p>
      )}
    </Card>
  );
}

function LowStockCard({ rows, total }: { rows: MedicineDto[]; total: number }) {
  return (
    <QueueCard
      title="Low stock"
      count={total}
      action={{ href: '/dashboard/pharmacy', label: 'Open pharmacy' }}
      empty="Every medicine is above its reorder level"
    >
      {rows.map((m) => (
        <Row
          key={m.id}
          lead={<span className="text-destructive">{m.stock} left</span>}
          title={m.name}
          meta={`Reorder level ${m.reorderLevel} · ${titleCase(m.form)}`}
        />
      ))}
    </QueueCard>
  );
}

const ACTION_VERB: Record<string, string> = { CREATE: 'Created', UPDATE: 'Updated', DELETE: 'Deleted' };

/** Latest writes from the audit log (every create/update/delete is recorded with user, IP and time). */
function ActivityCard({ rows, className }: { rows: KpiReport['recentActivity']; className?: string }) {
  const today = todayInHospital();
  return (
    <QueueCard className={className} title="Recent activity" count={rows.length} empty="No activity recorded yet">
      {rows.map((a) => (
        <Row
          key={a.id}
          lead={
            <time dateTime={a.createdAt}>
              {dateInHospital(a.createdAt) === today ? formatTime(a.createdAt) : formatShortDate(a.createdAt)}
            </time>
          }
          title={a.user}
          meta={`${ACTION_VERB[a.action] ?? titleCase(a.action)} ${titleCase(a.entityType).toLowerCase()}`}
        />
      ))}
    </QueueCard>
  );
}

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** Mini month view of the doctor's booked visits; a dot marks each day with follow-ups. */
function FollowUpCalendar({ visits }: { visits: AppointmentDto[] }) {
  const today = todayInHospital();
  const [y, m] = today.split('-').map(Number);
  const lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const byDay = new Map<string, AppointmentDto[]>();
  for (const a of visits) if (!inactive(a)) byDay.set(dateInHospital(a.scheduledAt), [...(byDay.get(dateInHospital(a.scheduledAt)) ?? []), a]);
  const monthName = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 1)));
  const thisMonth = [...byDay.keys()].filter((d) => d.startsWith(today.slice(0, 7)) && d >= today);

  return (
    <Card>
      <CardHeader className="flex-row items-baseline justify-between space-y-0">
        <CardTitle>Follow-ups</CardTitle>
        <p className="text-[13px] text-muted-foreground">{monthName}</p>
      </CardHeader>
      <div className="px-5 pb-5">
        <ol className="grid grid-cols-7 gap-1 text-center" aria-label={`Booked visits in ${monthName}`}>
          {WEEKDAYS.map((d, i) => (
            <li key={`h${i}`} className="pb-1 text-[11px] font-medium text-muted-foreground" aria-hidden>
              {d}
            </li>
          ))}
          {Array.from({ length: lead }, (_, i) => (
            <li key={`b${i}`} aria-hidden />
          ))}
          {Array.from({ length: days }, (_, i) => {
            const date = `${today.slice(0, 8)}${String(i + 1).padStart(2, '0')}`;
            const booked = byDay.get(date) ?? [];
            const label = booked.length
              ? `${i + 1}: ${plural(booked.length, 'visit')} — ${booked.map((a) => `${formatTime(a.scheduledAt)} ${a.patient.user.fullName}`).join(', ')}`
              : undefined;
            return (
              <li
                key={date}
                title={label}
                aria-label={label}
                className={cn(
                  'relative flex h-8 items-center justify-center rounded-md font-mono text-xs tabular-nums',
                  date < today && 'text-muted-foreground/60',
                  date === today && 'ring-1 ring-primary',
                  booked.length > 0 && 'bg-primary/10 font-medium text-foreground',
                )}
              >
                {i + 1}
                {booked.length > 0 && <span className="absolute bottom-1 size-1 rounded-full bg-primary" aria-hidden />}
              </li>
            );
          })}
        </ol>
        <p className="mt-3 text-[13px] text-muted-foreground">
          {thisMonth.length
            ? `${plural(thisMonth.reduce((s, d) => s + (byDay.get(d)?.length ?? 0), 0), 'visit')} booked over ${plural(thisMonth.length, 'day')} for the rest of the month`
            : 'No more visits booked this month'}
        </p>
      </div>
    </Card>
  );
}

function Glance({
  label,
  value,
  href,
  alert,
}: {
  label: string;
  value: number;
  href?: string;
  alert?: boolean;
}) {
  const body = (
    <>
      <span className="text-muted-foreground">{label}</span>
      <span
        className={cn(
          'flex items-center gap-1.5 font-mono text-[13px] tabular-nums',
          alert && 'text-destructive',
        )}
      >
        {alert && <span className="size-1.5 rounded-full bg-current" aria-hidden />}
        {value}
      </span>
    </>
  );
  return href ? (
    <Link
      href={href}
      className="flex items-center justify-between px-5 py-3 transition-colors hover:bg-muted/40"
    >
      {body}
    </Link>
  ) : (
    <div className="flex items-center justify-between px-5 py-3">{body}</div>
  );
}
