import { type AdapterBundle } from '../adapters';
import {
  computeVerdict,
  evaluateDueRunwayCheckpoints,
  recheckScenarioTruth,
  runSingleRehearsalTest,
  runStoredGateEvaluation,
} from '../engines';
import type { UnderstudyRepository } from '../storage/repository';

export interface ProductEventPayload {
  eventType?: string;
  selfGenerated?: boolean;
  issue?: { key?: string; id?: string };
  version?: { id?: string };
  content?: { id?: string };
  sourceIssueId?: string;
  destinationIssueId?: string;
  context?: { accountId?: string };
}

export async function handleProductEvent(
  event: ProductEventPayload,
  repo: UnderstudyRepository,
  adapters: AdapterBundle,
): Promise<void> {
  if (event.selfGenerated) return;
  const resourceIds = [
    event.issue?.key,
    event.issue?.id,
    event.version?.id,
    event.content?.id,
    event.sourceIssueId,
    event.destinationIssueId,
  ].filter((x): x is string => Boolean(x));

  if (resourceIds.length === 0) return;

  const claimsByScenario = new Map<string, Set<string>>();
  for (const resId of resourceIds) {
    const claims = await repo.findClaimsByResource(resId);
    for (const c of claims) {
      const set = claimsByScenario.get(c.scenarioId) ?? new Set<string>();
      set.add(c.id);
      claimsByScenario.set(c.scenarioId, set);
    }
  }

  for (const [scenarioId, claimIds] of claimsByScenario.entries()) {
    const scenario = await repo.getScenario(scenarioId);
    if (!scenario) continue;
    const actor = event.context?.accountId ?? scenario.createdBy;
    const truthRes = await recheckScenarioTruth(scenario, repo, adapters, actor, claimIds);
    const [tests, latestRuns, footprint] = await Promise.all([
      repo.listTests(scenarioId),
      repo.getLatestRunsByTest(scenarioId),
      repo.listFootprintItems(scenarioId),
    ]);
    const verdict = computeVerdict({
      scenario,
      claims: truthRes.claims,
      tests,
      latestRunsByTest: latestRuns,
      affectedAudienceIds: scenario.audiences.map((a) => a.id),
      footprintItems: footprint,
    });
    await repo.saveVerdict(verdict);
  }
}

export async function handleScheduledTruthCheck(
  repo: UnderstudyRepository,
  adapters: AdapterBundle,
): Promise<void> {
  const scenarios = await repo.listScenarios();
  for (const scenario of scenarios) {
    if (scenario.status !== 'ACTIVE') continue;
    const truthRes = await recheckScenarioTruth(scenario, repo, adapters, scenario.createdBy);
    const [tests, latestRuns, footprint] = await Promise.all([
      repo.listTests(scenario.id),
      repo.getLatestRunsByTest(scenario.id),
      repo.listFootprintItems(scenario.id),
    ]);
    const verdict = computeVerdict({
      scenario,
      claims: truthRes.claims,
      tests,
      latestRunsByTest: latestRuns,
      affectedAudienceIds: scenario.audiences.map((a) => a.id),
      footprintItems: footprint,
    });
    await repo.saveVerdict(verdict);
  }
}

export async function handleScheduledRunwayCheck(
  repo: UnderstudyRepository,
  adapters: AdapterBundle,
): Promise<void> {
  const settings = await repo.getSettings();
  const scenarios = await repo.listScenarios();
  for (const scenario of scenarios) {
    if (scenario.status !== 'ACTIVE' || !scenario.targetDate) continue;
    await evaluateDueRunwayCheckpoints({
      scenario,
      checkpointDays: settings.runwayCheckpointsDays,
      budget: settings.budget,
      repo,
      deps: adapters,
      actorAccountId: scenario.createdBy,
    });
  }
}

export async function handleQueueConsumerEvent(
  body: Record<string, unknown>,
  repo: UnderstudyRepository,
  adapters: AdapterBundle,
): Promise<void> {
  if (body.kind !== 'RUN_REHEARSAL_TEST') return;
  const payload = (body.payload ?? {}) as {
    jobId?: string;
    scenarioId?: string;
    testId?: string;
    actingAccountId?: string;
  };
  if (!payload.scenarioId || !payload.testId) return;
  const scenario = await repo.getScenario(payload.scenarioId);
  const test = await repo.getTest(payload.scenarioId, payload.testId);
  if (!scenario || !test) return;
  const audience = scenario.audiences.find((a) => a.id === test.audienceId);
  if (!audience) return;

  const settings = await repo.getSettings();
  const run = await runSingleRehearsalTest({
    scenario,
    test,
    audience,
    actingAccountId: payload.actingAccountId ?? scenario.createdBy,
    budget: settings.budget,
    repo,
    deps: adapters,
  });

  if (payload.jobId) {
    const job = await repo.getJobStatus(payload.jobId);
    if (job) {
      const completed = job.completedTests + 1;
      const updated = {
        ...job,
        status: completed >= job.totalTests ? ('COMPLETED' as const) : ('RUNNING' as const),
        completedTests: completed,
        runIds: [...job.runIds, run.id],
        updatedAt: new Date().toISOString(),
      };
      await repo.saveJobStatus(updated);
      await adapters.queue.publishRealtime(`rehearsal-job-${job.jobId}`, updated);
    }
  }

  const [claims, tests, latestRuns, footprint] = await Promise.all([
    repo.listClaims(scenario.id),
    repo.listTests(scenario.id),
    repo.getLatestRunsByTest(scenario.id),
    repo.listFootprintItems(scenario.id),
  ]);
  const verdict = computeVerdict({
    scenario,
    claims,
    tests,
    latestRunsByTest: latestRuns,
    affectedAudienceIds: scenario.audiences.map((a) => a.id),
    footprintItems: footprint,
  });
  await repo.saveVerdict(verdict);
}

export async function handleWorkflowGateValidator(
  event: {
    issue?: { key?: string };
    transition?: { id?: string; from?: { name?: string }; to?: { name?: string } };
  },
  repo: UnderstudyRepository,
): Promise<{ result: boolean; errorMessage?: string }> {
  const issueKey = event.issue?.key ?? '';
  const transitionId =
    event.transition?.id ??
    `${event.transition?.from?.name ?? ''}->${event.transition?.to?.name ?? ''}`;
  const evalResult = await runStoredGateEvaluation({
    issueKey,
    transitionId,
    repo,
  });
  return evalResult.result
    ? { result: true }
    : { result: false, errorMessage: evalResult.errorMessage };
}
