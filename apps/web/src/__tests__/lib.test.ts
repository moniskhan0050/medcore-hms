import { describe, expect, it } from 'vitest';
import { qs } from '@/lib/api';
import { navFor, PORTAL_NAV } from '@/lib/nav';
import { cleanText } from '@/lib/sanitize';
import { cn, fillDailySeries, formatCurrency, formatRupees, initials, titleCase } from '@/lib/utils';

describe('utils', () => {
  it('formats INR currency', () => {
    expect(formatCurrency('1234.5')).toBe('₹1,234.50');
    expect(formatRupees('81367.4')).toBe('₹81,367');
  });
  it('fills missing days in a daily series with zero', () => {
    const out = fillDailySeries([
      { date: '2026-11-07', total: 50 },
      { date: '2026-11-04T00:00:00.000Z', total: 10 },
    ]);
    expect(out.map((d) => d.date)).toEqual(['2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07']);
    expect(out.map((d) => d.total)).toEqual([10, 0, 0, 50]);
    expect(fillDailySeries([])).toEqual([]);
  });
  it('builds initials without the Dr. prefix', () => {
    expect(initials('Dr. Ananya Rao')).toBe('AR');
  });
  it('title-cases enum values', () => {
    expect(titleCase('LAB_TECHNICIAN')).toBe('Lab Technician');
  });
  it('merges tailwind classes', () => {
    const hidden = false;
    expect(cn('p-2', 'p-4', hidden && 'hidden')).toBe('p-4');
  });
  it('builds query strings skipping empty values', () => {
    expect(qs({ page: 1, search: '', status: undefined, q: 'a b' })).toBe('?page=1&q=a+b');
  });
});

describe('role navigation (shared RBAC matrix)', () => {
  const hrefs = (role: Parameters<typeof navFor>[0]) => navFor(role).map((n) => n.href);
  it('shows tenant onboarding only to SUPER_ADMIN', () => {
    expect(hrefs('SUPER_ADMIN')).toContain('/dashboard/hospitals');
    expect(hrefs('HOSPITAL_ADMIN')).not.toContain('/dashboard/hospitals');
  });
  it('keeps pharmacists out of billing and analytics', () => {
    expect(hrefs('PHARMACIST')).toEqual(expect.arrayContaining(['/dashboard/pharmacy', '/dashboard/prescriptions']));
    expect(hrefs('PHARMACIST')).not.toContain('/dashboard/billing');
    expect(hrefs('PHARMACIST')).not.toContain('/dashboard/analytics');
  });
  it('gives accountants billing, insurance and analytics', () => {
    expect(hrefs('ACCOUNTANT')).toEqual(expect.arrayContaining(['/dashboard/billing', '/dashboard/insurance', '/dashboard/analytics']));
  });
  it('has a dedicated patient portal navigation', () => {
    expect(PORTAL_NAV.map((n) => n.href)).toContain('/portal/records');
  });
});

describe('cleanText (DOMPurify)', () => {
  it('strips markup and scripts but keeps text', () => {
    expect(cleanText('<img src=x onerror=alert(1)>Fever <b>3</b> days<script>alert(1)</script>')).toBe('Fever 3 days');
  });
});
