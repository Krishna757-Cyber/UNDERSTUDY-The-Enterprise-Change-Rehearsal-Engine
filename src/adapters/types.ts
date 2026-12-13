import type { CapabilityStatus, SourceRef } from '../domain/types';

export interface JiraIssueRecord {
  id: string;
  key: string;
  url: string;
  summary: string;
  descriptionText: string;
  statusName: string;
  statusCategory: string;
  issueTypeName: string;
  projectKey: string;
  labels: string[];
  dueDate?: string;
  updatedAt: string;
  assigneeAccountId?: string;
  assigneeDisplayName?: string;
  reporterAccountId?: string;
  fixVersions: Array<{ id: string; name: string; releaseDate?: string; released: boolean }>;
  links: Array<{
    id: string;
    typeName: string;
    direction: 'inward' | 'outward';
    linkedIssueKey: string;
    linkedIssueSummary: string;
    linkedIssueStatus: string;
  }>;
  comments: Array<{
    id: string;
    authorAccountId: string;
    authorDisplayName?: string;
    bodyText: string;
    updatedAt: string;
  }>;
  customFields: Record<string, string>;
}

export interface JiraVersionRecord {
  id: string;
  name: string;
  projectKey: string;
  releaseDate?: string;
  released: boolean;
  url: string;
}

export interface ConfluencePageRecord {
  id: string;
  title: string;
  spaceId: string;
  spaceKey: string;
  versionNumber: number;
  updatedAt: string;
  authorAccountId?: string;
  contributorAccountIds: string[];
  storageBody: string;
  plainText: string;
  url: string;
}

export interface JsmRequestRecord {
  issueId: string;
  issueKey: string;
  serviceDeskId: string;
  projectKey: string;
  summary: string;
  status: string;
  updatedAt: string;
  url: string;
}

export interface ProbeResult {
  ok: boolean;
  state: 'LIVE' | 'FALLBACK' | 'UNAVAILABLE';
  detail: string;
}

export interface JiraPort {
  probe(): Promise<ProbeResult>;
  getCurrentUser(): Promise<{ accountId: string; displayName: string; siteUrl: string }>;
  canCreateProject(): Promise<boolean>;
  canWriteIssue(issueKeyOrProjectKey: string): Promise<boolean>;
  getProject(projectKey: string): Promise<{ id: string; key: string; name: string } | undefined>;
  listProjects(): Promise<Array<{ id: string; key: string; name: string }>>;
  createProject(input: { key: string; name: string; leadAccountId: string }): Promise<{
    id: string;
    key: string;
    name: string;
    url: string;
  }>;
  deleteProject(projectKey: string): Promise<void>;
  createVersion(input: {
    projectKey: string;
    name: string;
    releaseDate?: string;
    description?: string;
  }): Promise<JiraVersionRecord>;
  getVersion(versionId: string): Promise<JiraVersionRecord>;
  deleteVersion(versionId: string): Promise<void>;
  getIssue(issueKey: string): Promise<JiraIssueRecord>;
  searchJql(jql: string, maxResults?: number): Promise<JiraIssueRecord[]>;
  createIssue(input: {
    projectKey: string;
    summary: string;
    descriptionText: string;
    issueTypeName?: string;
    labels?: string[];
    assigneeAccountId?: string;
    parentKey?: string;
    fixVersionId?: string;
    dueDate?: string;
  }): Promise<JiraIssueRecord>;
  updateIssue(
    issueKey: string,
    patch: {
      summary?: string;
      descriptionText?: string;
      labels?: string[];
      assigneeAccountId?: string | null;
      statusName?: string;
      fixVersionId?: string;
    },
  ): Promise<JiraIssueRecord>;
  addIssueLink(input: {
    outwardIssueKey: string;
    inwardIssueKey: string;
    linkTypeName?: string;
  }): Promise<void>;
  addComment(
    issueKey: string,
    bodyText: string,
  ): Promise<{ id: string; url: string; updatedAt: string }>;
  deleteIssue(issueKey: string): Promise<void>;
}

export interface ConfluencePort {
  probe(): Promise<ProbeResult>;
  canWriteSpace(spaceKey: string): Promise<boolean>;
  listSpaces(): Promise<Array<{ id: string; key: string; name: string }>>;
  getSpaceByKey(spaceKey: string): Promise<{ id: string; key: string; name: string } | undefined>;
  createSpace(input: { key: string; name: string; description?: string }): Promise<{
    id: string;
    key: string;
    name: string;
    url: string;
  }>;
  getPage(pageId: string): Promise<ConfluencePageRecord>;
  searchCql(cql: string, limit?: number): Promise<ConfluencePageRecord[]>;
  createPage(input: {
    spaceId: string;
    title: string;
    storageBody: string;
    parentId?: string;
  }): Promise<ConfluencePageRecord>;
  updatePage(input: {
    pageId: string;
    title: string;
    storageBody: string;
    nextVersionNumber: number;
    versionMessage?: string;
  }): Promise<ConfluencePageRecord>;
  deletePage(pageId: string): Promise<void>;
}

export interface JsmPort {
  probe(): Promise<ProbeResult>;
  listRecentRequests(projectKeys?: string[]): Promise<JsmRequestRecord[]>;
}

export interface TwgPort {
  probe(): Promise<ProbeResult>;
  getUserAssignedWork(accountId: string): Promise<SourceRef[]>;
  getUserAuthoredContent(accountId: string): Promise<SourceRef[]>;
  getRecentlyViewed(accountId: string): Promise<SourceRef[]>;
  getRelatedObjects(anchorIds: string[]): Promise<SourceRef[]>;
}

export interface LlmChatRequest {
  tier: 'haiku' | 'sonnet';
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  maxCompletionTokens?: number;
}

export interface LlmChatResult {
  text: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costUnits: number;
}

export interface LlmPort {
  probe(): Promise<ProbeResult>;
  chat(request: LlmChatRequest): Promise<LlmChatResult>;
}

export interface QueueMessage {
  [key: string]: unknown;
  kind: 'RUN_REHEARSAL_TEST' | 'RUN_BENCHMARK_JOB';
  payload: Record<string, unknown>;
}

export interface QueuePort {
  probe(): Promise<ProbeResult>;
  push(messages: QueueMessage[]): Promise<{ jobId?: string }>;
  publishRealtime(channel: string, payload: Record<string, unknown>): Promise<void>;
}

export interface AdapterBundle {
  jira: JiraPort;
  confluence: ConfluencePort;
  jsm: JsmPort;
  twg: TwgPort;
  llm: LlmPort;
  queue: QueuePort;
  probeAll(): Promise<CapabilityStatus[]>;
}
