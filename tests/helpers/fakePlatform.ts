import { UnderstudyError } from '../../src/domain/errors';
import {
  createAdapterBundle,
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
} from '../../src/adapters';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorage';
import { UnderstudyRepository } from '../../src/storage/repository';

export class FakePlatformHarness {
  public readonly storage = new MemoryStorageAdapter();
  public readonly repo = new UnderstudyRepository(this.storage);
  public currentAccountId = 'acc-lead-1';
  public currentDisplayName = 'Alex Lead';
  public allowCreateProject = true;
  public allowWriteTarget = true;
  public unreadableIds = new Set<string>();
  public jsmAvailable = false;
  public twgAvailable = false;
  public llmAvailable = true;
  public llmIgnorePromptInjection = true;
  public llmCallsCount = 0;

  public projects = new Map<string, { id: string; key: string; name: string }>();
  public versions = new Map<string, JiraVersionRecord>();
  public issues = new Map<string, JiraIssueRecord>();
  public spaces = new Map<string, { id: string; key: string; name: string }>();
  public pages = new Map<string, ConfluencePageRecord>();
  public pushedQueueMessages: QueueMessage[] = [];
  private seq = 1;

  public readonly jira: JiraPort = {
    probe: async () => ({ ok: true, state: 'LIVE', detail: 'Recorded Jira v3 harness' }),
    getCurrentUser: async () => ({
      accountId: this.currentAccountId,
      displayName: this.currentDisplayName,
      siteUrl: 'https://demo.atlassian.net',
    }),
    canCreateProject: async () => this.allowCreateProject,
    canWriteIssue: async () => this.allowWriteTarget,
    getProject: async (key) => this.projects.get(key),
    listProjects: async () => Array.from(this.projects.values()),
    createProject: async ({ key, name }) => {
      if (!this.allowCreateProject)
        throw new UnderstudyError('PERMISSION_DENIED', 'No project admin');
      const id = String(1000 + this.seq++);
      const p = { id, key, name };
      this.projects.set(key, p);
      return { ...p, url: `https://demo.atlassian.net/jira/software/projects/${key}` };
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
        url: `https://demo.atlassian.net/projects/${projectKey}/versions/${id}`,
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
      if (this.unreadableIds.has(key))
        throw new UnderstudyError('PERMISSION_DENIED', `Forbidden ${key}`);
      const iss = this.issues.get(key);
      if (!iss) throw new UnderstudyError('NOT_FOUND', `Issue ${key} not found`);
      return iss;
    },
    searchJql: async (jql) => {
      const all = Array.from(this.issues.values()).filter((i) => !this.unreadableIds.has(i.key));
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
        url: `https://demo.atlassian.net/browse/${key}`,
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
        assigneeDisplayName: input.assigneeAccountId ? 'Alex Lead' : undefined,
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
          ? { assigneeAccountId: patch.assigneeAccountId ?? undefined }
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
    probe: async () => ({ ok: true, state: 'LIVE', detail: 'Recorded Confluence v2 harness' }),
    canWriteSpace: async () => this.allowWriteTarget,
    listSpaces: async () => Array.from(this.spaces.values()),
    getSpaceByKey: async (key) => this.spaces.get(key),
    createSpace: async ({ key, name }) => {
      const id = String(4000 + this.seq++);
      const s = { id, key, name };
      this.spaces.set(key, s);
      return { ...s, url: `https://demo.atlassian.net/wiki/spaces/${key}` };
    },
    getPage: async (id) => {
      if (this.unreadableIds.has(id))
        throw new UnderstudyError('PERMISSION_DENIED', `Forbidden ${id}`);
      const p = this.pages.get(id);
      if (!p) throw new UnderstudyError('NOT_FOUND', `Page ${id} not found`);
      return p;
    },
    searchCql: async (cql) => {
      const spaceMatches = Array.from(cql.matchAll(/"([A-Z0-9_-]+)"/g)).map((m) => m[1]);
      return Array.from(this.pages.values()).filter(
        (p) =>
          !this.unreadableIds.has(p.id) &&
          (spaceMatches.length === 0 || spaceMatches.includes(p.spaceKey)),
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
        url: `https://demo.atlassian.net/wiki/spaces/${space.key}/pages/${id}`,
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
    probe: async () =>
      this.jsmAvailable
        ? { ok: true, state: 'LIVE', detail: 'Recorded JSM live' }
        : { ok: false, state: 'UNAVAILABLE', detail: 'JSM not installed on site' },
    listRecentRequests: async () => [],
  };

  public readonly twg: TwgPort = {
    probe: async () =>
      this.twgAvailable
        ? { ok: true, state: 'LIVE', detail: 'Recorded Teamwork Graph live' }
        : { ok: false, state: 'FALLBACK', detail: 'Teamwork Graph fallback active' },
    getUserAssignedWork: async () => [],
    getUserAuthoredContent: async () => [],
    getRecentlyViewed: async () => [],
    getRelatedObjects: async () => [],
  };

  public readonly llm: LlmPort = {
    probe: async () =>
      this.llmAvailable
        ? { ok: true, state: 'LIVE', detail: 'Recorded Forge LLM claude-haiku + claude-sonnet' }
        : { ok: false, state: 'UNAVAILABLE', detail: 'Forge LLM unavailable' },
    chat: async (req: LlmChatRequest) => {
      if (!this.llmAvailable) {
        throw new UnderstudyError('CAPABILITY_UNAVAILABLE', 'LLM offline');
      }
      this.llmCallsCount += 1;

      if (req.userPrompt.startsWith('Base structured draft:')) {
        return {
          text: req.userPrompt.replace('Base structured draft:\n', ''),
          model: 'claude-sonnet-4-5',
          inputTokens: 180,
          outputTokens: 160,
          costUnits: 0.00066,
        };
      }

      // Extract sources & facts from prompt to answer faithfully using ONLY present source text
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
        text: JSON.stringify({ facts: outFacts, summary: 'Verified extraction' }),
        model: 'claude-haiku-4-5',
        inputTokens: 420,
        outputTokens: 110,
        costUnits: 0.00075,
      };
    },
  };

  public readonly queue: QueuePort = {
    probe: async () => ({ ok: true, state: 'LIVE', detail: 'Recorded Queue' }),
    push: async (msgs) => {
      this.pushedQueueMessages.push(...msgs);
      return { jobId: `job-${this.seq++}` };
    },
    publishRealtime: async () => undefined,
  };

  public readonly adapters: AdapterBundle = createAdapterBundle({
    jira: this.jira,
    confluence: this.confluence,
    jsm: this.jsm,
    twg: this.twg,
    llm: this.llm,
    queue: this.queue,
    storage: this.storage,
  });
}
