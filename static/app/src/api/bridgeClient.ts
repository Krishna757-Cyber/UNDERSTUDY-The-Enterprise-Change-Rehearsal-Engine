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

export async function callResolver<T>(
  functionKey: string,
  payload?: Record<string, unknown>,
): Promise<T> {
  try {
    let raw: unknown;
    if (customTransport) {
      raw = await customTransport(functionKey, payload);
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
