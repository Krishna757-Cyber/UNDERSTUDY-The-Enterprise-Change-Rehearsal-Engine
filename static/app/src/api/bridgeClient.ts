export interface ResolverError {
  code: string;
  message: string;
  detail?: string;
  retryable: boolean;
}

export type ResolverResponse<T> = { ok: true; data: T } | { ok: false; error: ResolverError };

type TransportFn = (functionKey: string, payload?: Record<string, unknown>) => Promise<unknown>;

let customTransport: TransportFn | null = null;

export function setResolverTransport(fn: TransportFn | null): void {
  customTransport = fn;
}

export const IS_VERCEL_SANDBOX = import.meta.env.VITE_APP_TARGET === 'vercel';

export async function callResolver<T>(
  functionKey: string,
  payload?: Record<string, unknown>,
): Promise<T> {
  try {
    let raw: unknown;
    if (customTransport) {
      raw = await customTransport(functionKey, payload);
    } else if (import.meta.env.DEV || import.meta.env.VITE_APP_TARGET === 'vercel') {
      const endpoint = import.meta.env.DEV ? '/__local_resolver' : '/api/local-resolver';
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ functionKey, payload: payload ?? {} }),
      });
      const text = await resp.text();
      try {
        raw = JSON.parse(text);
      } catch {
        throw new Error(
          `Resolver ${functionKey} returned HTTP ${resp.status}: ${text.slice(0, 120) || resp.statusText}`,
        );
      }
    } else {
      const { invoke } = await import('@forge/bridge');
      raw = await invoke<ResolverResponse<T>>(functionKey, payload);
    }
    const envelope = raw as ResolverResponse<T>;
    if (envelope && typeof envelope === 'object' && 'ok' in envelope) {
      if (envelope.ok) return envelope.data;
      throw new Error(
        envelope.error.detail
          ? `${envelope.error.message} (${envelope.error.detail})`
          : envelope.error.message,
      );
    }
    return raw as T;
  } catch (err) {
    throw err instanceof Error ? err : new Error(String(err));
  }
}
