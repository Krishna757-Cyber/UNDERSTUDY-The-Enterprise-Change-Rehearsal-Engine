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

function isLocalhostDevServer(): boolean {
  return (
    import.meta.env.DEV &&
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
    window.self === window.top
  );
}

function isStandaloneWebPreview(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.self === window.top &&
    !window.location.search.includes('xdm_e=')
  );
}

export async function callResolver<T>(
  functionKey: string,
  payload?: Record<string, unknown>,
): Promise<T> {
  try {
    let raw: unknown;
    if (customTransport) {
      raw = await customTransport(functionKey, payload);
    } else if (isLocalhostDevServer() || isStandaloneWebPreview()) {
      const endpoint = isLocalhostDevServer() ? '/__local_resolver' : '/api/local-resolver';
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
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes('Unable to establish a connection with the Custom UI bridge')) {
      throw new Error(
        'Understudy requires an Atlassian Forge host iframe. Open Understudy from Jira Apps to connect to resolvers.',
      );
    }
    throw err;
  }
}
