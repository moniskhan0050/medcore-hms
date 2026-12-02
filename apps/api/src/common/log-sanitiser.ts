import { ConsoleLogger } from '@nestjs/common';

const SENSITIVE_KEY = /pass(word)?|token|otp|secret|authorization|cookie|signature|cvv|card(number)?|^code$/i;
const JWT = /eyJ[\w-]+\.[\w-]+\.[\w-]+/g;
const BEARER = /Bearer\s+[\w.~+/-]+=*/gi;
const SIX_DIGIT_CODE = /\b(otp|code)([=:\s"']+)\d{6}\b/gi;

function scrubString(s: string): string {
  return s.replace(BEARER, 'Bearer [REDACTED]').replace(JWT, '[JWT]').replace(SIX_DIGIT_CODE, '$1$2[REDACTED]');
}

/** Deep-copies a value with passwords, tokens, OTPs and secrets redacted. Never mutates input. */
export function sanitize(value: unknown, depth = 0): unknown {
  if (depth > 6) return '[Truncated]';
  if (typeof value === 'string') return scrubString(value);
  if (Array.isArray(value)) return value.map((v) => sanitize(v, depth + 1));
  if (value instanceof Error) return { name: value.name, message: scrubString(value.message) };
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = SENSITIVE_KEY.test(k) ? '[REDACTED]' : sanitize(v, depth + 1);
    return out;
  }
  return value;
}

/** Nest logger that runs every message through the sanitiser before printing. */
export class SanitizingLogger extends ConsoleLogger {
  log(message: unknown, ...rest: unknown[]) {
    super.log(sanitize(message), ...(rest.map((r) => sanitize(r)) as [string?]));
  }
  error(message: unknown, ...rest: unknown[]) {
    super.error(sanitize(message), ...(rest.map((r) => sanitize(r)) as [string?]));
  }
  warn(message: unknown, ...rest: unknown[]) {
    super.warn(sanitize(message), ...(rest.map((r) => sanitize(r)) as [string?]));
  }
  debug(message: unknown, ...rest: unknown[]) {
    super.debug(sanitize(message), ...(rest.map((r) => sanitize(r)) as [string?]));
  }
}
