import { isAbnormal, isOutsideRange } from './reference-range';

describe('reference ranges', () => {
  it.each([
    ['14.2', '13.0-17.5', false],
    ['12.9', '13.0-17.5', true],
    ['17.6', '13.0-17.5', true],
    ['5.6', '<5.7', false],
    ['5.7', '<5.7', true],
    ['200', '<=200', false],
    ['41', '>40', false],
    ['40', '>40', true],
    ['60', '>=60', false],
    ['Negative', 'Negative', false],
    ['positive', 'Negative', true],
    ['n/a', '13.0-17.5', true],
  ])('%s vs %s → abnormal=%s', (value, range, expected) => {
    expect(isOutsideRange(value, range)).toBe(expected);
  });

  const hb = { referenceRangeMale: '13.0-17.5', referenceRangeFemale: '12.0-15.5' };
  it('uses the sex-specific range', () => {
    expect(isAbnormal('12.5', hb, 'MALE')).toBe(true);
    expect(isAbnormal('12.5', hb, 'FEMALE')).toBe(false);
  });
  it('flags unknown sex only when outside both ranges', () => {
    expect(isAbnormal('12.5', hb, null)).toBe(false);
    expect(isAbnormal('11.0', hb, 'OTHER')).toBe(true);
  });
});
