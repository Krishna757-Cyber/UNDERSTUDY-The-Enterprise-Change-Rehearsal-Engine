import {
  type Audience,
  type Claim,
  type RehearsalRun,
  type RehearsalTest,
  type RetrievedVia,
  type Scenario,
  type SourceRef,
} from '../domain/types';
import {
  mapConfluencePageToSourceRef,
  mapJiraIssueToSourceRef,
  type ConfluencePort,
  type JiraPort,
  type TwgPort,
} from '../adapters';
import { isSourceInAudienceScope } from './rehearsalEngine';

export interface ImpactEdge {
  fromId: string;
  toId: string;
  label: string;
  provenance: RetrievedVia;
}

export interface ImpactMapResult {
  nodes: SourceRef[];
  edges: ImpactEdge[];
  affectedAudienceIds: string[];
}

export interface ReachMatrixCell {
  audienceId: string;
  audienceLabel: string;
  testId: string;
  task: string;
  criticality: RehearsalTest['criticality'];
  outcome: RehearsalRun['outcome'] | 'NOT_RUN';
  runId?: string;
}

export async function buildImpactMap(
  scenario: Scenario,
  claims: Claim[],
  actingAccountId: string,
  deps: { jira: JiraPort; confluence: ConfluencePort; twg: TwgPort },
): Promise<ImpactMapResult> {
  const nodes = new Map<string, SourceRef>();
  const edges: ImpactEdge[] = [];

  for (const issueKey of scenario.anchors.issueKeys.slice(0, 12)) {
    try {
      const issue = await deps.jira.getIssue(issueKey);
      const ref = mapJiraIssueToSourceRef(issue, 'REST');
      nodes.set(ref.id, ref);
      edges.push({ fromId: scenario.id, toId: ref.id, label: 'anchor', provenance: 'APP' });
      for (const link of issue.links.slice(0, 6)) {
        try {
          const linked = await deps.jira.getIssue(link.linkedIssueKey);
          const lRef = mapJiraIssueToSourceRef(linked, 'REST');
          nodes.set(lRef.id, lRef);
          edges.push({ fromId: ref.id, toId: lRef.id, label: link.typeName, provenance: 'REST' });
        } catch {
          // Skip unreadable linked issue.
        }
      }
    } catch {
      // Skip unreadable anchor.
    }
  }

  for (const pageId of scenario.anchors.confluencePageIds.slice(0, 10)) {
    try {
      const page = await deps.confluence.getPage(pageId);
      const ref = mapConfluencePageToSourceRef(page, 'REST');
      nodes.set(ref.id, ref);
      edges.push({ fromId: scenario.id, toId: ref.id, label: 'decision/doc', provenance: 'APP' });
    } catch {
      // Skip unreadable page.
    }
  }

  for (const claim of claims) {
    nodes.set(claim.source.id, claim.source);
    edges.push({
      fromId: claim.id,
      toId: claim.source.id,
      label: 'claim_source',
      provenance: claim.source.retrievedVia,
    });
  }

  try {
    const twgRefs = await deps.twg.getUserAssignedWork(actingAccountId);
    for (const ref of twgRefs.slice(0, 10)) {
      if (!nodes.has(ref.id)) nodes.set(ref.id, ref);
      edges.push({ fromId: scenario.id, toId: ref.id, label: 'twg_neighbor', provenance: 'TWG' });
    }
  } catch {
    // TWG optional fallback already logged in capability probe.
  }

  const allNodes = Array.from(nodes.values());
  const affectedAudienceIds = scenario.audiences
    .filter((aud: Audience) => allNodes.some((n) => isSourceInAudienceScope(n, aud.scope)))
    .map((a) => a.id);

  return {
    nodes: allNodes,
    edges,
    affectedAudienceIds:
      affectedAudienceIds.length > 0 ? affectedAudienceIds : scenario.audiences.map((a) => a.id),
  };
}

export function buildReachMatrix(
  scenario: Scenario,
  tests: RehearsalTest[],
  latestRunsByTest: Map<string, RehearsalRun>,
): ReachMatrixCell[] {
  const audMap = new Map(scenario.audiences.map((a) => [a.id, a]));
  return tests.map((t) => {
    const aud = audMap.get(t.audienceId);
    const run = latestRunsByTest.get(t.id);
    return {
      audienceId: t.audienceId,
      audienceLabel: aud?.label ?? t.audienceId,
      testId: t.id,
      task: t.task,
      criticality: t.criticality,
      outcome: run?.outcome ?? 'NOT_RUN',
      ...(run ? { runId: run.id } : {}),
    };
  });
}
