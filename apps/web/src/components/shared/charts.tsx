'use client';

import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fillDailySeries, formatCurrency } from '@/lib/utils';

const ACCENT = 'hsl(var(--primary))';
const axis = {
  axisLine: false,
  tickLine: false,
  tick: { fill: 'hsl(var(--muted-foreground))', fontSize: 11, style: { fontFamily: 'var(--font-mono)' } },
} as const;
const tooltip = {
  contentStyle: {
    borderRadius: 10,
    border: '1px solid hsl(var(--border))',
    background: 'hsl(var(--popover))',
    boxShadow: '0 12px 32px -8px hsl(var(--shadow-color) / 0.16)',
    fontSize: 12,
    padding: '8px 12px',
  },
  labelStyle: { color: 'hsl(var(--muted-foreground))', marginBottom: 2 },
  itemStyle: { color: 'hsl(var(--foreground))', fontWeight: 500, fontFamily: 'var(--font-mono)' },
} as const;
const kRupees = (v: number) => `₹${Math.round(v / 1000)}k`;
const dayLabel = (d: string) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${d.slice(0, 10)}T00:00:00Z`));

const weekdayLabel = (d: string) => new Intl.DateTimeFormat('en-IN', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
const monthLabel = (m: string) => new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'UTC' }).format(new Date(`${m}-01T00:00:00Z`));
const monthYearLabel = (m: string) => new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${m}-01T00:00:00Z`));

/** Single-series count bars: no legend (the card title names the series), hover tooltip per bar. */
function CountBars<K extends string>({
  data,
  xKey,
  tick,
  tip,
  name,
  label,
}: {
  data: ({ count: number } & Record<K, string>)[];
  xKey: K;
  tick: (v: string) => string;
  tip: (v: string) => string;
  name: string;
  label: string;
}) {
  return (
    <div className="h-56 w-full" role="img" aria-label={`${label}: ${data.map((d) => `${tip(d[xKey])} ${d.count}`).join(', ')}`}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ left: 0, right: 4, top: 8, bottom: 0 }} barCategoryGap="30%">
          <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
          <XAxis dataKey={xKey} tickFormatter={tick} {...axis} dy={6} />
          <YAxis allowDecimals={false} width={32} {...axis} />
          <Tooltip labelFormatter={(v) => tip(String(v))} formatter={(v) => [Number(v), name]} cursor={{ fill: 'hsl(var(--muted))' }} {...tooltip} />
          <Bar dataKey="count" fill={ACCENT} radius={[4, 4, 0, 0]} maxBarSize={36} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function AppointmentVolumeChart({ data }: { data: { date: string; count: number }[] }) {
  return <CountBars data={data} xKey="date" tick={weekdayLabel} tip={dayLabel} name="Appointments" label="Appointments per day, last 7 days" />;
}

export function PatientGrowthChart({ data }: { data: { month: string; count: number }[] }) {
  return <CountBars data={data} xKey="month" tick={monthLabel} tip={monthYearLabel} name="New patients" label="New patient registrations per month" />;
}

/** The dashboard's one main chart: daily collections, gap-filled so the time axis stays honest. */
export function RevenueChart({ data }: { data: { date: string; total: number }[] }) {
  const series = fillDailySeries(data);
  return (
    <div className="h-72 w-full" role="img" aria-label="Daily revenue chart">
      <ResponsiveContainer>
        <AreaChart data={series} margin={{ left: 0, right: 4, top: 8, bottom: 0 }}>
          <defs>
            <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={ACCENT} stopOpacity={0.14} />
              <stop offset="100%" stopColor={ACCENT} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
          <XAxis dataKey="date" tickFormatter={dayLabel} {...axis} minTickGap={28} dy={6} />
          <YAxis tickFormatter={kRupees} width={44} {...axis} />
          <Tooltip labelFormatter={(d) => dayLabel(String(d))} formatter={(v) => [formatCurrency(Number(v)), 'Revenue']} cursor={{ stroke: 'hsl(var(--input))' }} {...tooltip} />
          <Area type="monotone" dataKey="total" stroke={ACCENT} fill="url(#rev)" strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: 'hsl(var(--card))' }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
