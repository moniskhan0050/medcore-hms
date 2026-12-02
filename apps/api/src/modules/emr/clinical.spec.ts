import { computeBmi, ICD10_CODES, ICD10_RE } from './clinical';
import { STATUS_TRANSITIONS } from '../appointments/appointments.service';

describe('clinical helpers', () => {
  it('computes BMI to one decimal', () => {
    expect(computeBmi(175, 70)).toBe(22.9);
    expect(computeBmi(160, 80)).toBe(31.3);
    expect(computeBmi(undefined, 70)).toBeUndefined();
    expect(computeBmi(0, 70)).toBeUndefined();
  });

  it('validates ICD-10 codes and ships only valid codes', () => {
    expect(ICD10_RE.test('E11.9')).toBe(true);
    expect(ICD10_RE.test('S72.001A')).toBe(true);
    expect(ICD10_RE.test('11.9')).toBe(false);
    for (const c of ICD10_CODES) expect(ICD10_RE.test(c.code)).toBe(true);
  });

  it('only allows the documented appointment lifecycle', () => {
    expect(STATUS_TRANSITIONS.PENDING).toContain('CONFIRMED');
    expect(STATUS_TRANSITIONS.CONFIRMED).toContain('IN_PROGRESS');
    expect(STATUS_TRANSITIONS.IN_PROGRESS).toEqual(['COMPLETED']);
    expect(STATUS_TRANSITIONS.COMPLETED).toEqual([]);
  });
});
