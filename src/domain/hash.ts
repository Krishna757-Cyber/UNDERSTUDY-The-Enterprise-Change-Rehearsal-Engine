import { createHash } from 'node:crypto';

/**
 * Produces canonical JSON with deterministically sorted object keys
 * so structural hashes are stable regardless of property insertion order.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record)
    .filter((k) => record[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(record[k])}`).join(',')}}`;
}

/**
 * Computes a lowercase hex SHA-256 digest of a UTF-8 string or canonicalized object.
 */
export function sha256Hex(input: unknown): string {
  const serialized = typeof input === 'string' ? input : canonicalJson(input);
  return createHash('sha256').update(serialized, 'utf8').digest('hex');
}

/**
 * Generates a short deterministic identifier prefix + hash slice.
 */
export function deterministicId(prefix: string, seed: unknown): string {
  return `${prefix}-${sha256Hex(seed).slice(0, 12)}`;
}
