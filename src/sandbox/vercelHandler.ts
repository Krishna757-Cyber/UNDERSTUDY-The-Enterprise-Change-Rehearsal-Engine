import type { IncomingMessage, ServerResponse } from 'node:http';
import { createLocalSandboxDispatcher, type LocalSandboxDispatcher } from './localHarness';

let cachedDispatcherPromise: Promise<LocalSandboxDispatcher> | null = null;

function getDispatcher(): Promise<LocalSandboxDispatcher> {
  if (!cachedDispatcherPromise) {
    cachedDispatcherPromise = createLocalSandboxDispatcher();
  }
  return cachedDispatcherPromise;
}

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
): Promise<void> {
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        ok: false,
        error: { code: 'METHOD_NOT_ALLOWED', message: 'Use POST', retryable: false },
      }),
    );
    return;
  }

  try {
    let parsed: { functionKey?: string; payload?: Record<string, unknown> } = {};
    if (req.body && typeof req.body === 'object') {
      parsed = req.body as { functionKey?: string; payload?: Record<string, unknown> };
    } else if (typeof req.body === 'string') {
      parsed = JSON.parse(req.body || '{}') as {
        functionKey?: string;
        payload?: Record<string, unknown>;
      };
    } else {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(String(c)));
      parsed = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as {
        functionKey?: string;
        payload?: Record<string, unknown>;
      };
    }

    const { dispatch } = await getDispatcher();
    const out = await dispatch(parsed.functionKey ?? '', parsed.payload ?? {});
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(out));
  } catch (err) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        ok: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: err instanceof Error ? err.message : String(err),
          retryable: false,
        },
      }),
    );
  }
}
