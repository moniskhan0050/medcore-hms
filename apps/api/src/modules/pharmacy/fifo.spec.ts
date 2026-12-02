import { allocateFifo, unitsNeeded } from './fifo';

const now = new Date('2026-06-01T00:00:00Z');
const d = (iso: string) => new Date(iso);
const batch = (id: string, quantity: number, mfg: string, exp: string) => ({ id, quantity, mfgDate: d(mfg), expiryDate: d(exp), createdAt: d(mfg) });

describe('FIFO allocation', () => {
  const batches = [
    batch('newer', 100, '2026-03-01', '2028-03-01'),
    batch('expired', 500, '2024-01-01', '2026-05-01'),
    batch('oldest', 10, '2025-06-01', '2027-06-01'),
    batch('empty', 0, '2025-01-01', '2027-01-01'),
  ];

  it('takes the oldest non-expired batch first and spills into the next', () => {
    expect(allocateFifo(batches, 25, now)).toEqual([
      { batchId: 'oldest', take: 10 },
      { batchId: 'newer', take: 15 },
    ]);
  });

  it('never touches expired stock and returns null when non-expired stock is short', () => {
    expect(allocateFifo(batches, 111, now)).toBeNull();
    expect(allocateFifo([batch('expired', 500, '2024-01-01', '2026-05-01')], 1, now)).toBeNull();
  });

  it('treats a batch expiring exactly now as expired', () => {
    expect(allocateFifo([batch('edge', 5, '2025-01-01', '2026-06-01T00:00:00Z')], 1, now)).toBeNull();
  });

  it('computes units from frequency × days', () => {
    expect(unitsNeeded('TDS', 5)).toBe(15);
    expect(unitsNeeded('OD', 7)).toBe(7);
    expect(unitsNeeded('QID', 2)).toBe(8);
  });
});
