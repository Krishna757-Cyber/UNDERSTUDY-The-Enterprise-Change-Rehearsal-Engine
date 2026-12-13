import { sha256Hex } from '../domain/hash';
import { SCHEMA_VERSION, type RetrievedVia, type SourceRef } from '../domain/types';
import type { ConfluencePageRecord, JiraIssueRecord, JsmRequestRecord } from './types';

export function mapJiraIssueToSourceRef(
  issue: JiraIssueRecord,
  retrievedVia: RetrievedVia = 'REST',
): SourceRef {
  const excerpt = `${issue.summary}\nStatus: ${issue.statusName}\n${issue.descriptionText}`.slice(
    0,
    1150,
  );
  return {
    schemaVersion: SCHEMA_VERSION,
    type: 'JIRA_ISSUE',
    id: issue.key,
    url: issue.url,
    title: `${issue.key}: ${issue.summary}`,
    version: issue.updatedAt,
    updatedAt: issue.updatedAt,
    excerptHash: sha256Hex(excerpt),
    retrievedVia,
    projectKey: issue.projectKey,
    excerpt,
  };
}

export function mapConfluencePageToSourceRef(
  page: ConfluencePageRecord,
  retrievedVia: RetrievedVia = 'REST',
): SourceRef {
  const excerpt = page.plainText.slice(0, 1150);
  return {
    schemaVersion: SCHEMA_VERSION,
    type: 'CONFLUENCE_PAGE',
    id: page.id,
    url: page.url,
    title: page.title,
    version: String(page.versionNumber),
    updatedAt: page.updatedAt,
    excerptHash: sha256Hex(excerpt),
    retrievedVia,
    spaceKey: page.spaceKey,
    excerpt,
  };
}

export function mapJsmRequestToSourceRef(req: JsmRequestRecord): SourceRef {
  const excerpt = `${req.issueKey}: ${req.summary} (${req.status})`.slice(0, 1150);
  return {
    schemaVersion: SCHEMA_VERSION,
    type: 'JSM_REQUEST',
    id: req.issueKey,
    url: req.url,
    title: `${req.issueKey}: ${req.summary}`,
    version: req.updatedAt,
    updatedAt: req.updatedAt,
    excerptHash: sha256Hex(excerpt),
    retrievedVia: 'REST',
    projectKey: req.projectKey,
    excerpt,
  };
}
