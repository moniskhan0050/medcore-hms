import DOMPurify from 'dompurify';

/**
 * Strips all markup from free-text input before it is sent to the API (defence in depth against
 * stored XSS; React already escapes on render). On the server it is a no-op pass-through.
 */
export function cleanText(value: string): string {
  if (typeof window === 'undefined') return value.trim();
  return DOMPurify.sanitize(value, { ALLOWED_TAGS: [], ALLOWED_ATTR: [], KEEP_CONTENT: true }).trim();
}
