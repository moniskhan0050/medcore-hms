import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

const TZ = process.env.NEXT_PUBLIC_HOSPITAL_TZ ?? 'Asia/Kolkata';

export const formatCurrency = (value: string | number | null | undefined, currency = 'INR') =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 2 }).format(Number(value ?? 0));

/** Whole rupees for aggregates (KPIs, chart totals); exact bills keep paise via formatCurrency. */
export const formatRupees = (value: string | number | null | undefined) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(value ?? 0));

/** Daily series with every calendar day between the first and last point; missing days become 0 so the time axis stays honest. */
export const fillDailySeries = (rows: { date: string; total: number }[]) => {
  if (!rows.length) return [];
  const byDay = new Map(rows.map((r) => [r.date.slice(0, 10), Number(r.total)]));
  const days = [...byDay.keys()].sort();
  const out: { date: string; total: number }[] = [];
  for (let t = Date.parse(`${days[0]}T00:00:00Z`), end = Date.parse(`${days[days.length - 1]}T00:00:00Z`); t <= end; t += 86_400_000) {
    const day = new Date(t).toISOString().slice(0, 10);
    out.push({ date: day, total: byDay.get(day) ?? 0 });
  }
  return out;
};

/** "4 Nov" in the hospital timezone. */
export const formatShortDate = (value: string | Date) => new Intl.DateTimeFormat('en-IN', { timeZone: TZ, day: 'numeric', month: 'short' }).format(new Date(value));

export const formatDate = (value: string | Date | null | undefined) =>
  value ? new Intl.DateTimeFormat('en-IN', { timeZone: TZ, dateStyle: 'medium' }).format(new Date(value)) : '—';

export const formatDateTime = (value: string | Date | null | undefined) =>
  value ? new Intl.DateTimeFormat('en-IN', { timeZone: TZ, dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : '—';

export const formatTime = (value: string | Date) => new Intl.DateTimeFormat('en-IN', { timeZone: TZ, timeStyle: 'short' }).format(new Date(value));

/** Calendar date (YYYY-MM-DD) of an instant in the hospital timezone. */
export const dateInHospital = (value: string | Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(value));

/** Today's calendar date (YYYY-MM-DD) in the hospital timezone. */
export const todayInHospital = (offsetDays = 0) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(Date.now() + offsetDays * 86_400_000));

export const initials = (name: string) =>
  name
    .replace(/^Dr\.?\s+/i, '')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

export const titleCase = (value: string) => value.toLowerCase().replace(/(^|_)(\w)/g, (_, sep, c) => (sep ? ' ' : '') + c.toUpperCase());
