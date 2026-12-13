import { describe, expect, it } from 'vitest';
import {
  RULE_VERSION,
  SCHEMA_VERSION,
  type Claim,
  type FootprintItem,
  type RehearsalRun,
  type RehearsalTest,
  type Scenario,
  type SourceRef,
} from '../src/domain/types';
import {
  buildConsequenceMap,
  computeVerdict,
  explainVerdict,
  planPathToGo,
  whatIf,
  type ScenarioEvaluationState,
} from '../src/engines';

const REF: SourceRef = {
  schemaVersion: SCHEMA_VERSION,
  type: 'CONFLUENCE_PAGE',
  id: 'pg-1',
  url: 'https://demo.atlassian.net/wiki/pages/pg-1',
  title: 'DEC-024',
  version: '1',
  updatedAt: '2026-12-13T00:00:00Z',
  excerptHash: 'abc',
  retrievedVia: 'REST',
  spaceKey: 'UDEMO',
};

function makeScenario(requiredAxes: Scenario['requiredAxes'] = ['truth', 'reach']): Scenario {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: 'scn-1',
    kind: 'RELEASE',
    title: 'Payments 3.2 Launch',
    anchors: {
      epicKeys: [],
      issueKeys: ['PAY-1'],
      confluencePageIds: ['pg-1'],
      subjectAccountId: 'u-lead',
    },
    audiences: [
      {
        id: 'aud-support',
        kind: 'SUPPORT',
        label: 'Support',
        scope: { confluenceSpaceKeys: ['UDEMO'], jiraProjectKeys: [], jsmProjectKeys: [] },
      },
      {
        id: 'aud-oncall',
        kind: 'ONCALL',
        label: 'On-call',
        scope: { confluenceSpaceKeys: ['UDEMO'], jiraProjectKeys: [], jsmProjectKeys: [] },
      },
    ],
    requiredAxes,
    escalationCommentsEnabled: false,
    createdBy: 'u-lead',
    createdAt: '2026-12-13T00:00:00Z',
    status: 'ACTIVE',
  };
}

function makeClaim(id: string, criticality: Claim['criticality'], status: Claim['status']): Claim {
  return {
    schemaVersion: SCHEMA_VERSION,
    id,
    scenarioId: 'scn-1',
    text: `Claim ${id}`,
    criticality,
    source: { ...REF, capturedRevision: '1' },
    ownerAccountId: 'u-lead',
    rules: [{ id: `r-${id}`, type: 'OWNER_ASSIGNED', issueKey: 'PAY-1' }],
    status,
    lastCheckedAt: '2026-12-13T00:00:00Z',
  };
}

function makeTest(
  id: string,
  audienceId: string,
  criticality: RehearsalTest['criticality'],
  singlePointItemId?: string,
): RehearsalTest {
  return {
    schemaVersion: SCHEMA_VERSION,
    id,
    scenarioId: 'scn-1',
    audienceId,
    task: `Task ${id}`,
    requiredFacts: [{ id: 'f1', label: 'Required fact' }],
    criticality,
    origin: singlePointItemId ? 'OWNER_ANSWER' : 'TEMPLATE',
    ...(singlePointItemId ? { singlePointItemId } : {}),
    editable: true,
  };
}

function makeRun(
  testId: string,
  audienceId: string,
  outcome: RehearsalRun['outcome'],
): RehearsalRun {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: `run-${testId}`,
    scenarioId: 'scn-1',
    testId,
    audienceId,
    startedAt: '2026-12-13T00:00:00Z',
    finishedAt: '2026-12-13T00:00:05Z',
    actingAccountId: 'u-lead',
    retrieved: [REF],
    modelMetadata: {
      provider: 'forge-llm',
      model: 'haiku',
      promptVersion: '1',
      ruleVersion: RULE_VERSION,
      inputTokens: 10,
      outputTokens: 10,
    },
    factFindings: [
      {
        factId: 'f1',
        factLabel: 'Required fact',
        status: outcome === 'PASS' ? 'SUPPORTED' : 'MISSING',
        verifiedQuotes: [],
      },
    ],
    outcome,
    missingContext:
      outcome === 'PASS'
        ? []
        : [
            {
              id: 'mc-1',
              factId: 'f1',
              description: 'Missing fact',
              suggestedArtifact: 'FAQ',
              placementHint: 'UDEMO',
            },
          ],
    cacheHit: false,
    costUnits: 0.001,
    summary: `Outcome ${outcome}`,
  };
}

describe('Verdict engine table-driven rules', () => {
  const scn = makeScenario(['truth', 'reach', 'continuity']);
  const tests = [
    makeTest('t1', 'aud-support', 'CRITICAL'),
    makeTest('t2', 'aud-oncall', 'IMPORTANT'),
  ];
  const passRuns = new Map<string, RehearsalRun>([
    ['t1', makeRun('t1', 'aud-support', 'PASS')],
    ['t2', makeRun('t2', 'aud-oncall', 'PASS')],
  ]);
  const coveredFp: FootprintItem[] = [
    {
      schemaVersion: SCHEMA_VERSION,
      id: 'fp-1',
      scenarioId: 'scn-1',
      subjectAccountId: 'u-lead',
      source: REF,
      role: 'OWNER',
      coverage: 'COVERED',
      coverageReason: 'Backed up',
      criticality: 'CRITICAL',
      hasHandoverCard: true,
    },
  ];

  it.each([
    {
      name: 'All axes passing yields GO / Ready',
      claims: [makeClaim('c1', 'CRITICAL', 'HOLDS')],
      runs: passRuns,
      fp: coveredFp,
      expectedOverall: 'GO',
      expectedLabel: 'Ready',
    },
    {
      name: 'Critical broken claim yields HOLD / Not ready',
      claims: [makeClaim('c1', 'CRITICAL', 'BROKEN')],
      runs: passRuns,
      fp: coveredFp,
      expectedOverall: 'HOLD',
      expectedLabel: 'Not ready',
    },
    {
      name: 'Critical AT_RISK claim yields REVIEW / Ready with conditions',
      claims: [makeClaim('c1', 'CRITICAL', 'AT_RISK')],
      runs: passRuns,
      fp: coveredFp,
      expectedOverall: 'REVIEW',
      expectedLabel: 'Ready with conditions',
    },
    {
      name: 'Critical rehearsal FAIL_MISSING yields HOLD / Not ready',
      claims: [makeClaim('c1', 'CRITICAL', 'HOLDS')],
      runs: new Map([
        ['t1', makeRun('t1', 'aud-support', 'FAIL_MISSING')],
        ['t2', makeRun('t2', 'aud-oncall', 'PASS')],
      ]),
      fp: coveredFp,
      expectedOverall: 'HOLD',
      expectedLabel: 'Not ready',
    },
    {
      name: 'Important rehearsal FAIL_MISSING yields REVIEW / Ready with conditions',
      claims: [makeClaim('c1', 'CRITICAL', 'HOLDS')],
      runs: new Map([
        ['t1', makeRun('t1', 'aud-support', 'PASS')],
        ['t2', makeRun('t2', 'aud-oncall', 'FAIL_MISSING')],
      ]),
      fp: coveredFp,
      expectedOverall: 'REVIEW',
      expectedLabel: 'Ready with conditions',
    },
    {
      name: 'Critical rehearsal INSUFFICIENT yields REVIEW',
      claims: [makeClaim('c1', 'CRITICAL', 'HOLDS')],
      runs: new Map([
        ['t1', makeRun('t1', 'aud-support', 'INSUFFICIENT')],
        ['t2', makeRun('t2', 'aud-oncall', 'PASS')],
      ]),
      fp: coveredFp,
      expectedOverall: 'REVIEW',
      expectedLabel: 'Ready with conditions',
    },
    {
      name: 'Uncovered single point without failed drill yields REVIEW',
      claims: [makeClaim('c1', 'CRITICAL', 'HOLDS')],
      runs: passRuns,
      fp: [{ ...coveredFp[0]!, coverage: 'SINGLE_POINT' as const, hasHandoverCard: false }],
      expectedOverall: 'REVIEW',
      expectedLabel: 'Ready with conditions',
    },
    {
      name: "No claims or runs yields INSUFFICIENT_EVIDENCE / Can't tell yet",
      claims: [],
      runs: new Map(),
      fp: [],
      expectedOverall: 'INSUFFICIENT_EVIDENCE',
      expectedLabel: "Can't tell yet",
    },
  ])('$name', ({ claims, runs, fp, expectedOverall, expectedLabel }) => {
    const verdict = computeVerdict({
      scenario: scn,
      claims,
      tests,
      latestRunsByTest: runs,
      affectedAudienceIds: ['aud-support', 'aud-oncall'],
      footprintItems: fp,
    });
    expect(verdict.overall).toBe(expectedOverall);
    expect(verdict.plainLabel).toBe(expectedLabel);
    const tree = explainVerdict(verdict, scn);
    expect(tree.axes).toHaveLength(3);
  });

  it('marks Continuity HOLD when critical single point lacks card and stand-in drill fails', () => {
    const sp: FootprintItem = {
      schemaVersion: SCHEMA_VERSION,
      id: 'fp-sp',
      scenarioId: 'scn-1',
      subjectAccountId: 'u-lead',
      source: REF,
      role: 'SOLE_CONTRIBUTOR',
      coverage: 'SINGLE_POINT',
      coverageReason: 'Sole contributor',
      criticality: 'CRITICAL',
      hasHandoverCard: false,
    };
    const drill = makeTest('t-drill', 'aud-oncall', 'CRITICAL', 'fp-sp');
    const verdict = computeVerdict({
      scenario: scn,
      claims: [makeClaim('c1', 'CRITICAL', 'HOLDS')],
      tests: [...tests, drill],
      latestRunsByTest: new Map([
        ...passRuns,
        ['t-drill', makeRun('t-drill', 'aud-oncall', 'FAIL_MISSING')],
      ]),
      affectedAudienceIds: ['aud-support', 'aud-oncall'],
      footprintItems: [sp],
    });
    expect(verdict.axes.continuity.state).toBe('HOLD');
    expect(verdict.overall).toBe('HOLD');
  });
});

describe('Consequence Map, Path to Go & What-if property invariants', () => {
  it('satisfies determinism, non-phantom entities, human flags, non-persistence, and full resolution -> GO', () => {
    const scn = makeScenario(['truth', 'reach', 'continuity']);
    const sp: FootprintItem = {
      schemaVersion: SCHEMA_VERSION,
      id: 'fp-1',
      scenarioId: 'scn-1',
      subjectAccountId: 'u-lead',
      source: REF,
      role: 'SOLE_CONTRIBUTOR',
      coverage: 'SINGLE_POINT',
      coverageReason: 'Sole contributor',
      criticality: 'CRITICAL',
      hasHandoverCard: false,
    };
    const state: ScenarioEvaluationState = {
      scenario: scn,
      claims: [
        makeClaim('c-broken', 'CRITICAL', 'BROKEN'),
        {
          ...makeClaim('c-appr', 'CRITICAL', 'AT_RISK'),
          rules: [
            {
              id: 'r-app',
              type: 'APPROVAL_GRANTED',
              issueKey: 'PAY-99',
              approvedStatuses: ['Done'],
              approvedLabels: ['approved'],
              requiredApproverAccountIds: [],
              approvalWindowDays: 2,
            },
          ],
        },
      ],
      tests: [makeTest('t1', 'aud-support', 'CRITICAL'), makeTest('t2', 'aud-oncall', 'CRITICAL')],
      latestRunsByTest: new Map([
        ['t1', makeRun('t1', 'aud-support', 'FAIL_MISSING')],
        ['t2', makeRun('t2', 'aud-oncall', 'PASS')],
      ]),
      affectedAudienceIds: ['aud-support', 'aud-oncall'],
      footprintItems: [sp],
      repairs: [],
    };

    const consequences = buildConsequenceMap(state);
    expect(consequences.some((c) => c.summary.includes('cannot currently'))).toBe(true);
    expect(consequences.some((c) => c.blockerKind === 'APPROVAL')).toBe(true);

    const plan1 = planPathToGo(state);
    const plan2 = planPathToGo(state);
    expect(plan1).toEqual(plan2); // Deterministic

    const knownIds = new Set([
      ...state.claims.map((c) => c.id),
      ...state.tests.map((t) => t.id),
      ...state.footprintItems.map((f) => f.id),
    ]);
    for (const step of plan1) {
      expect(knownIds.has(step.blockerId)).toBe(true);
      for (const id of step.wouldResolve) {
        expect(knownIds.has(id)).toBe(true);
      }
      if (
        step.action.includes('approval') ||
        step.action.includes('Approve') ||
        step.action.includes('handover')
      ) {
        expect(step.requiresHuman).toBe(true);
      }
    }

    // Applying all suggested resolutions yields GO and stays hypothetical
    const fixes = plan1.flatMap((s) =>
      s.wouldResolve.map((entityId) => ({
        kind: state.claims.some((c) => c.id === entityId)
          ? ('RESOLVE_CLAIM' as const)
          : state.tests.some((t) => t.id === entityId)
            ? ('PASS_TEST' as const)
            : ('COVER_FOOTPRINT' as const),
        entityId,
      })),
    );
    const simulated = whatIf(state, fixes);
    expect(simulated.hypothetical).toBe(true);
    expect(simulated.overall).toBe('GO');
    expect(simulated.plainLabel).toBe('Ready');
  });
});
