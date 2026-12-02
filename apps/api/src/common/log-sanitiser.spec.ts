import { sanitize } from './log-sanitiser';

describe('log sanitiser', () => {
  it('redacts sensitive keys at any depth without mutating input', () => {
    const input = { email: 'a@b.c', password: 'x', nested: { refreshToken: 't', otp: '123456', keep: 1 }, list: [{ secret: 's' }] };
    const out = sanitize(input) as Record<string, unknown>;
    expect(out).toEqual({
      email: 'a@b.c',
      password: '[REDACTED]',
      nested: { refreshToken: '[REDACTED]', otp: '[REDACTED]', keep: 1 },
      list: [{ secret: '[REDACTED]' }],
    });
    expect(input.password).toBe('x');
  });

  it('scrubs bearer tokens, JWTs and OTP codes inside strings', () => {
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl';
    expect(sanitize(`Authorization: Bearer ${jwt}`)).toBe('Authorization: Bearer [REDACTED]');
    expect(sanitize(`token=${jwt}`)).toBe('token=[JWT]');
    expect(sanitize('your otp: 482913')).toBe('your otp: [REDACTED]');
  });

  it('keeps error messages but drops stacks', () => {
    expect(sanitize(new Error('boom'))).toEqual({ name: 'Error', message: 'boom' });
  });
});
