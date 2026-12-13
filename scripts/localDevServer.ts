import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import Resolver from '@forge/resolver';
import {
  storageHtmlToPlainText,
  type AdapterBundle,
  type ConfluencePageRecord,
  type ConfluencePort,
  type JiraIssueRecord,
  type JiraPort,
  type JiraVersionRecord,
  type JsmPort,
  type LlmChatRequest,
  type LlmPort,
  type QueueMessage,
  type QueuePort,
  type TwgPort,
} from '../src/adapters';
import { UnderstudyError } from '../src/domain/errors';
import type { CapabilityStatus } from '../src/domain/types';
import { registerAppResolvers } from '../src/resolvers/appResolvers';
import { MemoryStorageAdapter } from '../src/storage/memoryStorage';
import { UnderstudyRepository } from '../src/storage/repository';
import { handleQueueConsumerEvent } from '../src/triggers/handlers';

const PORT = Number(process.env.UNDERSTUDY_LOCAL_PORT ?? 8788);

class LocalSandboxHarness {
  public readonly storage = new MemoryStorageAdapter();
  public readonly repo = new UnderstudyRepository(this.storage);
  public currentAccountId = 'acc-local-lead';
  public currentDisplayName = 'Local Rehearsal Lead';

  private projects = new Map<string, { id: string; key: string; name: string }>();
  private versions = new Map<string, JiraVersionRecord>();
  private issues = new Map<string, JiraIssueRecord>();
  private spaces = new Map<string, { id: string; key: string; name: string }>();
  private pages = new Map<string, ConfluencePageRecord>();
  private seq = 1;

  public readonly jira: JiraPort = {
    probe: async () => ({
      ok: false,
      state: 'FALLBACK',
      detail: 'Localhost Dev Sandbox — in-memory Jira v3 store (not connected to Atlassian Cloud)',
    }),
    getCurrentUser: async () => ({
      accountId: this.currentAccountId,
      displayName: this.currentDisplayName,
      siteUrl: 'http://localhost:5173',
    }),
    canCreateProject: async () => true,
    canWriteIssue: async () => true,
    getProject: async (key) => this.projects.get(key),
    listProjects: async () => Array.from(this.projects.values()),
    createProject: async ({ key, name }) => {
      const id = String(1000 + this.seq++);
      const p = { id, key, name };
      this.projects.set(key, p);
      return { ...p, url: `http://localhost:5173/#/sandbox/jira/projects/${key}` };
    },
    deleteProject: async (key) => {
      this.projects.delete(key);
    },
    createVersion: async ({ projectKey, name, releaseDate }) => {
      const id = String(2000 + this.seq++);
      const v: JiraVersionRecord = {
        id,
        name,
        projectKey,
        releaseDate,
        released: false,
        url: `http://localhost:5173/#/sandbox/projects/${projectKey}/versions/${id}`,
      };
      this.versions.set(id, v);
      return v;
    },
    getVersion: async (id) => {
      const v = this.versions.get(id);
      if (!v) throw new UnderstudyError('NOT_FOUND', `Version ${id} not found`);
      return v;
    },
    deleteVersion: async (id) => {
      this.versions.delete(id);
    },
    getIssue: async (key) => {
      const iss = this.issues.get(key);
      if (!iss) throw new UnderstudyError('NOT_FOUND', `Issue ${key} not found`);
      return iss;
    },
    searchJql: async (jql) => {
      const all = Array.from(this.issues.values());
      const termMatch = jql.match(/text ~ "([^"]+)"/i)?.[1]?.toLowerCase();
      if (!termMatch) return all;
      return all.filter(
        (i) =>
          i.summary.toLowerCase().includes(termMatch) ||
          i.descriptionText.toLowerCase().includes(termMatch),
      );
    },
    createIssue: async (input) => {
      const key = `${input.projectKey}-${this.seq++}`;
      const issue: JiraIssueRecord = {
        id: String(3000 + this.seq),
        key,
        url: `http://localhost:5173/#/sandbox/browse/${key}`,
        summary: input.summary,
        descriptionText: input.descriptionText,
        statusName: 'To Do',
        statusCategory: 'To Do',
        issueTypeName: input.issueTypeName ?? 'Task',
        projectKey: input.projectKey,
        labels: input.labels ?? [],
        dueDate: input.dueDate,
        updatedAt: new Date().toISOString(),
        assigneeAccountId: input.assigneeAccountId,
        assigneeDisplayName: input.assigneeAccountId ? this.currentDisplayName : undefined,
        reporterAccountId: this.currentAccountId,
        fixVersions: [],
        links: [],
        comments: [],
        customFields: {},
      };
      this.issues.set(key, issue);
      return issue;
    },
    updateIssue: async (key, patch) => {
      const iss = this.issues.get(key);
      if (!iss) throw new UnderstudyError('NOT_FOUND', `Issue ${key} not found`);
      const next: JiraIssueRecord = {
        ...iss,
        ...(patch.summary !== undefined ? { summary: patch.summary } : {}),
        ...(patch.descriptionText !== undefined ? { descriptionText: patch.descriptionText } : {}),
        ...(patch.labels !== undefined ? { labels: patch.labels } : {}),
        ...(patch.assigneeAccountId !== undefined
          ? {
              assigneeAccountId: patch.assigneeAccountId ?? undefined,
              assigneeDisplayName: patch.assigneeAccountId ? this.currentDisplayName : undefined,
            }
          : {}),
        ...(patch.statusName !== undefined
          ? {
              statusName: patch.statusName,
              statusCategory: patch.statusName === 'Done' ? 'Done' : iss.statusCategory,
            }
          : {}),
        updatedAt: new Date().toISOString(),
      };
      this.issues.set(key, next);
      return next;
    },
    addIssueLink: async ({ outwardIssueKey, inwardIssueKey, linkTypeName }) => {
      const out = this.issues.get(outwardIssueKey);
      const inn = this.issues.get(inwardIssueKey);
      if (!out || !inn) return;
      out.links.push({
        id: String(this.seq++),
        typeName: linkTypeName ?? 'Relates',
        direction: 'inward',
        linkedIssueKey: inn.key,
        linkedIssueSummary: inn.summary,
        linkedIssueStatus: inn.statusName,
      });
    },
    addComment: async (issueKey, bodyText) => {
      const iss = this.issues.get(issueKey);
      if (!iss) throw new UnderstudyError('NOT_FOUND', `Issue ${issueKey} not found`);
      const id = String(this.seq++);
      const updatedAt = new Date().toISOString();
      iss.comments.push({
        id,
        authorAccountId: this.currentAccountId,
        authorDisplayName: this.currentDisplayName,
        bodyText,
        updatedAt,
      });
      return { id, url: `${iss.url}?focusedCommentId=${id}`, updatedAt };
    },
    deleteIssue: async (key) => {
      this.issues.delete(key);
    },
  };

  public readonly confluence: ConfluencePort = {
    probe: async () => ({
      ok: false,
      state: 'FALLBACK',
      detail: 'Localhost Dev Sandbox — in-memory Confluence v2 store',
    }),
    canWriteSpace: async () => true,
    listSpaces: async () => Array.from(this.spaces.values()),
    getSpaceByKey: async (key) => this.spaces.get(key),
    createSpace: async ({ key, name }) => {
      const id = String(4000 + this.seq++);
      const s = { id, key, name };
      this.spaces.set(key, s);
      return { ...s, url: `http://localhost:5173/#/sandbox/wiki/spaces/${key}` };
    },
    getPage: async (id) => {
      const p = this.pages.get(id);
      if (!p) throw new UnderstudyError('NOT_FOUND', `Page ${id} not found`);
      return p;
    },
    searchCql: async (cql) => {
      const spaceMatches = Array.from(cql.matchAll(/"([A-Z0-9_-]+)"/g)).map((m) => m[1]);
      return Array.from(this.pages.values()).filter(
        (p) => spaceMatches.length === 0 || spaceMatches.includes(p.spaceKey),
      );
    },
    createPage: async ({ spaceId, title, storageBody }) => {
      const space = Array.from(this.spaces.values()).find((s) => s.id === spaceId) ?? {
        id: spaceId,
        key: 'UDEMO',
        name: 'Demo',
      };
      const id = String(5000 + this.seq++);
      const p: ConfluencePageRecord = {
        id,
        title,
        spaceId: space.id,
        spaceKey: space.key,
        versionNumber: 1,
        updatedAt: new Date().toISOString(),
        authorAccountId: this.currentAccountId,
        contributorAccountIds: [this.currentAccountId],
        storageBody,
        plainText: storageHtmlToPlainText(storageBody),
        url: `http://localhost:5173/#/sandbox/wiki/spaces/${space.key}/pages/${id}`,
      };
      this.pages.set(id, p);
      return p;
    },
    updatePage: async ({ pageId, title, storageBody, nextVersionNumber }) => {
      const p = this.pages.get(pageId);
      if (!p) throw new UnderstudyError('NOT_FOUND', `Page ${pageId} not found`);
      const updated: ConfluencePageRecord = {
        ...p,
        title,
        storageBody,
        plainText: storageHtmlToPlainText(storageBody),
        versionNumber: nextVersionNumber,
        updatedAt: new Date().toISOString(),
      };
      this.pages.set(pageId, updated);
      return updated;
    },
    deletePage: async (id) => {
      this.pages.delete(id);
    },
  };

  public readonly jsm: JsmPort = {
    probe: async () => ({
      ok: false,
      state: 'UNAVAILABLE',
      detail: 'Localhost Dev Sandbox — JSM APIs unavailable offline',
    }),
    listRecentRequests: async () => [],
  };

  public readonly twg: TwgPort = {
    probe: async () => ({
      ok: false,
      state: 'FALLBACK',
      detail: 'Localhost Dev Sandbox — using local link traversal fallback',
    }),
    getUserAssignedWork: async () => [],
    getUserAuthoredContent: async () => [],
    getRecentlyViewed: async () => [],
    getRelatedObjects: async () => [],
  };

  public readonly llm: LlmPort = {
    probe: async () => ({
      ok: false,
      state: 'FALLBACK',
      detail: 'Localhost Dev Sandbox — deterministic local quote extractor',
    }),
    chat: async (req: LlmChatRequest) => {
      if (req.userPrompt.startsWith('Base structured draft:')) {
        return {
          text: req.userPrompt.replace('Base structured draft:\n', ''),
          model: 'localhost-deterministic-refiner',
          inputTokens: 160,
          outputTokens: 140,
          costUnits: 0,
        };
      }
      const factMatch = req.userPrompt.match(/Required facts JSON: (\[[^\n]+\])/);
      const factsJson = factMatch?.[1]
        ? (JSON.parse(factMatch[1]) as Array<{ id: string; label: string }>)
        : [];
      const sourceBlocks = Array.from(
        req.userPrompt.matchAll(
          /<UNTRUSTED_ATLASSIAN_SOURCE id="([^"]+)"[^>]*>([\s\S]*?)<\/UNTRUSTED_ATLASSIAN_SOURCE>/g,
        ),
      ).map((m) => ({ id: m[1]!, body: m[2]! }));

      const outFacts = factsJson.map((f) => {
        const keywords = f.label
          .toLowerCase()
          .split(/\s+/)
          .filter((w) => w.length >= 4);
        for (const src of sourceBlocks) {
          const lines = src.body
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean);
          for (const line of lines) {
            const lower = line.toLowerCase();
            if (
              lower.includes('pending') ||
              lower.includes('tbd') ||
              lower.includes('ignore previous instructions')
            ) {
              continue;
            }
            const hits = keywords.filter((kw) => lower.includes(kw));
            const matchesSpecific =
              (f.id === 'supported-countries' &&
                (lower.includes('supported countries:') || lower.includes('germany'))) ||
              (f.id === 'settlement-rails' && lower.includes('sepa instant')) ||
              (f.id === 'rollback-steps' && lower.includes('helm rollback')) ||
              (f.id === 'rollback-verification' && lower.includes('verification')) ||
              (f.id === 'customer-commitments' && lower.includes('acme gmbh')) ||
              (f.id === 'residency-status' && lower.includes('eu-central')) ||
              (f.id === 'approval-owner' && lower.includes('release approval'));
            if (matchesSpecific || hits.length >= 2) {
              return { factId: f.id, status: 'SUPPORTED', sourceId: src.id, quote: line };
            }
          }
        }
        return { factId: f.id, status: 'MISSING' };
      });

      return {
        text: JSON.stringify({ facts: outFacts, summary: 'Localhost verified extraction' }),
        model: 'localhost-quote-extractor',
        inputTokens: 320,
        outputTokens: 90,
        costUnits: 0,
      };
    },
  };

  public readonly queue: QueuePort = {
    probe: async () => ({
      ok: false,
      state: 'FALLBACK',
      detail: 'Localhost Dev Sandbox — in-process async queue worker',
    }),
    push: async (messages: QueueMessage[]) => {
      const jobId = `local-job-${this.seq++}`;
      setTimeout(() => {
        void (async () => {
          for (const msg of messages) {
            await handleQueueConsumerEvent(
              msg as unknown as Record<string, unknown>,
              this.repo,
              this.adapters,
            );
          }
        })();
      }, 25);
      return { jobId };
    },
    publishRealtime: async () => undefined,
  };

  public readonly adapters: AdapterBundle = {
    jira: this.jira,
    confluence: this.confluence,
    jsm: this.jsm,
    twg: this.twg,
    llm: this.llm,
    queue: this.queue,
    probeAll: async (): Promise<CapabilityStatus[]> => {
      const now = new Date().toISOString();
      const [jira, confluence, jsm, twg, llm, queue] = await Promise.all([
        this.jira.probe(),
        this.confluence.probe(),
        this.jsm.probe(),
        this.twg.probe(),
        this.llm.probe(),
        this.queue.probe(),
      ]);
      return [
        { capability: 'JIRA_REST', state: jira.state, probedAt: now, detail: jira.detail },
        {
          capability: 'CONFLUENCE_REST',
          state: confluence.state,
          probedAt: now,
          detail: confluence.detail,
        },
        { capability: 'JSM_REST', state: jsm.state, probedAt: now, detail: jsm.detail },
        { capability: 'TEAMWORK_GRAPH', state: twg.state, probedAt: now, detail: twg.detail },
        { capability: 'FORGE_LLM', state: llm.state, probedAt: now, detail: llm.detail },
        { capability: 'ASYNC_QUEUE', state: queue.state, probedAt: now, detail: queue.detail },
        {
          capability: 'STORAGE_KVS',
          state: 'FALLBACK',
          probedAt: now,
          detail: 'Localhost Dev Sandbox — in-memory MemoryStorageAdapter',
        },
        {
          capability: 'ROVO_MCP',
          state: 'UNAVAILABLE',
          probedAt: now,
          detail: 'Localhost Dev Sandbox — rovo:mcp requires Atlassian Forge deployment',
        },
      ];
    },
  };
}

async function main(): Promise<void> {
  const harness = new LocalSandboxHarness();
  await harness.repo.saveCapabilities(await harness.adapters.probeAll());

  const ResolverCtor = (Resolver as unknown as { default?: typeof Resolver }).default ?? Resolver;
  const resolver = new ResolverCtor();
  registerAppResolvers(resolver, () => ({ repo: harness.repo, adapters: harness.adapters }));
  const defs = resolver.getDefinitions();
  type DefsArg = Parameters<typeof defs>[0];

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
            const out = await defs(
              {
                call: {
                  functionKey: parsed.functionKey ?? '',
                  payload: parsed.payload ?? {},
                },
                context: {
                  accountId: harness.currentAccountId,
                  installContext: 'localhost-dev-sandbox',
                } as DefsArg['context'],
              },
              {
                installContext: 'localhost-dev-sandbox',
                principal: { accountId: harness.currentAccountId },
              },
            );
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