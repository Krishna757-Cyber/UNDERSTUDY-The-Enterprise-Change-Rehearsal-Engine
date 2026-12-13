import { sha256Hex } from '../domain/hash';
import {
  RULE_VERSION,
  SCHEMA_VERSION,
  verdictPlainLabelFor,
  type AxisState,
  type AxisVerdict,
  type Claim,
  type FootprintItem,
  type RehearsalRun,
  type RehearsalTest,
  type Scenario,
  type Verdict,
  type VerdictOverall,
  type VerdictReason,
} from '../domain/types';

export interface VerdictComputationInput {
  scenario: Scenario;
  claims: Claim[];
  tests: RehearsalTest[];
  latestRunsByTest: Map<string, RehearsalRun>;
  affectedAudienceIds: string[];
  footprintItems: FootprintItem[];
  hypothetical?: boolean;
  nowIso?: string;
}

export interface VerdictExplainTree {
  overall: VerdictOverall;
  plainLabel: Verdict['plainLabel'];
  hypothetical: boolean;
  axes: Array<{
    axis: 'truth' | 'reach' | 'continuity';
    required: boolean;
    state: AxisState;
    summaryCount: string;
    reasons: VerdictReason[];
  }>;
  formulaNote: string;
}

const AXIS_RANK: Record<AxisState, number> = {
  PASS: 0,
  NOT_ASSESSED: 1,
  REVIEW: 2,
  HOLD: 3,
};

function computeTruthAxis(claims: Claim[]): {
  axis: AxisVerdict;
  claimsHolding: number;
} {
  if (claims.length === 0) {
    return {
      axis: {
        state: 'NOT_ASSESSED',
        reasons: [
          {
            code: 'TRUTH_NO_CLAIMS',
            message: 'No claims or assumptions configured for this scenario.',
            refs: [],
            entityIds: [],
          },
        ],
        summaryCount: '0 of 0 claims assessed',
      },
      claimsHolding: 0,
    };
  }

  const holding = claims.filter((c) => c.status === 'HOLDS').length;
  const criticalBroken = claims.filter(
    (c) => c.criticality === 'CRITICAL' && c.status === 'BROKEN',
  );
  const criticalRisk = claims.filter(
    (c) => c.criticality === 'CRITICAL' && (c.status === 'AT_RISK' || c.status === 'UNVERIFIED'),
  );
  const importantBroken = claims.filter(
    (c) => c.criticality === 'IMPORTANT' && c.status === 'BROKEN',
  );

  const reasons: VerdictReason[] = [];
  for (const c of criticalBroken) {
    reasons.push({
      code: c.rules.some((r) => r.type === 'APPROVAL_GRANTED')
        ? 'TRUTH_CRITICAL_APPROVAL_BROKEN'
        : 'TRUTH_CRITICAL_BROKEN',
      message: `Critical claim broken: ${c.text}`,
      refs: [c.source],
      entityIds: [c.id],
    });
  }
  for (const c of criticalRisk) {
    reasons.push({
      code: c.status === 'UNVERIFIED' ? 'TRUTH_CRITICAL_UNVERIFIED' : 'TRUTH_CRITICAL_AT_RISK',
      message: `Critical claim ${c.status === 'UNVERIFIED' ? 'unverified' : 'at risk'}: ${c.text}`,
      refs: [c.source],
      entityIds: [c.id],
    });
  }
  for (const c of importantBroken) {
    reasons.push({
      code: 'TRUTH_IMPORTANT_BROKEN',
      message: `Important claim broken: ${c.text}`,
      refs: [c.source],
      entityIds: [c.id],
    });
  }

  let state: AxisState = 'PASS';
  if (criticalBroken.length > 0) {
    state = 'HOLD';
  } else if (criticalRisk.length > 0 || importantBroken.length > 0) {
    state = 'REVIEW';
  } else {
    reasons.push({
      code: 'TRUTH_ALL_HOLD',
      message: `All ${claims.length} claim(s) verified holding.`,
      refs: claims.slice(0, 3).map((c) => c.source),
      entityIds: claims.map((c) => c.id),
    });
  }

  return {
    axis: {
      state,
      reasons,
      summaryCount: `${holding} of ${claims.length} claims holding`,
    },
    claimsHolding: holding,
  };
}

function computeReachAxis(
  tests: RehearsalTest[],
  latestRunsByTest: Map<string, RehearsalRun>,
  affectedAudienceIds: string[],
): {
  axis: AxisVerdict;
  criticalPassed: number;
  criticalTotal: number;
} {
  const criticalTests = tests.filter((t) => t.criticality === 'CRITICAL');
  const importantTests = tests.filter((t) => t.criticality === 'IMPORTANT');

  const criticalPassed = criticalTests.filter(
    (t) => latestRunsByTest.get(t.id)?.outcome === 'PASS',
  ).length;

  if (tests.length === 0 || latestRunsByTest.size === 0) {
    return {
      axis: {
        state: 'NOT_ASSESSED',
        reasons: [
          {
            code: 'REACH_NO_RUNS',
            message: 'No audience rehearsal tests have completed yet.',
            refs: [],
            entityIds: tests.map((t) => t.id),
          },
        ],
        summaryCount: `0 of ${criticalTests.length} critical rehearsals passed`,
      },
      criticalPassed: 0,
      criticalTotal: criticalTests.length,
    };
  }

  const criticalFailed = criticalTests.filter((t) => {
    const o = latestRunsByTest.get(t.id)?.outcome;
    return o === 'FAIL_MISSING' || o === 'FAIL_CONFLICT';
  });
  const criticalInsufficient = criticalTests.filter((t) => {
    const o = latestRunsByTest.get(t.id)?.outcome;
    return o === 'INSUFFICIENT' || o === 'ERROR' || o === undefined;
  });
  const importantFailed = importantTests.filter((t) => {
    const o = latestRunsByTest.get(t.id)?.outcome;
    return o === 'FAIL_MISSING' || o === 'FAIL_CONFLICT';
  });

  const reasons: VerdictReason[] = [];
  for (const t of criticalFailed) {
    const run = latestRunsByTest.get(t.id);
    reasons.push({
      code: run?.outcome === 'FAIL_CONFLICT' ? 'REACH_CRITICAL_CONFLICT' : 'REACH_CRITICAL_MISSING',
      message: run?.summary ?? `Critical rehearsal failed: ${t.task}`,
      refs: run?.retrieved ?? [],
      entityIds: [t.id, ...(run ? [run.id] : [])],
    });
  }
  for (const t of importantFailed) {
    const run = latestRunsByTest.get(t.id);
    reasons.push({
      code: 'REACH_IMPORTANT_FAILED',
      message: run?.summary ?? `Important rehearsal failed: ${t.task}`,
      refs: run?.retrieved ?? [],
      entityIds: [t.id, ...(run ? [run.id] : [])],
    });
  }
  for (const t of criticalInsufficient) {
    const run = latestRunsByTest.get(t.id);
    reasons.push({
      code: 'REACH_CRITICAL_INSUFFICIENT',
      message: run
        ? `Critical rehearsal insufficient/error: ${t.task}`
        : `Critical rehearsal not yet run: ${t.task}`,
      refs: run?.retrieved ?? [],
      entityIds: [t.id],
    });
  }

  const coveredAudiences = new Set(
    Array.from(latestRunsByTest.values())
      .filter((r) => r.outcome !== 'ERROR')
      .map((r) => r.audienceId),
  );
  const allAffectedAudiencesRan = affectedAudienceIds.every((audId) => coveredAudiences.has(audId));
  const everyCritAndImpPassed =
    criticalTests.every((t) => latestRunsByTest.get(t.id)?.outcome === 'PASS') &&
    importantTests.every((t) => latestRunsByTest.get(t.id)?.outcome === 'PASS');

  let state: AxisState;
  if (criticalFailed.length > 0) {
    state = 'HOLD';
  } else if (importantFailed.length > 0 || criticalInsufficient.length > 0) {
    state = 'REVIEW';
  } else if (everyCritAndImpPassed && allAffectedAudiencesRan) {
    state = 'PASS';
    reasons.push({
      code: 'REACH_ALL_VERIFIED',
      message: `${criticalPassed} of ${criticalTests.length} critical rehearsals passed across all affected audiences.`,
      refs: Array.from(latestRunsByTest.values())
        .flatMap((r) => r.retrieved)
        .slice(0, 4),
      entityIds: tests.map((t) => t.id),
    });
  } else {
    state = 'NOT_ASSESSED';
    reasons.push({
      code: 'REACH_INCOMPLETE_COVERAGE',
      message: 'Not all affected audiences or required tests have completed a rehearsal run.',
      refs: [],
      entityIds: [],
    });
  }

  return {
    axis: {
      state,
      reasons,
      summaryCount: `${criticalPassed} of ${criticalTests.length} critical rehearsals passed`,
    },
    criticalPassed,
    criticalTotal: criticalTests.length,
  };
}

function computeContinuityAxis(
  required: boolean,
  footprintItems: FootprintItem[],
  tests: RehearsalTest[],
  latestRunsByTest: Map<string, RehearsalRun>,
): {
  axis: AxisVerdict;
  covered: number;
  total: number;
} {
  if (!required) {
    return {
      axis: {
        state: 'NOT_ASSESSED',
        reasons: [
          {
            code: 'CONTINUITY_NOT_REQUIRED',
            message: 'Continuity axis is optional and not enabled for this scenario.',
            refs: [],
            entityIds: [],
          },
        ],
        summaryCount: 'Not required',
      },
      covered: 0,
      total: 0,
    };
  }

  if (footprintItems.length === 0) {
    return {
      axis: {
        state: 'NOT_ASSESSED',
        reasons: [
          {
            code: 'CONTINUITY_NO_FOOTPRINT',
            message: 'No continuity footprint has been mapped yet.',
            refs: [],
            entityIds: [],
          },
        ],
        summaryCount: '0 of 0 items assessed',
      },
      covered: 0,
      total: 0,
    };
  }

  const singlePoints = footprintItems.filter((i) => i.coverage === 'SINGLE_POINT');
  const uncoveredSinglePoints = singlePoints.filter((i) => !i.hasHandoverCard);
  const coveredCount = footprintItems.filter(
    (i) => i.coverage === 'COVERED' || i.hasHandoverCard,
  ).length;

  const standInTests = tests.filter(
    (t) => t.origin === 'OWNER_ANSWER' || t.singlePointItemId !== undefined,
  );
  const failingCriticalDrills = uncoveredSinglePoints.filter((sp) => {
    if (sp.criticality !== 'CRITICAL') return false;
    const drill = standInTests.find((t) => t.singlePointItemId === sp.id);
    if (!drill) return false;
    const outcome = latestRunsByTest.get(drill.id)?.outcome;
    return outcome === 'FAIL_MISSING' || outcome === 'FAIL_CONFLICT';
  });

  const failingAnyDrill = standInTests.filter((t) => {
    const o = latestRunsByTest.get(t.id)?.outcome;
    return o === 'FAIL_MISSING' || o === 'FAIL_CONFLICT';
  });

  const reasons: VerdictReason[] = [];
  for (const sp of failingCriticalDrills) {
    reasons.push({
      code: 'CONTINUITY_CRITICAL_DRILL_FAILED',
      message: `Critical single point "${sp.source.title}" has no handover card and its stand-in drill failed.`,
      refs: [sp.source],
      entityIds: [sp.id],
    });
  }
  for (const sp of uncoveredSinglePoints) {
    if (failingCriticalDrills.some((f) => f.id === sp.id)) continue;
    reasons.push({
      code: 'CONTINUITY_SINGLE_POINT_UNCOVERED',
      message: `Single-point knowledge risk on "${sp.source.title}": ${sp.coverageReason}`,
      refs: [sp.source],
      entityIds: [sp.id],
    });
  }
  for (const t of failingAnyDrill) {
    if (t.singlePointItemId && failingCriticalDrills.some((f) => f.id === t.singlePointItemId)) {
      continue;
    }
    reasons.push({
      code: 'CONTINUITY_STANDIN_DRILL_FAILED',
      message: `Stand-in drill failed: ${t.task}`,
      refs: [],
      entityIds: [t.id],
    });
  }

  let state: AxisState;
  if (failingCriticalDrills.length > 0) {
    state = 'HOLD';
  } else if (uncoveredSinglePoints.length > 0 || failingAnyDrill.length > 0) {
    state = 'REVIEW';
  } else {
    state = 'PASS';
    reasons.push({
      code: 'CONTINUITY_ALL_COVERED',
      message: `All ${footprintItems.length} mapped footprint items have backup or handover coverage.`,
      refs: footprintItems.slice(0, 3).map((i) => i.source),
      entityIds: footprintItems.map((i) => i.id),
    });
  }

  return {
    axis: {
      state,
      reasons,
      summaryCount: `${coveredCount} of ${footprintItems.length} footprint items covered`,
    },
    covered: coveredCount,
    total: footprintItems.length,
  };
}

/**
 * Pure deterministic verdict calculation over stored claims, rehearsal runs, and footprint.
 */
export function computeVerdict(input: VerdictComputationInput): Verdict {
  const continuityRequired =
    input.scenario.requiredAxes.includes('continuity') || input.scenario.kind === 'TRANSITION';
  const standInIds = new Set(
    input.scenario.audiences.filter((a) => a.kind === 'STAND_IN').map((a) => a.id),
  );
  const effectiveReachAudiences = input.affectedAudienceIds.filter(
    (id) =>
      !standInIds.has(id) || continuityRequired || input.tests.some((t) => t.audienceId === id),
  );
  const truthRes = computeTruthAxis(input.claims);
  const reachRes = computeReachAxis(input.tests, input.latestRunsByTest, effectiveReachAudiences);
  const continuityRes = computeContinuityAxis(
    continuityRequired,
    input.footprintItems,
    input.tests,
    input.latestRunsByTest,
  );

  const requiredStates: AxisState[] = [];
  if (input.scenario.requiredAxes.includes('truth')) requiredStates.push(truthRes.axis.state);
  if (input.scenario.requiredAxes.includes('reach')) requiredStates.push(reachRes.axis.state);
  if (continuityRequired) requiredStates.push(continuityRes.axis.state);

  let worstState: AxisState = 'PASS';
  for (const st of requiredStates) {
    if (AXIS_RANK[st] > AXIS_RANK[worstState]) worstState = st;
  }

  let overall: VerdictOverall;
  switch (worstState) {
    case 'HOLD':
      overall = 'HOLD';
      break;
    case 'REVIEW':
      overall = 'REVIEW';
      break;
    case 'NOT_ASSESSED':
      overall = 'INSUFFICIENT_EVIDENCE';
      break;
    case 'PASS':
      overall = 'GO';
      break;
  }

  const inputsHash = sha256Hex({
    ruleVersion: RULE_VERSION,
    claims: input.claims
      .map((c) => ({ id: c.id, status: c.status, rev: c.source.version }))
      .sort((a, b) => a.id.localeCompare(b.id)),
    runs: Array.from(input.latestRunsByTest.values())
      .map((r) => ({
        testId: r.testId,
        outcome: r.outcome,
        retrieved: r.retrieved.map((s) => `${s.id}@${s.version}`),
      }))
      .sort((a, b) => a.testId.localeCompare(b.testId)),
    footprint: input.footprintItems
      .map((f) => ({ id: f.id, coverage: f.coverage, card: f.hasHandoverCard }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  });

  return {
    schemaVersion: SCHEMA_VERSION,
    scenarioId: input.scenario.id,
    computedAt: input.nowIso ?? new Date().toISOString(),
    ruleVersion: RULE_VERSION,
    inputsHash,
    axes: {
      truth: truthRes.axis,
      reach: reachRes.axis,
      continuity: continuityRes.axis,
    },
    overall,
    plainLabel: verdictPlainLabelFor(overall),
    hypothetical: Boolean(input.hypothetical),
    counts: {
      claimsHolding: truthRes.claimsHolding,
      claimsTotal: input.claims.length,
      criticalRehearsalsPassed: reachRes.criticalPassed,
      criticalRehearsalsTotal: reachRes.criticalTotal,
      singlePointsCovered: continuityRes.covered,
      singlePointsTotal: continuityRes.total,
    },
    formulaNote:
      'Overall = worst required axis (HOLD > REVIEW > INSUFFICIENT_EVIDENCE > GO). Counts reflect raw verified claims, critical rehearsal runs, and footprint coverage — never opaque risk percentages.',
  };
}

export function explainVerdict(verdict: Verdict, scenario: Scenario): VerdictExplainTree {
  const continuityRequired =
    scenario.requiredAxes.includes('continuity') || scenario.kind === 'TRANSITION';
  return {
    overall: verdict.overall,
    plainLabel: verdict.plainLabel,
    hypothetical: verdict.hypothetical,
    axes: [
      {
        axis: 'truth',
        required: scenario.requiredAxes.includes('truth'),
        state: verdict.axes.truth.state,
        summaryCount: verdict.axes.truth.summaryCount,
        reasons: verdict.axes.truth.reasons,
      },
      {
        axis: 'reach',
        required: scenario.requiredAxes.includes('reach'),
        state: verdict.axes.reach.state,
        summaryCount: verdict.axes.reach.summaryCount,
        reasons: verdict.axes.reach.reasons,
      },
      {
        axis: 'continuity',
        required: continuityRequired,
        state: verdict.axes.continuity.state,
        summaryCount: verdict.axes.continuity.summaryCount,
        reasons: verdict.axes.continuity.reasons,
      },
    ],
    formulaNote: verdict.formulaNote,
  };
}
