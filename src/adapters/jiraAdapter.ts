import api, { route } from '@forge/api';
import { UnderstudyError } from '../domain/errors';
import { callWithRateLimitRetry } from './httpClient';
import { extractTextFromAdf, textToAdf } from './textUtils';
import type { JiraIssueRecord, JiraPort, JiraVersionRecord, ProbeResult } from './types';

interface RawJiraIssue {
  id: string;
  key: string;
  self?: string;
  fields?: Record<string, unknown>;
}

function siteBaseFromSelf(selfUrl?: string): string {
  if (!selfUrl) return '';
  try {
    const u = new URL(selfUrl);
    return `${u.protocol}//${u.host}`;
  } catch {
    return '';
  }
}

function mapRawIssue(raw: RawJiraIssue, siteBaseHint = ''): JiraIssueRecord {
  const fields = raw.fields ?? {};
  const base = siteBaseFromSelf(raw.self) || siteBaseHint;
  const statusObj = (fields.status as Record<string, unknown> | undefined) ?? {};
  const statusCatObj = (statusObj.statusCategory as Record<string, unknown> | undefined) ?? {};
  const issueTypeObj = (fields.issuetype as Record<string, unknown> | undefined) ?? {};
  const projectObj = (fields.project as Record<string, unknown> | undefined) ?? {};
  const assigneeObj = (fields.assignee as Record<string, unknown> | null | undefined) ?? null;
  const reporterObj = (fields.reporter as Record<string, unknown> | null | undefined) ?? null;
  const fixVersionsRaw = Array.isArray(fields.fixVersions)
    ? (fields.fixVersions as Array<Record<string, unknown>>)
    : [];
  const issueLinksRaw = Array.isArray(fields.issuelinks)
    ? (fields.issuelinks as Array<Record<string, unknown>>)
    : [];
  const commentsContainer = (fields.comment as Record<string, unknown> | undefined) ?? {};
  const commentsRaw = Array.isArray(commentsContainer.comments)
    ? (commentsContainer.comments as Array<Record<string, unknown>>)
    : [];

  const links: JiraIssueRecord['links'] = [];
  for (const link of issueLinksRaw) {
    const typeObj = (link.type as Record<string, unknown> | undefined) ?? {};
    const typeName = String(typeObj.name ?? 'Relates');
    const inward = link.inwardIssue as Record<string, unknown> | undefined;
    const outward = link.outwardIssue as Record<string, unknown> | undefined;
    if (inward) {
      const f = (inward.fields as Record<string, unknown> | undefined) ?? {};
      const st = (f.status as Record<string, unknown> | undefined) ?? {};
      links.push({
        id: String(link.id ?? ''),
        typeName,
        direction: 'inward',
        linkedIssueKey: String(inward.key ?? ''),
        linkedIssueSummary: String(f.summary ?? ''),
        linkedIssueStatus: String(st.name ?? 'Unknown'),
      });
    }
    if (outward) {
      const f = (outward.fields as Record<string, unknown> | undefined) ?? {};
      const st = (f.status as Record<string, unknown> | undefined) ?? {};
      links.push({
        id: String(link.id ?? ''),
        typeName,
        direction: 'outward',
        linkedIssueKey: String(outward.key ?? ''),
        linkedIssueSummary: String(f.summary ?? ''),
        linkedIssueStatus: String(st.name ?? 'Unknown'),
      });
    }
  }

  const comments: JiraIssueRecord['comments'] = commentsRaw.map((c) => {
    const author = (c.author as Record<string, unknown> | undefined) ?? {};
    return {
      id: String(c.id ?? ''),
      authorAccountId: String(author.accountId ?? ''),
      authorDisplayName: typeof author.displayName === 'string' ? author.displayName : undefined,
      bodyText: typeof c.body === 'string' ? c.body : extractTextFromAdf(c.body).trim(),
      updatedAt: String(c.updated ?? c.created ?? ''),
    };
  });

  const descriptionText =
    typeof fields.description === 'string'
      ? fields.description
      : extractTextFromAdf(fields.description).trim();

  const customFields: Record<string, string> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (k.startsWith('customfield_') && (typeof v === 'string' || typeof v === 'number')) {
      customFields[k] = String(v);
    }
  }

  return {
    id: String(raw.id),
    key: String(raw.key),
    url: base ? `${base}/browse/${raw.key}` : `/browse/${raw.key}`,
    summary: String(fields.summary ?? raw.key),
    descriptionText,
    statusName: String(statusObj.name ?? 'To Do'),
    statusCategory: String(statusCatObj.name ?? 'To Do'),
    issueTypeName: String(issueTypeObj.name ?? 'Task'),
    projectKey: String(projectObj.key ?? raw.key.split('-')[0] ?? ''),
    labels: Array.isArray(fields.labels) ? fields.labels.map(String) : [],
    dueDate: typeof fields.duedate === 'string' ? fields.duedate : undefined,
    updatedAt: String(fields.updated ?? new Date().toISOString()),
    assigneeAccountId:
      assigneeObj && typeof assigneeObj.accountId === 'string' ? assigneeObj.accountId : undefined,
    assigneeDisplayName:
      assigneeObj && typeof assigneeObj.displayName === 'string'
        ? assigneeObj.displayName
        : undefined,
    reporterAccountId:
      reporterObj && typeof reporterObj.accountId === 'string' ? reporterObj.accountId : undefined,
    fixVersions: fixVersionsRaw.map((v) => ({
      id: String(v.id ?? ''),
      name: String(v.name ?? ''),
      releaseDate: typeof v.releaseDate === 'string' ? v.releaseDate : undefined,
      released: Boolean(v.released),
    })),
    links,
    comments,
    customFields,
  };
}

export class JiraRestAdapter implements JiraPort {
  private cachedSiteUrl = '';
  private cachedProjectIssueTypes = new Map<
    string,
    Array<{ id: string; name: string; subtask?: boolean }>
  >();

  public async probe(): Promise<ProbeResult> {
    try {
      const user = await this.getCurrentUser();
      return { ok: true, state: 'LIVE', detail: `Jira REST v3 connected as ${user.displayName}` };
    } catch (err) {
      return {
        ok: false,
        state: 'UNAVAILABLE',
        detail: err instanceof Error ? err.message : String(err),
      };
    }
  }

  public async getCurrentUser(): Promise<{
    accountId: string;
    displayName: string;
    siteUrl: string;
  }> {
    const res = await callWithRateLimitRetry(
      () => api.asUser().requestJira(route`/rest/api/3/myself`),
      'Jira myself',
    );
    const json = (await res.json()) as { accountId: string; displayName?: string; self?: string };
    const siteUrl = siteBaseFromSelf(json.self);
    if (siteUrl) this.cachedSiteUrl = siteUrl;
    return { accountId: json.accountId, displayName: json.displayName ?? json.accountId, siteUrl };
  }

  public async canCreateProject(): Promise<boolean> {
    return false;
  }

  public async canWriteIssue(issueKeyOrProjectKey: string): Promise<boolean> {
    try {
      const isIssue = issueKeyOrProjectKey.includes('-');
      const res = await callWithRateLimitRetry(
        () =>
          isIssue
            ? api
                .asUser()
                .requestJira(
                  route`/rest/api/3/mypermissions?issueKey=${issueKeyOrProjectKey}&permissions=EDIT_ISSUES,ADD_COMMENTS`,
                )
            : api
                .asUser()
                .requestJira(
                  route`/rest/api/3/mypermissions?projectKey=${issueKeyOrProjectKey}&permissions=CREATE_ISSUES,EDIT_ISSUES`,
                ),
        'Jira write permissions',
      );
      const data = (await res.json()) as {
        permissions?: Record<string, { havePermission?: boolean }>;
      };
      const perms = data.permissions ?? {};
      return Boolean(
        perms.EDIT_ISSUES?.havePermission ||
        perms.ADD_COMMENTS?.havePermission ||
        perms.CREATE_ISSUES?.havePermission,
      );
    } catch {
      return false;
    }
  }

  public async getProject(
    projectKey: string,
  ): Promise<{ id: string; key: string; name: string } | undefined> {
    try {
      const res = await callWithRateLimitRetry(
        () => api.asUser().requestJira(route`/rest/api/3/project/${projectKey}`),
        `Jira getProject ${projectKey}`,
      );
      const json = (await res.json()) as { id: string; key: string; name: string };
      return { id: String(json.id), key: json.key, name: json.name };
    } catch (err) {
      if (err instanceof UnderstudyError && err.code === 'NOT_FOUND') return undefined;
      throw err;
    }
  }

  public async listProjects(): Promise<Array<{ id: string; key: string; name: string }>> {
    const res = await callWithRateLimitRetry(
      () => api.asUser().requestJira(route`/rest/api/3/project/search?maxResults=50`),
      'Jira listProjects',
    );
    const json = (await res.json()) as {
      values?: Array<{ id: string; key: string; name: string }>;
    };
    return (json.values ?? []).map((p) => ({ id: String(p.id), key: p.key, name: p.name }));
  }

  public async createProject(input: {
    key: string;
    name: string;
    leadAccountId: string;
  }): Promise<{ id: string; key: string; name: string; url: string }> {
    const existing = await this.getProject(input.key);
    if (existing) {
      return { ...existing, url: `${this.cachedSiteUrl}/jira/software/projects/${existing.key}` };
    }
    throw new UnderstudyError(
      'PERMISSION_DENIED',
      'Project creation disabled to maintain least-privilege scopes (no manage:jira-configuration); select an existing project.',
    );
  }

  public async deleteProject(_projectKey: string): Promise<void> {
    // No-op: project-level admin scope (manage:jira-configuration) is intentionally not requested.
  }

  public async createVersion(input: {
    projectKey: string;
    name: string;
    releaseDate?: string;
    description?: string;
  }): Promise<JiraVersionRecord> {
    const project = await this.getProject(input.projectKey);
    if (!project) throw new UnderstudyError('NOT_FOUND', `Project ${input.projectKey} not found`);
    const existingRes = await callWithRateLimitRetry(
      () => api.asUser().requestJira(route`/rest/api/3/project/${input.projectKey}/versions`),
      `Jira versions ${input.projectKey}`,
    );
    const existingVersions = (await existingRes.json()) as Array<{
      id: string;
      name: string;
      releaseDate?: string;
      released?: boolean;
    }>;
    const match = existingVersions.find((v) => v.name === input.name);
    if (match) {
      return {
        id: String(match.id),
        name: match.name,
        projectKey: input.projectKey,
        releaseDate: match.releaseDate,
        released: Boolean(match.released),
        url: `${this.cachedSiteUrl}/projects/${input.projectKey}/versions/${match.id}`,
      };
    }
    const res = await callWithRateLimitRetry(
      () =>
        api.asUser().requestJira(route`/rest/api/3/version`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            name: input.name,
            projectId: Number(project.id),
            releaseDate: input.releaseDate,
            description: input.description ?? '[Understudy Demo] Release target version',
            released: false,
          }),
        }),
      `Jira createVersion ${input.name}`,
    );
    const created = (await res.json()) as {
      id: string;
      name: string;
      releaseDate?: string;
      released?: boolean;
    };
    return {
      id: String(created.id),
      name: created.name,
      projectKey: input.projectKey,
      releaseDate: created.releaseDate,
      released: Boolean(created.released),
      url: `${this.cachedSiteUrl}/projects/${input.projectKey}/versions/${created.id}`,
    };
  }

  public async getVersion(versionId: string): Promise<JiraVersionRecord> {
    const res = await callWithRateLimitRetry(
      () => api.asUser().requestJira(route`/rest/api/3/version/${versionId}`),
      `Jira getVersion ${versionId}`,
    );
    const v = (await res.json()) as {
      id: string;
      name: string;
      projectId?: number;
      releaseDate?: string;
      released?: boolean;
      self?: string;
    };
    return {
      id: String(v.id),
      name: v.name,
      projectKey: String(v.projectId ?? ''),
      releaseDate: v.releaseDate,
      released: Boolean(v.released),
      url: v.self ?? '',
    };
  }

  public async deleteVersion(versionId: string): Promise<void> {
    try {
      await callWithRateLimitRetry(
        () =>
          api.asUser().requestJira(route`/rest/api/3/version/${versionId}`, { method: 'DELETE' }),
        `Jira deleteVersion ${versionId}`,
      );
    } catch (err) {
      if (err instanceof UnderstudyError && err.code === 'NOT_FOUND') return;
      throw err;
    }
  }

  public async getIssue(issueKey: string): Promise<JiraIssueRecord> {
    const res = await callWithRateLimitRetry(
      () =>
        api
          .asUser()
          .requestJira(
            route`/rest/api/3/issue/${issueKey}?fields=summary,description,status,issuetype,project,labels,duedate,updated,assignee,reporter,fixVersions,issuelinks,comment`,
          ),
      `Jira getIssue ${issueKey}`,
    );
    return mapRawIssue((await res.json()) as RawJiraIssue, this.cachedSiteUrl);
  }

  public async searchJql(jql: string, maxResults = 30): Promise<JiraIssueRecord[]> {
    const collected: JiraIssueRecord[] = [];
    let nextPageToken: string | undefined;
    do {
      const pageLimit = Math.min(50, Math.max(1, maxResults - collected.length));
      const res = await callWithRateLimitRetry(
        () =>
          api.asUser().requestJira(route`/rest/api/3/search/jql`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({
              jql,
              maxResults: pageLimit,
              fields: [
                'summary',
                'description',
                'status',
                'issuetype',
                'project',
                'labels',
                'duedate',
                'updated',
                'assignee',
                'reporter',
                'fixVersions',
                'issuelinks',
                'comment',
              ],
              ...(nextPageToken ? { nextPageToken } : {}),
            }),
          }),
        'Jira search/jql',
      );
      const data = (await res.json()) as { issues?: RawJiraIssue[]; nextPageToken?: string };
      for (const issue of data.issues ?? []) collected.push(mapRawIssue(issue, this.cachedSiteUrl));
      nextPageToken = data.nextPageToken;
    } while (nextPageToken && collected.length < maxResults);
    return collected;
  }

  private async resolveIssueTypeName(projectKey: string, requested?: string): Promise<string> {
    let types = this.cachedProjectIssueTypes.get(projectKey);
    if (!types) {
      try {
        const res = await callWithRateLimitRetry(
          () => api.asUser().requestJira(route`/rest/api/3/project/${projectKey}`),
          `Jira project issueTypes ${projectKey}`,
        );
        const json = (await res.json()) as {
          issueTypes?: Array<{ id: string; name: string; subtask?: boolean }>;
        };
        types = (json.issueTypes ?? []).filter((t) => !t.subtask);
        this.cachedProjectIssueTypes.set(projectKey, types);
      } catch {
        types = [];
      }
    }
    if (types.length === 0) return requested ?? 'Task';
    const want = (requested ?? 'Task').toLowerCase();
    const exact = types.find((t) => t.name.toLowerCase() === want);
    if (exact) return exact.name;
    for (const fallback of ['task', 'story', 'bug', 'issue']) {
      const match = types.find((t) => t.name.toLowerCase() === fallback);
      if (match) return match.name;
    }
    return types[0]!.name;
  }

  public async createIssue(input: {
    projectKey: string;
    summary: string;
    descriptionText: string;
    issueTypeName?: string;
    labels?: string[];
    assigneeAccountId?: string;
    parentKey?: string;
    fixVersionId?: string;
    dueDate?: string;
  }): Promise<JiraIssueRecord> {
    const fields: Record<string, unknown> = {
      project: { key: input.projectKey },
      summary: input.summary,
      description: textToAdf(input.descriptionText),
      issuetype: { name: await this.resolveIssueTypeName(input.projectKey, input.issueTypeName) },
      ...(input.labels ? { labels: input.labels } : {}),
      ...(input.assigneeAccountId ? { assignee: { accountId: input.assigneeAccountId } } : {}),
      ...(input.parentKey ? { parent: { key: input.parentKey } } : {}),
      ...(input.fixVersionId ? { fixVersions: [{ id: input.fixVersionId }] } : {}),
      ...(input.dueDate ? { duedate: input.dueDate } : {}),
    };
    let res: Awaited<ReturnType<ReturnType<typeof api.asUser>['requestJira']>>;
    try {
      res = await callWithRateLimitRetry(
        () =>
          api.asUser().requestJira(route`/rest/api/3/issue`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ fields }),
          }),
        `Jira createIssue ${input.summary}`,
      );
    } catch (err) {
      if (input.parentKey && err instanceof UnderstudyError && err.message.includes('HTTP 400')) {
        const { parent: _dropped, ...withoutParent } = fields;
        res = await callWithRateLimitRetry(
          () =>
            api.asUser().requestJira(route`/rest/api/3/issue`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
              body: JSON.stringify({ fields: withoutParent }),
            }),
          `Jira createIssue ${input.summary} (no parent)`,
        );
      } else {
        throw err;
      }
    }
    const created = (await res.json()) as { key: string };
    return this.getIssue(created.key);
  }

  public async updateIssue(
    issueKey: string,
    patch: {
      summary?: string;
      descriptionText?: string;
      labels?: string[];
      assigneeAccountId?: string | null;
      statusName?: string;
      fixVersionId?: string;
    },
  ): Promise<JiraIssueRecord> {
    const fields: Record<string, unknown> = {};
    if (patch.summary !== undefined) fields.summary = patch.summary;
    if (patch.descriptionText !== undefined) fields.description = textToAdf(patch.descriptionText);
    if (patch.labels !== undefined) fields.labels = patch.labels;
    if (patch.assigneeAccountId !== undefined)
      fields.assignee = patch.assigneeAccountId ? { accountId: patch.assigneeAccountId } : null;
    if (patch.fixVersionId !== undefined) fields.fixVersions = [{ id: patch.fixVersionId }];

    if (Object.keys(fields).length > 0) {
      await callWithRateLimitRetry(
        () =>
          api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ fields }),
          }),
        `Jira updateIssue ${issueKey}`,
      );
    }

    if (patch.statusName) {
      const trRes = await callWithRateLimitRetry(
        () => api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/transitions`),
        `Jira transitions ${issueKey}`,
      );
      const trJson = (await trRes.json()) as {
        transitions?: Array<{ id: string; name: string; to?: { name: string } }>;
      };
      const target = (trJson.transitions ?? []).find(
        (t) =>
          t.name.toLowerCase() === patch.statusName?.toLowerCase() ||
          t.to?.name.toLowerCase() === patch.statusName?.toLowerCase(),
      );
      if (target) {
        await callWithRateLimitRetry(
          () =>
            api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/transitions`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ transition: { id: target.id } }),
            }),
          `Jira transition ${issueKey}`,
        );
      }
    }
    return this.getIssue(issueKey);
  }

  public async addIssueLink(input: {
    outwardIssueKey: string;
    inwardIssueKey: string;
    linkTypeName?: string;
  }): Promise<void> {
    await callWithRateLimitRetry(
      () =>
        api.asUser().requestJira(route`/rest/api/3/issueLink`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: { name: input.linkTypeName ?? 'Relates' },
            inwardIssue: { key: input.inwardIssueKey },
            outwardIssue: { key: input.outwardIssueKey },
          }),
        }),
      `Jira link ${input.outwardIssueKey} -> ${input.inwardIssueKey}`,
    );
  }

  public async addComment(
    issueKey: string,
    bodyText: string,
  ): Promise<{ id: string; url: string; updatedAt: string }> {
    const res = await callWithRateLimitRetry(
      () =>
        api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ body: textToAdf(bodyText) }),
        }),
      `Jira comment ${issueKey}`,
    );
    const c = (await res.json()) as { id: string; updated?: string };
    return {
      id: String(c.id),
      url: `${this.cachedSiteUrl}/browse/${issueKey}?focusedCommentId=${c.id}`,
      updatedAt: c.updated ?? new Date().toISOString(),
    };
  }

  public async deleteIssue(issueKey: string): Promise<void> {
    try {
      await callWithRateLimitRetry(
        () => api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}`, { method: 'DELETE' }),
        `Jira deleteIssue ${issueKey}`,
      );
    } catch (err) {
      if (err instanceof UnderstudyError && err.code === 'NOT_FOUND') return;
      throw err;
    }
  }
}
