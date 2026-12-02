const NUM = '(-?\\d+(?:\\.\\d+)?)';
const BETWEEN = new RegExp(`^${NUM}\\s*[-–]\\s*${NUM}$`);
const BELOW = new RegExp(`^(<=?|≤)\\s*${NUM}$`);
const ABOVE = new RegExp(`^(>=?|≥)\\s*${NUM}$`);

/**
 * True when `value` falls outside `range`. Supports "13.0-17.5", "<5.7", "<=200", ">40", ">=60"
 * and qualitative ranges such as "Negative" (case-insensitive exact match).
 */
export function isOutsideRange(value: string, range: string): boolean {
  const v = value.trim();
  const r = range.trim();
  const num = Number.parseFloat(v.replace(/,/g, ''));
  let m: RegExpExecArray | null;
  if ((m = BETWEEN.exec(r))) return Number.isNaN(num) || num < +m[1] || num > +m[2];
  if ((m = BELOW.exec(r))) return Number.isNaN(num) || (m[1] === '<' ? num >= +m[2] : num > +m[2]);
  if ((m = ABOVE.exec(r))) return Number.isNaN(num) || (m[1] === '>' ? num <= +m[2] : num < +m[2]);
  return v.toLowerCase() !== r.toLowerCase();
}

/** Uses the patient's sex-specific range; with unknown sex only values abnormal under both ranges are flagged. */
export function isAbnormal(
  value: string,
  test: { referenceRangeMale: string; referenceRangeFemale: string },
  gender: string | null | undefined,
): boolean {
  if (gender === 'FEMALE') return isOutsideRange(value, test.referenceRangeFemale);
  if (gender === 'MALE') return isOutsideRange(value, test.referenceRangeMale);
  return isOutsideRange(value, test.referenceRangeMale) && isOutsideRange(value, test.referenceRangeFemale);
}
