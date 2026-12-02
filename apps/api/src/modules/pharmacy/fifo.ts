import { FREQUENCY_PER_DAY, type DosageFrequency } from '@medcore/types';

export interface BatchStock {
  id: string;
  quantity: number;
  mfgDate: Date;
  expiryDate: Date;
  createdAt: Date;
}

export interface Allocation {
  batchId: string;
  take: number;
}

export const unitsNeeded = (frequency: DosageFrequency, durationDays: number) => FREQUENCY_PER_DAY[frequency] * durationDays;

/**
 * Strict FIFO: consume the oldest (by manufacture date, then receipt) batches first,
 * skipping empty and expired ones. Returns null when non-expired stock is insufficient.
 */
export function allocateFifo(batches: BatchStock[], needed: number, now: Date): Allocation[] | null {
  const usable = batches
    .filter((b) => b.quantity > 0 && b.expiryDate.getTime() > now.getTime())
    .sort((a, b) => a.mfgDate.getTime() - b.mfgDate.getTime() || a.createdAt.getTime() - b.createdAt.getTime());
  const out: Allocation[] = [];
  let remaining = needed;
  for (const b of usable) {
    if (remaining <= 0) break;
    const take = Math.min(b.quantity, remaining);
    out.push({ batchId: b.id, take });
    remaining -= take;
  }
  return remaining > 0 ? null : out;
}
