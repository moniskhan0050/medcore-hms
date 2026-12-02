import { matchingSlot, slotsForDate, weekdayOf, zonedInfo, zonedToUtc } from './time';

const IST = 'Asia/Kolkata';
const windows = [
  { dayOfWeek: 1, startTime: '09:00', endTime: '10:00', slotDurationMin: 30 },
  { dayOfWeek: 1, startTime: '14:00', endTime: '15:00', slotDurationMin: 20 },
];

describe('time helpers', () => {
  it('converts hospital wall-clock time to UTC (IST = UTC+5:30)', () => {
    expect(zonedToUtc('2026-01-05', 9 * 60, IST).toISOString()).toBe('2026-01-05T03:30:00.000Z');
  });

  it('handles DST zones', () => {
    expect(zonedToUtc('2026-07-01', 9 * 60, 'America/New_York').toISOString()).toBe('2026-07-01T13:00:00.000Z');
    expect(zonedToUtc('2026-01-05', 9 * 60, 'America/New_York').toISOString()).toBe('2026-01-05T14:00:00.000Z');
  });

  it('computes weekday of a calendar date', () => {
    expect(weekdayOf('2026-01-05')).toBe(1); // Monday
    expect(weekdayOf('2026-01-04')).toBe(0); // Sunday
  });

  it('generates slots only for the matching weekday', () => {
    const slots = slotsForDate('2026-01-05', windows, IST);
    expect(slots.map((s) => s.durationMin)).toEqual([30, 30, 20, 20, 20]);
    expect(slotsForDate('2026-01-06', windows, IST)).toHaveLength(0);
  });

  it('matches an instant only on a slot boundary', () => {
    expect(matchingSlot(new Date('2026-01-05T03:30:00.000Z'), windows, IST)?.durationMin).toBe(30);
    expect(matchingSlot(new Date('2026-01-05T03:45:00.000Z'), windows, IST)).toBeNull();
    expect(matchingSlot(new Date('2026-01-05T08:50:00.000Z'), windows, IST)?.durationMin).toBe(20);
  });

  it('reports zoned calendar info', () => {
    expect(zonedInfo(new Date('2026-01-04T20:00:00.000Z'), IST)).toEqual({ date: '2026-01-05', weekday: 1, minutes: 90 });
  });
});
