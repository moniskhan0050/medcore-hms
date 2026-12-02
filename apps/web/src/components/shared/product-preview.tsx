import { BedDouble, CalendarDays, FlaskConical, LayoutDashboard, Pill, Receipt, Search, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { LogoMark } from './logo';

const NAV = [
  [LayoutDashboard, 'Overview'],
  [CalendarDays, 'Appointments'],
  [Users, 'Patients'],
  [FlaskConical, 'Laboratory'],
  [Pill, 'Pharmacy'],
  [BedDouble, 'Wards & beds'],
  [Receipt, 'Billing'],
] as const;

const ROWS = [
  ['09:30', 'Arnav Bose', 'Cardiology', 'Completed', 'bg-success/10 text-success'],
  ['10:30', 'Kabir Singh', 'Cardiology', 'In Progress', 'bg-warning/10 text-warning'],
  ['11:00', 'Diya Patel', 'General Medicine', 'Confirmed', 'bg-accent text-accent-foreground'],
  ['11:30', 'Kiara Shetty', 'Orthopaedics', 'Confirmed', 'bg-accent text-accent-foreground'],
  ['12:00', 'Riya Chatterjee', 'Dermatology', 'Pending', 'bg-secondary text-muted-foreground'],
] as const;

/** Static, sample-data rendering of the staff dashboard, used as product imagery on public pages. */
export function ProductPreview({ className }: { className?: string }) {
  return (
    <div className={cn('pointer-events-none select-none overflow-hidden rounded-xl border bg-background text-left shadow-frame', className)} aria-hidden>
      <div className="flex h-11 items-center gap-3 border-b bg-card px-4">
        <LogoMark className="h-6 w-6" />
        <span className="text-[13px] font-medium">CityCare Multispeciality</span>
        <span className="ml-6 hidden h-7 w-64 items-center gap-2 rounded-md bg-muted px-2.5 text-xs text-muted-foreground md:flex">
          <Search className="h-3.5 w-3.5" /> Search patients, doctors…
        </span>
        <span className="ml-auto flex h-7 w-7 items-center justify-center rounded-full border bg-muted text-[10px] font-medium text-foreground">AR</span>
      </div>
      <div className="flex">
        <div className="hidden w-44 shrink-0 space-y-0.5 border-r bg-card p-2.5 md:block">
          {NAV.map(([Icon, label], i) => (
            <div key={label} className={cn('flex h-7 items-center gap-2 rounded-md px-2 text-xs font-medium', i === 0 ? 'bg-accent text-accent-foreground' : 'text-muted-foreground')}>
              <Icon className={cn('h-3.5 w-3.5', i === 0 && 'text-primary')} /> {label}
            </div>
          ))}
        </div>
        <div className="min-w-0 flex-1 space-y-3.5 p-4 md:p-5">
          <div>
            <p className="text-base font-medium">Overview</p>
            <p className="text-[11px] text-muted-foreground">Tuesday, 18 November · Hospital Admin</p>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {[
              ['Appointments today', '26', '8 doctors on staff'],
              ['Revenue this month', '₹81,367', 'Month to date'],
              ['Bed occupancy', '75%', '9 of 12 beds'],
            ].map(([label, value, hint]) => (
              <div key={label} className="rounded-lg border bg-card p-3 shadow-card">
                <p className="truncate text-[10.5px] font-medium text-muted-foreground">{label}</p>
                <p className="mt-1.5 text-lg font-medium leading-none tabular-nums">{value}</p>
                <p className="mt-1.5 truncate text-[10px] text-muted-foreground">{hint}</p>
              </div>
            ))}
          </div>
          <div className="grid gap-2.5 md:grid-cols-[1.25fr_1fr]">
            <div className="hidden rounded-lg border bg-card p-3 shadow-card md:block">
              <div className="flex items-baseline justify-between">
                <p className="text-xs font-medium">Revenue</p>
                <p className="text-xs font-medium tabular-nums">₹81,367</p>
              </div>
              <svg viewBox="0 0 300 120" className="mt-2 h-28 w-full" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="pp-rev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.16" />
                    <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0" />
                  </linearGradient>
                </defs>
                {[30, 60, 90].map((y) => (
                  <line key={y} x1="0" x2="300" y1={y} y2={y} stroke="hsl(var(--border))" strokeWidth="1" />
                ))}
                <path d="M0 88 C20 70 32 52 48 58 S78 96 96 92 S124 40 144 34 S170 62 186 60 S212 22 228 18 S256 52 270 60 S292 74 300 76 L300 120 L0 120Z" fill="url(#pp-rev)" />
                <path d="M0 88 C20 70 32 52 48 58 S78 96 96 92 S124 40 144 34 S170 62 186 60 S212 22 228 18 S256 52 270 60 S292 74 300 76" fill="none" stroke="hsl(var(--primary))" strokeWidth="2" vectorEffect="non-scaling-stroke" />
              </svg>
            </div>
            <div className="overflow-hidden rounded-lg border bg-card shadow-card">
              <p className="border-b px-3 py-2 text-xs font-medium">Today&apos;s appointments</p>
              {ROWS.map(([time, name, dept, status, tone]) => (
                <div key={name} className="flex items-center gap-2.5 border-b px-3 py-2 last:border-0">
                  <span className="w-8 font-mono text-[10.5px] tabular-nums text-muted-foreground">{time}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[11.5px] font-medium">{name}</span>
                    <span className="block truncate text-[10px] text-muted-foreground">{dept}</span>
                  </span>
                  <span className={cn('flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium', tone)}>
                    <span className="size-1 rounded-full bg-current" />
                    {status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
