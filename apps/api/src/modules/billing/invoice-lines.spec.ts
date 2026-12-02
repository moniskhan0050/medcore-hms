import { buildLines, sumLines, toMinorUnits } from './invoice-lines';

describe('invoice line arithmetic', () => {
  const lines = buildLines([
    { department: 'CONSULTATION', description: 'Consult', quantity: 1, unitPrice: '500.00' },
    { department: 'LAB', description: 'HbA1c', quantity: 1, unitPrice: 450 },
    { department: 'PHARMACY', description: 'Rx', quantity: 1, unitPrice: '37.50' },
    { department: 'ROOM', description: 'Ward', quantity: 3, unitPrice: '2500.10' },
  ]);

  it('computes each line as quantity × unit price exactly', () => {
    expect(lines.map((l) => l.lineTotal.toFixed(2))).toEqual(['500.00', '450.00', '37.50', '7500.30']);
  });

  it('sums lines without floating-point drift', () => {
    const drift = buildLines(Array.from({ length: 10 }, () => ({ department: 'LAB' as const, description: 'x', quantity: 1, unitPrice: '0.10' })));
    expect(sumLines(drift).toFixed(2)).toBe('1.00');
    expect(sumLines(lines).toFixed(2)).toBe('8487.80');
  });

  it('rejects invalid quantities and negative prices', () => {
    expect(() => buildLines([{ department: 'LAB', description: 'x', quantity: 0, unitPrice: 1 }])).toThrow();
    expect(() => buildLines([{ department: 'LAB', description: 'x', quantity: 1, unitPrice: -1 }])).toThrow();
  });

  it('converts to minor units for gateways', () => {
    expect(toMinorUnits('8487.80')).toBe(848780);
  });
});
