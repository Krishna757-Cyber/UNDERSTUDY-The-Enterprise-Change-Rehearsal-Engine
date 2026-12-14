import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createLocalSandboxDispatcher } from '../src/sandbox/localHarness';

const PORT = Number(process.env.UNDERSTUDY_LOCAL_PORT ?? 8788);

async function main(): Promise<void> {
  const { dispatch } = await createLocalSandboxDispatcher();

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url ?? '/', `http://127.0.0.1:${PORT}`);
    if (req.method === 'GET' && reqUrl.pathname === '/__local_health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, mode: 'LOCALHOST_SANDBOX', port: PORT }));
      return;
    }

    if (req.method === 'GET' && reqUrl.pathname === '/trailer') {
      const trailerPath = path.resolve('trailer/index.html');
      const html = fs.readFileSync(trailerPath, 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }

    if (req.method === 'POST' && reqUrl.pathname === '/__local_resolver') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
      });
      req.on('end', () => {
        void (async () => {
          try {
            const parsed = JSON.parse(body || '{}') as {
              functionKey?: string;
              payload?: Record<string, unknown>;
            };
            const out = await dispatch(parsed.functionKey ?? '', parsed.payload ?? {});
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(out));
          } catch (err) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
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
        })();
      });
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
  });

  server.listen(PORT, '127.0.0.1', () => {
    console.info(`Understudy Localhost Dev Resolver listening on http://127.0.0.1:${PORT}`);
  });
}

void main();
