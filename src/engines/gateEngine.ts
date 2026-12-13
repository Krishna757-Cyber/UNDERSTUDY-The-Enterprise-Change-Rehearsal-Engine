import { UnderstudyError } from '../domain/errors';
import { deterministicId } from '../domain/hash';
import {
  SCHEMA_VERSION,
  type GateDecision,
  type GateOutcome,
  type GatePolicy,
  type Scenario,
  type Verdict,
  type Waiver,
} from '../domain/types';
import type { UnderstudyRepository } from '../storage/repository';

export interface GateEvalInput {
  issueKey: string;
  transitionId: string;
  scenario?: Scenario;
  verdict?: Verdict;
  policy?: GatePolicy;
  waivers: Waiver[];
  expectedInputsHash?: string;
  storageAvailable: boolean;
  now?: Date;
}

export interface GateEvalResult {
  result: boolean;
  errorMessage?: string;
  outcome: GateOutcome;
  reasonCode: string;
  activeWaiver?: Waiver;
}

const DEFAULT_POLICY: GatePolicy = {
  schemaVersion: SCHEMA_VERSION,
  id: 'default-policy',
  blockOn: ['HOLD'],
  maxAgeHours: 24,
  approvalWindowDays: 2,
  failMode: 'FAIL_OPEN',
  approverAccountIds: [],
  notes: 'Default Rehearsal Gate policy (blocks HOLD, 24h staleness, fail-open).',
};

/**
 * Pure synchronous gate decision over already-loaded stored state.
 * Makes ZERO REST calls and ZERO LLM calls.
 */
export function evaluateGateDecision(input: GateEvalInput): GateEvalResult {
  const policy = input.policy ?? DEFAULT_POLICY;
  const now = input.now ?? new Date();

  if (!input.storageAvailable) {
    if (policy.failMode === 'FAIL_CLOSED') {
      return {
        result: false,
        errorMessage: 'Understudy: Gate storage unavailable (fail-closed policy).',
        outcome: 'BLOCKED',
        reasonCode: 'STORAGE_UNAVAILABLE_FAIL_CLOSED',
      };
    }
    return {
      result: true,
      outcome: 'FAIL_OPEN',
      reasonCode: 'STORAGE_UNAVAILABLE_FAIL_OPEN',
    };
  }

  if (!input.scenario) {
    return {
      result: true,
      outcome: 'NO_SCENARIO',
      reasonCode: 'NO_SCENARIO',
    };
  }

  if (!input.verdict) {
    if (policy.blockOn.includes('INSUFFICIENT_EVIDENCE')) {
      return {
        result: false,
        errorMessage:
          'Understudy: Cannot tell yet - no rehearsal verdict recorded. Open Understudy to review.',
        outcome: 'BLOCKED',
        reasonCode: 'NO_VERDICT_RECORDED',
      };
    }
    return {
      result: true,
      outcome: 'ALLOWED',
      reasonCode: 'NO_VERDICT_NOT_BLOCKED',
    };
  }

  // Check active non-expired, non-revoked waiver first
  const activeWaiver = input.waivers.find(
    (w) =>
      w.status === 'ACTIVE' &&
      Date.parse(w.expiresAt) > now.getTime() &&
      w.waivedStates.includes(input.verdict!.overall),
  );

  const computedMs = Date.parse(input.verdict.computedAt);
  const ageHours = Number.isNaN(computedMs)
    ? Number.POSITIVE_INFINITY
    : (now.getTime() - computedMs) / (1000 * 60 * 60);

  const staleByAge = ageHours > policy.maxAgeHours;
  const staleByHash = Boolean(
    input.expectedInputsHash && input.expectedInputsHash !== input.verdict.inputsHash,
  );

  if (staleByAge || staleByHash) {
    if (activeWaiver) {
      return {
        result: true,
        outcome: 'WAIVED',
        reasonCode: staleByHash ? 'WAIVED_STALE_INPUTS' : 'WAIVED_STALE_AGE',
        activeWaiver,
      };
    }
    return {
      result: false,
      errorMessage: 'Understudy: Rehearsal outdated. Re-run readiness checks in Understudy.',
      outcome: 'BLOCKED',
      reasonCode: staleByHash ? 'VERDICT_STALE_INPUTS' : 'VERDICT_STALE_AGE',
    };
  }

  if (policy.blockOn.includes(input.verdict.overall)) {
    if (activeWaiver) {
      return {
        result: true,
        outcome: 'WAIVED',
        reasonCode: 'WAIVED_BY_APPROVER',
        activeWaiver,
      };
    }
    const blockerCount =
      input.verdict.axes.truth.reasons.filter((r) => !r.code.endsWith('ALL_HOLD')).length +
      input.verdict.axes.reach.reasons.filter((r) => !r.code.endsWith('ALL_VERIFIED')).length;

    return {
      result: false,
      errorMessage: `Understudy: ${input.verdict.plainLabel} - ${Math.max(1, blockerCount)} check(s) failing. Open Understudy to review.`,
      outcome: 'BLOCKED',
      reasonCode: `VERDICT_${input.verdict.overall}`,
    };
  }

  return {
    result: true,
    outcome: 'ALLOWED',
    reasonCode: `VERDICT_${input.verdict.overall}`,
  };
}

export async function runStoredGateEvaluation(input: {
  issueKey: string;
  transitionId: string;
  repo: UnderstudyRepository;
  now?: Date;
}): Promise<GateEvalResult & { decision: GateDecision }> {
  const startedMs = Date.now();
  const now = input.now ?? new Date();
  let storageAvailable = true;
  let scenario: Scenario | undefined;
  let verdict: Verdict | undefined;
  let policy: GatePolicy | undefined;
  let waivers: Waiver[] = [];

  try {
    scenario = await input.repo.findScenarioByAnchor(input.issueKey);
    if (scenario) {
      verdict = await input.repo.getVerdict(scenario.id);
      policy = scenario.gatePolicyId
        ? await input.repo.getGatePolicy(scenario.gatePolicyId)
        : undefined;
      waivers = await input.repo.listWaivers(scenario.id);
    }
  } catch {
    storageAvailable = false;
  }

  const evalRes = evaluateGateDecision({
    issueKey: input.issueKey,
    transitionId: input.transitionId,
    scenario,
    verdict,
    policy,
    waivers,
    storageAvailable,
    now,
  });

  const latencyMs = Math.max(0, Date.now() - startedMs);
  const decision: GateDecision = {
    id: deterministicId('gdec', {
      issueKey: input.issueKey,
      transitionId: input.transitionId,
      at: now.toISOString(),
      outcome: evalRes.outcome,
    }),
    at: now.toISOString(),
    ...(scenario ? { scenarioId: scenario.id } : {}),
    issueKey: input.issueKey,
    transitionId: input.transitionId,
    outcome: evalRes.outcome,
    ...(verdict ? { verdictRef: verdict.inputsHash } : {}),
    reasonCode: evalRes.reasonCode,
    latencyMs,
  };

  if (storageAvailable) {
    await input.repo.recordGateDecision(decision).catch(() => undefined);
  }

  return { ...evalRes, decision };
}

export async function createGateWaiver(input: {
  scenario: Scenario;
  waivedStates: Verdict['overall'][];
  reason: string;
  expiryDays: number;
  approverAccountId: string;
  approverDisplayName?: string;
  repo: UnderstudyRepository;
}): Promise<Waiver> {
  const cleanReason = input.reason.trim();
  if (cleanReason.length < 20) {
    throw new UnderstudyError('VALIDATION_ERROR', 'Waiver reason must be at least 20 characters.');
  }
  if (input.expiryDays < 1 || input.expiryDays > 14) {
    throw new UnderstudyError('VALIDATION_ERROR', 'Waiver expiry must be between 1 and 14 days.');
  }

  const policy = input.scenario.gatePolicyId
    ? await input.repo.getGatePolicy(input.scenario.gatePolicyId)
    : undefined;
  if (
    policy &&
    policy.approverAccountIds.length > 0 &&
    !policy.approverAccountIds.includes(input.approverAccountId)
  ) {
    throw new UnderstudyError(
      'PERMISSION_DENIED',
      'Current user is not listed as an authorized gate approver in GatePolicy.',
    );
  }

  const now = new Date();
  const expires = new Date(now.getTime() + input.expiryDays * 24 * 60 * 60 * 1000);
  const id = deterministicId('waiver', {
    s: input.scenario.id,
    actor: input.approverAccountId,
    at: now.toISOString(),
  });
  const audit = await input.repo.appendAudit({
    actor: input.approverAccountId,
    action: 'GATE_WAIVER_CREATED',
    scenarioId: input.scenario.id,
    refs: [id],
    before: null,
    after: {
      waivedStates: input.waivedStates,
      expiresAt: expires.toISOString(),
      reason: cleanReason,
    },
  });

  const waiver: Waiver = {
    schemaVersion: SCHEMA_VERSION,
    id,
    scenarioId: input.scenario.id,
    ...(policy ? { gatePolicyId: policy.id } : {}),
    waivedStates: input.waivedStates,
    reason: cleanReason,
    approverAccountId: input.approverAccountId,
    approverDisplayName: input.approverDisplayName,
    createdAt: now.toISOString(),
    expiresAt: expires.toISOString(),
    status: 'ACTIVE',
    auditRef: audit.id,
  };
  await input.repo.saveWaiver(waiver);
  return waiver;
}

export async function revokeGateWaiver(input: {
  scenario: Scenario;
  waiverId: string;
  actorAccountId: string;
  repo: UnderstudyRepository;
}): Promise<Waiver> {
  const policy = input.scenario.gatePolicyId
    ? await input.repo.getGatePolicy(input.scenario.gatePolicyId)
    : undefined;
  if (
    policy &&
    policy.approverAccountIds.length > 0 &&
    !policy.approverAccountIds.includes(input.actorAccountId)
  ) {
    throw new UnderstudyError(
      'PERMISSION_DENIED',
      'Only authorized gate approvers can revoke waivers.',
    );
  }
  const waivers = await input.repo.listWaivers(input.scenario.id);
  const existing = waivers.find((w) => w.id === input.waiverId);
  if (!existing) {
    throw new UnderstudyError('NOT_FOUND', `Waiver ${input.waiverId} not found`);
  }
  const revoked: Waiver = {
    ...existing,
    status: 'REVOKED',
    revokedAt: new Date().toISOString(),
    revokedBy: input.actorAccountId,
  };
  await input.repo.saveWaiver(revoked);
  await input.repo.appendAudit({
    actor: input.actorAccountId,
    action: 'GATE_WAIVER_REVOKED',
    scenarioId: input.scenario.id,
    refs: [revoked.id],
    before: { status: existing.status },
    after: { status: 'REVOKED' },
  });
  return revoked;
}
