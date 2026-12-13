export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'PERMISSION_DENIED'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'BUDGET_EXCEEDED'
  | 'CAPABILITY_UNAVAILABLE'
  | 'APPROVAL_REQUIRED'
  | 'STORAGE_ERROR'
  | 'INTERNAL_ERROR';

export interface ErrorEnvelopeBody {
  code: ErrorCode;
  message: string;
  detail?: string;
  retryable: boolean;
}

export type ResolverResult<T> = { ok: true; data: T } | { ok: false; error: ErrorEnvelopeBody };

/**
 * Structured domain/platform error converted safely at resolver boundaries.
 */
export class UnderstudyError extends Error {
  public readonly code: ErrorCode;
  public readonly detail?: string;
  public readonly retryable: boolean;

  public constructor(
    code: ErrorCode,
    message: string,
    options?: { detail?: string; retryable?: boolean; cause?: unknown },
  ) {
    super(message, options?.cause ? { cause: options.cause } : undefined);
    this.name = 'UnderstudyError';
    this.code = code;
    this.detail = options?.detail;
    this.retryable = options?.retryable ?? false;
  }
}

const SECRET_PATTERN =
  /(bearer\s+[a-z0-9\-._~+/]+=*|basic\s+[a-z0-9+/=]+|api[_-]?token["':=\s]+[a-z0-9\-._]+|atlassian[_-]?token["':=\s]+[a-z0-9\-._]+)/gi;

/**
 * Redacts potential credentials or authorization headers from diagnostic messages.
 */
export function redactSecrets(text: string): string {
  return text.replace(SECRET_PATTERN, '[REDACTED]');
}

/**
 * Wraps arbitrary errors into a safe, non-leaking ResolverResult envelope.
 */
export function toErrorEnvelope(err: unknown): { ok: false; error: ErrorEnvelopeBody } {
  if (err instanceof UnderstudyError) {
    return {
      ok: false,
      error: {
        code: err.code,
        message: redactSecrets(err.message),
        ...(err.detail ? { detail: redactSecrets(err.detail) } : {}),
        retryable: err.retryable,
      },
    };
  }
  const msg = err instanceof Error ? err.message : String(err);
  return {
    ok: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: redactSecrets(msg || 'Unexpected server error'),
      retryable: false,
    },
  };
}

export function okResult<T>(data: T): ResolverResult<T> {
  return { ok: true, data };
}
