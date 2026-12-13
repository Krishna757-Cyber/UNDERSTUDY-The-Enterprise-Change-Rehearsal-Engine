import { deterministicId, sha256Hex } from '../domain/hash';
import type { BudgetConfig, RunwayCheckpoint, Scenario, Verdict } from '../domain/types';
import type { ConfluencePort, JiraPort, JsmPort, LlmPort, TwgPort } from '../adapters';
import type { UnderstudyRepository } from '../storage/repository';
import { recheckScenarioTruth } from './truthEngine';
import {
  buildRehearsalCacheKey,
  retrieveCandidatesForTest,
  runSingleRehearsalTest,
} from './rehearsalEngine';
import { computeVerdict } from './verdictEngine';

export function computeTargetRunwayDates(
  targetDateIso: string,
  checkpointDays = [7, 3, 1],
): Array<{ tMinusDays: number; scheduledFor: string }> {
  const targetMs = Date.parse(targetDateIso);
  if (Number.isNaN(targetMs)) return [];
  return [...checkpointDays]
    .sort((a, b) => b - a)
    .map((d) => ({
      tMinusDays: d,
      scheduledFor: new Date(targetMs - d * 24 * 60 * 60 * 1000).toISOString(),
    }));
}

export function diffCheckpointSnapshots(previous: Verdict | undefined, current: Verdict): string[] {
  if (!previous) return ['Initial runway checkpoint captured.'];
  const changes: string[] = [];
  if (previous.overall !== current.overall) {
    changes.push(`Overall verdict changed from ${previous.overall} to ${current.overall}`);
  }
  if (previous.counts.claimsHolding !== current.counts.claimsHolding) {
    changes.push(
      `Claims holding: ${previous.counts.claimsHolding} -> ${current.counts.claimsHolding}`,
    );
  }
  if (previous.counts.criticalRehearsalsPassed !== current.counts.criticalRehearsalsPassed) {
    changes.push(
      `Critical rehearsals passed: ${previous.counts.criticalRehearsalsPassed} -> ${current.counts.criticalRehearsalsPassed}`,
    );
  }
  if (changes.length === 0) changes.push('No verdict metric changes since previous checkpoint.');
  return changes;
}

export async function evaluateDueRunwayCheckpoints(input: {
  scenario: Scenario;
  checkpointDays: number[];
  budget: BudgetConfig;
  repo: UnderstudyRepository;
  deps: { jira: JiraPort; confluence: ConfluencePort; jsm: JsmPort; twg: TwgPort; llm: LlmPort };
  actorAccountId: string;
  now?: Date;
}): Promise<{
  executed: RunwayCheckpoint[];
  cacheSkippedTestIds: string[];
  escalated: boolean;
}> {
  if (!input.scenario.targetDate) {
    return { executed: [], cacheSkippedTestIds: [], escalated: false };
  }

  const now = input.now ?? new Date();
  const schedule = computeTargetRunwayDates(input.scenario.targetDate, input.checkpointDays);
  const existing = await input.repo.listRunwayCheckpoints(input.scenario.id);
  const existingByDays = new Map(existing.map((c) => [c.tMinusDays, c]));

  const due = schedule.filter((s) => {
    const record = existingByDays.get(s.tMinusDays);
    return !record?.ranAt && Date.parse(s.scheduledFor) <= now.getTime();
  });

  if (due.length === 0) {
    return { executed: [], cacheSkippedTestIds: [], escalated: false };
  }

  // 1. Cheap Truth re-check
  const truthRes = await recheckScenarioTruth(
    input.scenario,
    input.repo,
    { jira: input.deps.jira, confluence: input.deps.confluence, llm: input.deps.llm },
    input.actorAccountId,
  );

  // 2. Cache-aware rehearsal execution within budget
  const tests = await input.repo.listTests(input.scenario.id);
  const audMap = new Map(input.scenario.audiences.map((a) => [a.id, a]));
  const latestRuns = await input.repo.getLatestRunsByTest(input.scenario.id);
  const cacheSkippedTestIds: string[] = [];
  const runIds: string[] = [];
  let executedCount = 0;

  for (const test of tests) {
    if (executedCount >= input.budget.maxTestsPerRun) break;
    const aud = audMap.get(test.audienceId);
    if (!aud) continue;
    const candidates = await retrieveCandidatesForTest(input.scenario, aud, test, input.budget, {
      ...input.deps,
      actingAccountId: input.actorAccountId,
    });
    const cacheKey = buildRehearsalCacheKey(test.id, candidates);
    const cached = await input.repo.getCachedRun(cacheKey);
    if (cached && latestRuns.has(test.id)) {
      cacheSkippedTestIds.push(test.id);
      runIds.push(latestRuns.get(test.id)!.id);
      continue;
    }
    const run = await runSingleRehearsalTest({
      scenario: input.scenario,
      test,
      audience: aud,
      actingAccountId: input.actorAccountId,
      budget: input.budget,
      repo: input.repo,
      deps: input.deps,
    });
    runIds.push(run.id);
    latestRuns.set(test.id, run);
    executedCount += 1;
  }

  const footprint = await input.repo.listFootprintItems(input.scenario.id);
  const verdict = computeVerdict({
    scenario: input.scenario,
    claims: truthRes.claims,
    tests,
    latestRunsByTest: latestRuns,
    affectedAudienceIds: input.scenario.audiences.map((a) => a.id),
    footprintItems: footprint,
    nowIso: now.toISOString(),
  });
  await input.repo.saveVerdict(verdict);

  const previousSnap = existing
    .filter((c) => c.ranAt && c.verdictSnapshot)
    .sort((a, b) => a.tMinusDays - b.tMinusDays)[0]?.verdictSnapshot;

  const executed: RunwayCheckpoint[] = [];
  let escalated = false;

  for (const d of due) {
    const blockerFingerprint = sha256Hex({
      scenarioId: input.scenario.id,
      tMinusDays: d.tMinusDays,
      truthReasons: verdict.axes.truth.reasons.map((r) => r.code),
      reachReasons: verdict.axes.reach.reasons.map((r) => r.code),
    });

    if (d.tMinusDays <= 3 && verdict.overall === 'HOLD') {
      const sent = await input.repo.saveNotification({
        id: deterministicId('notif', blockerFingerprint),
        scenarioId: input.scenario.id,
        recipientAccountId: input.scenario.createdBy,
        kind: 'RUNWAY_HOLD',
        message: `Runway T-${d.tMinusDays} alert: "${input.scenario.title}" is ${verdict.plainLabel} (${verdict.overall}).`,
        createdAt: now.toISOString(),
        read: false,
        fingerprint: blockerFingerprint,
      });
      if (sent) {
        escalated = true;
        if (input.scenario.escalationCommentsEnabled && input.scenario.anchors.issueKeys[0]) {
          await input.deps.jira
            .addComment(
              input.scenario.anchors.issueKeys[0],
              `[Understudy Runway T-${d.tMinusDays}] Scenario "${input.scenario.title}" is currently ${verdict.overall} (${verdict.plainLabel}). Fingerprint: ${blockerFingerprint.slice(0, 12)}`,
            )
            .catch(() => undefined);
        }
      }
    }

    const cp: RunwayCheckpoint = {
      id: deterministicId('cp', { s: input.scenario.id, t: d.tMinusDays }),
      scenarioId: input.scenario.id,
      tMinusDays: d.tMinusDays,
      scheduledFor: d.scheduledFor,
      ranAt: now.toISOString(),
      verdictSnapshot: verdict,
      runIds,
      escalationFingerprint:
        verdict.overall === 'HOLD' && d.tMinusDays <= 3 ? blockerFingerprint : undefined,
      changedSinceLast: diffCheckpointSnapshots(previousSnap, verdict),
    };
    await input.repo.saveRunwayCheckpoint(cp);
    executed.push(cp);
  }

  return { executed, cacheSkippedTestIds, escalated };
}
