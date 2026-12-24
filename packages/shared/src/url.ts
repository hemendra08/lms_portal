import { z } from 'zod';

/**
 * Returns true only when `value` parses cleanly as an HTTP or HTTPS URL.
 */
export function isSafeHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Returns true for HTTP/HTTPS URLs or single-slash relative app paths (blocking `//` and `javascript:`).
 */
export function isSafeHttpOrAppPathUrl(value: string): boolean {
  if (isSafeHttpUrl(value)) return true;
  return value.startsWith('/') && !value.startsWith('//') && !/\s/.test(value);
}

/**
 * Sanitizes a link or media URL for safe rendering in `href`, `src`, or `iframe`.
 * Returns `null` when the value is empty or uses an unsafe scheme (such as `javascript:` or `data:`).
 */
export function sanitizeHref(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return isSafeHttpOrAppPathUrl(trimmed) ? trimmed : null;
}

export const httpUrlSchema = z
  .string()
  .trim()
  .url('Must be a valid URL')
  .refine(isSafeHttpUrl, 'URL must use http:// or https://');

export const httpOrRelativeUrlSchema = z
  .string()
  .trim()
  .min(1, 'Resource URL or file path is required')
  .refine(
    isSafeHttpOrAppPathUrl,
    'URL must use http://, https://, or a relative path starting with /',
  );
