/** Timezone helpers built on Intl so doctor schedules ("09:00") are interpreted in the hospital's zone. */

function partsIn(utcMs: number, tz: string) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const p = Object.fromEntries(fmt.formatToParts(new Date(utcMs)).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, mi: +p.minute, s: +p.second };
}

function offsetMs(utcMs: number, tz: string) {
  const p = partsIn(utcMs, tz);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(utcMs / 1000) * 1000;
}

export function parseDateOnly(date: string): { y: number; m: number; d: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new Error('Date must be YYYY-MM-DD');
  return { y: +match[1], m: +match[2], d: +match[3] };
}

export function toMinutes(hhmm: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  if (!match) throw new Error(`Invalid time ${hhmm}`);
  return +match[1] * 60 + +match[2];
}

/** Wall-clock `date` + `minutes` in `tz` → UTC instant (handles DST by re-checking the offset). */
export function zonedToUtc(date: string, minutes: number, tz: string): Date {
  const { y, m, d } = parseDateOnly(date);
  const guess = Date.UTC(y, m - 1, d, Math.floor(minutes / 60), minutes % 60);
  let result = guess - offsetMs(guess, tz);
  const corrected = guess - offsetMs(result, tz);
  if (corrected !== result) result = corrected;
  return new Date(result);
}

/** Calendar date (YYYY-MM-DD), weekday (0=Sun) and minutes-of-day of an instant in `tz`. */
export function zonedInfo(instant: Date, tz: string) {
  const p = partsIn(instant.getTime(), tz);
  const date = `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
  return { date, weekday: new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay(), minutes: p.h * 60 + p.mi };
}

export function weekdayOf(date: string): number {
  const { y, m, d } = parseDateOnly(date);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export interface AvailabilityWindow {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  slotDurationMin: number;
}

/** All slot intervals a doctor offers on a calendar date. */
export function slotsForDate(date: string, windows: AvailabilityWindow[], tz: string) {
  const weekday = weekdayOf(date);
  const slots: { start: Date; end: Date; durationMin: number }[] = [];
  for (const w of windows.filter((x) => x.dayOfWeek === weekday)) {
    const endMin = toMinutes(w.endTime);
    for (let t = toMinutes(w.startTime); t + w.slotDurationMin <= endMin; t += w.slotDurationMin) {
      slots.push({ start: zonedToUtc(date, t, tz), end: zonedToUtc(date, t + w.slotDurationMin, tz), durationMin: w.slotDurationMin });
    }
  }
  return slots.sort((a, b) => a.start.getTime() - b.start.getTime());
}

/** The availability window containing an instant exactly on a slot boundary, if any. */
export function matchingSlot(instant: Date, windows: AvailabilityWindow[], tz: string) {
  const info = zonedInfo(instant, tz);
  return slotsForDate(info.date, windows, tz).find((s) => s.start.getTime() === instant.getTime()) ?? null;
}
