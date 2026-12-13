import type { APIResponse } from '@forge/api';
import { UnderstudyError } from '../domain/errors';

export async function callWithRateLimitRetry(
  fn: () => Promise<APIResponse>,
  contextLabel: string,
  maxRetries = 2,
): Promise<APIResponse> {
  let attempt = 0;
  while (true) {
    const response = await fn();
    if (response.status === 429 && attempt < maxRetries) {
      const retryAfterSec = Number(response.headers.get('Retry-After') ?? '1');
      const delayMs = Math.min(4000, Math.max(250, retryAfterSec * 1000)) * (attempt + 1);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      attempt += 1;
      continue;
    }
    if (response.ok) {
      return response;
    }
    const bodyText = await response.text().catch(() => '');
    if (response.status === 401 || response.status === 403) {
      throw new UnderstudyError(
        'PERMISSION_DENIED',
        `${contextLabel}: access denied (${response.status})`,
        { detail: bodyText.slice(0, 240), retryable: false },
      );
    }
    if (response.status === 404) {
      throw new UnderstudyError('NOT_FOUND', `${contextLabel}: resource not found`, {
        detail: bodyText.slice(0, 240),
        retryable: false,
      });
    }
    if (response.status === 429) {
      throw new UnderstudyError('RATE_LIMITED', `${contextLabel}: Atlassian API rate limited`, {
        detail: bodyText.slice(0, 240),
        retryable: true,
      });
    }
    if (response.status === 409) {
      throw new UnderstudyError('CONFLICT', `${contextLabel}: version or state conflict`, {
        detail: bodyText.slice(0, 240),
        retryable: false,
      });
    }
    throw new UnderstudyError(
      'INTERNAL_ERROR',
      `${contextLabel}: Atlassian API returned HTTP ${response.status}`,
      { detail: bodyText.slice(0, 240), retryable: response.status >= 500 },
    );
  }
}
