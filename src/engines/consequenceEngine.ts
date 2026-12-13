import { deterministicId } from '../domain/hash';
import type {
  Claim,
  ConsequenceItem,
  FootprintItem,
  PathToGoStep,
  RehearsalRun,
  RehearsalTest,
  RepairProposal,
  Scenario,
  Verdict,
} from '../domain/types';
import { computeVerdict } from './verdictEngine';

export interface ScenarioEvaluationState {
  scenario: Scenario;
  claims: Claim[];
  tests: RehearsalTest[];
  latestRunsByTest: Map<string, RehearsalRun>;
  affectedAudienceIds: string[];
  footprintItems: FootprintItem[];
  repairs: RepairProposal[];
}

export interface HypotheticalFix {
  kind: 'RESOLVE_CLAIM' | 'PASS_TEST' | 'COVER_FOOTPRINT';
  entityId: string;
}

/**
 * Deterministically builds the Consequence Map from stored failed runs, claims/approvals,
 * and uncovered single points. Never invokes an LLM and never predicts future outcomes.
 */
export function buildConsequenceMap(state: ScenarioEvaluationState): ConsequenceItem[] {
  const consequences: ConsequenceItem[] = [];
  const audMap = new Map(state.scenario.audiences.map((a) => [a.id, a]));

  // 1. Claims (including approvals) that are BROKEN, AT_RISK, or UNVERIFIED
  for (const claim of state.claims) {
    if (claim.status === 'HOLDS') continue;
    const isApproval = claim.rules.some((r) => r.type === 'APPROVAL_GRANTED');
    consequences.push({
      id: claim.id,
      blockerKind: isApproval ? 'APPROVAL' : 'CLAIM',
      summary: isApproval
        ? `Release cannot currently proceed without approval: ${claim.text}`
        : `Assumption cannot currently be relied on (${claim.status}): ${claim.text}`,
      audiences: ['Leadership'],
      missingFacts: [claim.lastDetail ?? claim.text],
      linkedRefs: [claim.source],
      owners: [claim.ownerAccountId],
      evidenceRefs: [claim.source],
    });
  }

  // 2. Failed or insufficient rehearsals
  for (const test of state.tests) {
    const run = state.latestRunsByTest.get(test.id);
    if (!run) continue;
    if (run.outcome === 'PASS') continue;
    const aud = audMap.get(test.audienceId);
    const audLabel = aud?.label ?? test.audienceId;
    const missingFacts = run.factFindings
      .filter((f) => f.status !== 'SUPPORTED')
      .map((f) => f.factLabel);

    consequences.push({
      id: test.id,
      blockerKind: 'TEST',
      summary:
        run.outcome === 'FAIL_CONFLICT'
          ? `${audLabel} cannot currently reconcile conflicting guidance for: ${missingFacts.join(', ') || test.task}`
          : `${audLabel} cannot currently verify: ${missingFacts.join(', ') || test.task}`,
      audiences: [audLabel],
      missingFacts,
      linkedRefs: run.retrieved,
      owners: [run.actingAccountId],
      evidenceRefs: run.retrieved,
    });
  }

  // 3. Uncovered single points when Continuity is required
  const continuityReq =
    state.scenario.requiredAxes.includes('continuity') || state.scenario.kind === 'TRANSITION';
  if (continuityReq) {
    for (const item of state.footprintItems) {
      if (item.coverage === 'SINGLE_POINT' && !item.hasHandoverCard) {
        consequences.push({
          id: item.id,
          blockerKind: 'SINGLE_POINT',
          summary: `Stand-in cannot currently cover "${item.source.title}": ${item.coverageReason}`,
          audiences: ['Stand-in'],
          missingFacts: [item.coverageReason],
          linkedRefs: [item.source],
          owners: [item.subjectAccountId],
          evidenceRefs: [item.source],
        });
      }
    }
  }

  return consequences;
}

/**
 * Pure deterministic Path to Go planner returning ordered owner-grouped steps.
 */
export function planPathToGo(state: ScenarioEvaluationState): PathToGoStep[] {
  const steps: PathToGoStep[] = [];
  const audMap = new Map(state.scenario.audiences.map((a) => [a.id, a]));
  const continuityReq =
    state.scenario.requiredAxes.includes('continuity') || state.scenario.kind === 'TRANSITION';

  // 1. Claims & Approvals
  for (const claim of state.claims) {
    if (claim.status === 'HOLDS') continue;
    const isApproval = claim.rules.some((r) => r.type === 'APPROVAL_GRANTED');
    const stepId = deterministicId('p2g', { kind: 'claim', id: claim.id });
    steps.push({
      id: stepId,
      blockerId: claim.id,
      action: isApproval
        ? `Obtain human approval for "${claim.text}" (${claim.source.id})`
        : `Revalidate or update claim "${claim.text}" (${claim.status})`,
      owner: claim.ownerAccountId,
      dependsOn: [],
      requiresHuman: true,
      wouldResolve: [claim.id],
    });
  }

  // 2. Failed / Insufficient Tests
  for (const test of state.tests) {
    const run = state.latestRunsByTest.get(test.id);
    if (!run || run.outcome === 'PASS') continue;
    const audLabel = audMap.get(test.audienceId)?.label ?? test.audienceId;
    const repair = state.repairs.find((r) => r.runIds.includes(run.id) && r.status !== 'REJECTED');
    const approveStepId = deterministicId('p2g', { kind: 'repair', id: test.id });
    const rerunStepId = deterministicId('p2g', { kind: 'rerun', id: test.id });

    steps.push({
      id: approveStepId,
      blockerId: test.id,
      action: repair
        ? `Review & approve Repair "${repair.title}" for ${audLabel}`
        : `Prepare & approve repair content for ${audLabel}: ${test.task}`,
      owner: state.scenario.createdBy,
      dependsOn: [],
      requiresHuman: true,
      wouldResolve: [],
    });

    steps.push({
      id: rerunStepId,
      blockerId: test.id,
      action: `Re-run rehearsal "${test.task}" for ${audLabel}`,
      owner: 'Understudy Rehearsal Harness',
      dependsOn: [approveStepId],
      requiresHuman: false,
      wouldResolve: [test.id],
    });
  }

  // 3. Continuity single points (when required)
  if (continuityReq) {
    for (const fp of state.footprintItems) {
      if (fp.coverage !== 'SINGLE_POINT' || fp.hasHandoverCard) continue;
      const handoverStepId = deterministicId('p2g', { kind: 'handover', id: fp.id });
      const approveCardId = deterministicId('p2g', { kind: 'card', id: fp.id });

      steps.push({
        id: handoverStepId,
        blockerId: fp.id,
        action: `Complete guided handover or assign backup owner for "${fp.source.title}"`,
        owner: fp.subjectAccountId,
        dependsOn: [],
        requiresHuman: true,
        wouldResolve: [],
      });

      steps.push({
        id: approveCardId,
        blockerId: fp.id,
        action: `Approve handover card for "${fp.source.title}"`,
        owner: state.scenario.createdBy,
        dependsOn: [handoverStepId],
        requiresHuman: true,
        wouldResolve: [fp.id],
      });
    }
  }

  return steps;
}

/**
 * Pure deterministic hypothetical what-if evaluation. Never persisted.
 */
export function whatIf(
  state: ScenarioEvaluationState,
  hypotheticalFixes: HypotheticalFix[],
): Verdict {
  const resolvedClaims = new Set(
    hypotheticalFixes.filter((f) => f.kind === 'RESOLVE_CLAIM').map((f) => f.entityId),
  );
  const passedTests = new Set(
    hypotheticalFixes.filter((f) => f.kind === 'PASS_TEST').map((f) => f.entityId),
  );
  const coveredFp = new Set(
    hypotheticalFixes.filter((f) => f.kind === 'COVER_FOOTPRINT').map((f) => f.entityId),
  );

  const claims: Claim[] = state.claims.map((c) =>
    resolvedClaims.has(c.id) ? { ...c, status: 'HOLDS' } : c,
  );

  const latestRunsByTest = new Map<string, RehearsalRun>(state.latestRunsByTest);
  for (const test of state.tests) {
    if (!passedTests.has(test.id)) continue;
    const existing = latestRunsByTest.get(test.id);
    if (existing) {
      latestRunsByTest.set(test.id, {
        ...existing,
        outcome: 'PASS',
        missingContext: [],
        factFindings: existing.factFindings.map((f) => ({ ...f, status: 'SUPPORTED' })),
      });
    }
  }

  const footprintItems: FootprintItem[] = state.footprintItems.map((fp) =>
    coveredFp.has(fp.id) ? { ...fp, coverage: 'COVERED', hasHandoverCard: true } : fp,
  );

  return computeVerdict({
    scenario: state.scenario,
    claims,
    tests: state.tests,
    latestRunsByTest,
    affectedAudienceIds: state.affectedAudienceIds,
    footprintItems,
    hypothetical: true,
  });
}
