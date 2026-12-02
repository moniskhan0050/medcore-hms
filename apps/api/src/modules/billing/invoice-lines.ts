import { Prisma, type InvoiceDepartment } from '@prisma/client';

export interface LineInput {
  department: InvoiceDepartment;
  description: string;
  quantity: number;
  unitPrice: Prisma.Decimal.Value;
}

export interface InvoiceLine {
  department: InvoiceDepartment;
  description: string;
  quantity: number;
  unitPrice: Prisma.Decimal;
  lineTotal: Prisma.Decimal;
}

/** Exact decimal arithmetic (never floats) so every line total is quantity × unit price to the paisa. */
export function buildLines(inputs: LineInput[]): InvoiceLine[] {
  return inputs.map((l) => {
    if (!Number.isInteger(l.quantity) || l.quantity < 1) throw new Error(`Invalid quantity for ${l.description}`);
    const unitPrice = new Prisma.Decimal(l.unitPrice).toDecimalPlaces(2);
    if (unitPrice.isNegative()) throw new Error(`Negative price for ${l.description}`);
    return { ...l, unitPrice, lineTotal: unitPrice.mul(l.quantity).toDecimalPlaces(2) };
  });
}

export function sumLines(lines: Pick<InvoiceLine, 'lineTotal'>[]): Prisma.Decimal {
  return lines.reduce((sum, l) => sum.add(l.lineTotal), new Prisma.Decimal(0)).toDecimalPlaces(2);
}

/** Minor currency units (paise/cents) for payment gateways. */
export const toMinorUnits = (amount: Prisma.Decimal.Value) => new Prisma.Decimal(amount).mul(100).toDecimalPlaces(0).toNumber();
