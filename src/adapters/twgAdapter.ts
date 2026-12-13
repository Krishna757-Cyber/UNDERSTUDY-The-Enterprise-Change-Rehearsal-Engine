import api, { route } from '@forge/api';
import { sha256Hex } from '../domain/hash';
import { SCHEMA_VERSION, type SourceRef } from '../domain/types';
import type { ProbeResult, TwgPort } from './types';

interface TwgEdgeNode {
  id?: string;
  title?: string;
  name?: string;
  url?: string;
  updatedAt?: string;
  __typename?: string;
  space?: { key?: string; name?: string };
}

interface TwgConnection {
  edges?: Array<{ node?: TwgEdgeNode }>;
  pageInfo?: { hasNextPage?: boolean; endCursor?: string };
}

const ASSIGNED_WORK_QUERY = `
  query UnderstudyAssignedWork($userId: ID!, $first: Int!, $after: String) {
    atlassianUserAssignedJiraWorkItems(userId: $userId, first: $first, after: $after) {
      edges {
        node {
          id
          title
          url
          updatedAt
        }
      }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

const USER_CONTENT_QUERY = `
  query UnderstudyUserContent($userId: ID!, $first: Int!, $after: String) {
    atlassianUserContent(userId: $userId, first: $first, after: $after) {
      edges {
        node {
          __typename
          ... on ConfluencePage {
            id
            title
            url
            updatedAt
            space { key name }
          }
        }
      }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

const RECENTLY_VIEWED_QUERY = `
  query UnderstudyRecentlyViewed($userId: ID!, $first: Int!, $after: String) {
    atlassianUserRecentlyViewed(userId: $userId, since: "P30D", first: $first, after: $after) {
      edges {
        node {
          __typename
          ... on ConfluencePage {
            id
            title
            url
            updatedAt
            space { key name }
          }
          ... on JiraWorkItem {
            id
            title
            url
            updatedAt
          }
        }
      }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

function toUserAri(accountId: string): string {
  return accountId.startsWith('ari:') ? accountId : `ari:cloud:identity::user/${accountId}`;
}

function mapTwgNode(node: TwgEdgeNode, defaultType: SourceRef['type']): SourceRef | undefined {
  if (!node.id) return undefined;
  const isPage = node.__typename === 'ConfluencePage' || defaultType === 'CONFLUENCE_PAGE';
  const title = node.title ?? node.name ?? node.id;
  return {
    schemaVersion: SCHEMA_VERSION,
    type: isPage ? 'CONFLUENCE_PAGE' : 'TWG_OBJECT',
    id: node.id,
    url: node.url ?? '',
    title,
    version: node.updatedAt ?? 'twg-1',
    updatedAt: node.updatedAt ?? new Date().toISOString(),
    excerptHash: sha256Hex({ id: node.id, title }),
    retrievedVia: 'TWG',
    ...(node.space?.key ? { spaceKey: node.space.key } : {}),
  };
}

export class TeamworkGraphAdapter implements TwgPort {
  private lastProbeOk: boolean | null = null;

  private async runCuratedQuery(
    query: string,
    variables: Record<string, unknown>,
  ): Promise<Record<string, unknown> | undefined> {
    const res = await api.asUser().requestTeamworkGraph(query, variables);
    if (!res.ok) return undefined;
    const payload = (await res.json()) as {
      data?: Record<string, unknown>;
      errors?: Array<{ message?: string }>;
    };
    if (payload.errors && payload.errors.length > 0 && !payload.data) {
      return undefined;
    }
    return payload.data;
  }

  public async probe(): Promise<ProbeResult> {
    try {
      const meRes = await api.asUser().requestJira(route`/rest/api/3/myself`);
      if (!meRes.ok) {
        this.lastProbeOk = false;
        return {
          ok: false,
          state: 'FALLBACK',
          detail:
            'Cannot resolve current user ARI for Teamwork Graph probe; using REST link fallback',
        };
      }
      const me = (await meRes.json()) as { accountId: string };
      const data = await this.runCuratedQuery(RECENTLY_VIEWED_QUERY, {
        userId: toUserAri(me.accountId),
        first: 3,
      });
      if (data && 'atlassianUserRecentlyViewed' in data) {
        this.lastProbeOk = true;
        return {
          ok: true,
          state: 'LIVE',
          detail: 'Teamwork Graph curated query (atlassianUserRecentlyViewed) verified as user',
        };
      }
      this.lastProbeOk = false;
      return {
        ok: false,
        state: 'FALLBACK',
        detail:
          'Teamwork Graph schema unavailable or unprovisioned on site; using Jira/Confluence REST fallback',
      };
    } catch (err) {
      this.lastProbeOk = false;
      return {
        ok: false,
        state: 'FALLBACK',
        detail: `Teamwork Graph fallback active: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  private async paginateConnection(
    query: string,
    rootField: string,
    accountId: string,
    defaultType: SourceRef['type'],
  ): Promise<SourceRef[]> {
    if (this.lastProbeOk === false) return [];
    const results: SourceRef[] = [];
    let after: string | undefined;
    let pages = 0;
    try {
      do {
        const data = await this.runCuratedQuery(query, {
          userId: toUserAri(accountId),
          first: 20,
          ...(after ? { after } : {}),
        });
        const conn = data?.[rootField] as TwgConnection | undefined;
        if (!conn) break;
        for (const edge of conn.edges ?? []) {
          if (edge.node) {
            const ref = mapTwgNode(edge.node, defaultType);
            if (ref) results.push(ref);
          }
        }
        after = conn.pageInfo?.hasNextPage ? conn.pageInfo.endCursor : undefined;
        pages += 1;
      } while (after && pages < 3);
      return results;
    } catch {
      return results;
    }
  }

  public async getUserAssignedWork(accountId: string): Promise<SourceRef[]> {
    return this.paginateConnection(
      ASSIGNED_WORK_QUERY,
      'atlassianUserAssignedJiraWorkItems',
      accountId,
      'TWG_OBJECT',
    );
  }

  public async getUserAuthoredContent(accountId: string): Promise<SourceRef[]> {
    return this.paginateConnection(
      USER_CONTENT_QUERY,
      'atlassianUserContent',
      accountId,
      'CONFLUENCE_PAGE',
    );
  }

  public async getRecentlyViewed(accountId: string): Promise<SourceRef[]> {
    return this.paginateConnection(
      RECENTLY_VIEWED_QUERY,
      'atlassianUserRecentlyViewed',
      accountId,
      'TWG_OBJECT',
    );
  }

  public async getRelatedObjects(_anchorIds: string[]): Promise<SourceRef[]> {
    // Curated queries require user ARI; anchor-to-anchor graph traversal uses
    // Confluence/Jira REST link expansion until persisted Cypher is provisioned.
    return [];
  }
}
