import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BUDGET,
  RULE_VERSION,
  SCHEMA_VERSION,
  type GatePolicy,
  type RehearsalTest,
  type Scenario,
  type Verdict,
  type Waiver,
} from '../src/domain/types';
import {
  applyDemoDriftChange,
  buildContinuityFootprint,
  buildDeterministicReadinessReport,
  computeTargetRunwayDates,
  createGateWaiver,
  diffReadinessReports,
  evaluateDueRunwayCheckpoints,
  evaluateGateDecision,
  linkScenarioOutcome,
  MIN_OUTCOMES_FOR_SUMMARY,
  optInContinuityConsent,
  recordGuidedHandoverAnswer,
  removeDemoWorkspace,
  requestContinuitySession,
  revokeGateWaiver,
  runSingleRehearsalTest,
  runStoredGateEvaluation,
  seedDemoWorkspace,
  summarizeOutcomes,
} from '../src/engines';
import { FakePlatformHarness } from './helpers/fakePlatform';

function baseScenario(): Scenario {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: 'scn-gate-1',
    kind: 'RELEASE',
    title: 'Payments 3.2 Launch',
    anchors: {
      epicKeys: [],
      issueKeys: ['PAY-10'],
      confluencePageIds: [],
      subjectAccountId: 'acc-lead-1',
    },
    targetDate: '2026-12-20T12:00:00Z',
    audiences: [
      {
        id: 'aud-sup',
        kind: 'SUPPORT',
        label: 'Support',
        scope: { confluenceSpaceKeys: ['SUP'], jiraProjectKeys: ['PAY'], jsmProjectKeys: [] },
      },
    ],
    requiredAxes: ['truth', 'reach'],
    gatePolicyId: 'pol-1',
    escalationCommentsEnabled: false,
    createdBy: 'acc-lead-1',
    createdAt: '2026-12-10T00:00:00Z',
    status: 'ACTIVE',
  };
}

function makeVerdict(
  overall: Verdict['overall'],
  computedAt = '2026-12-13T10:00:00Z',
  inputsHash = 'h-1',
): Verdict {
  const plain =
    overall === 'GO'
      ? 'Ready'
      : overall === 'REVIEW'
        ? 'Ready with conditions'
        : overall === 'HOLD'
          ? 'Not ready'
          : "Can't tell yet";
  return {
    schemaVersion: SCHEMA_VERSION,
    scenarioId: 'scn-gate-1',
    computedAt,
    ruleVersion: RULE_VERSION,
    inputsHash,
    axes: {
      truth: {
        state: overall === 'HOLD' ? 'HOLD' : 'PASS',
        summaryCount: '1 of 1 claims',
        formulaNote: 'Truth = worst claim criticality rule',
        reasons:
          overall === 'HOLD'
            ? [{ code: 'TRUTH_CRITICAL_BROKEN', message: 'API check broken', refs: [] }]
            : [{ code: 'TRUTH_ALL_HOLD', message: 'OK', refs: [] }],
      },
      reach: {
        state: overall === 'HOLD' ? 'HOLD' : 'PASS',
        summaryCount: '1 of 1 tests',
        formulaNote: 'Reach = worst test outcome',
        reasons:
          overall === 'HOLD'
            ? [{ code: 'REACH_CRITICAL_FAILED', message: 'FAQ missing', refs: [] }]
            : [{ code: 'REACH_ALL_VERIFIED', message: 'OK', refs: [] }],
      },
      continuity: {
        state: 'NOT_ASSESSED',
        summaryCount: 'Optional',
        formulaNote: 'Continuity optional',
        reasons: [],
      },
    },
    overall,
    plainLabel: plain,
    hypothetical: false,
    counts: {
      claimsHolding: overall === 'HOLD' ? 0 : 1,
      claimsTotal: 1,
      criticalRehearsalsPassed: overall === 'HOLD' ? 0 : 1,
      criticalRehearsalsTotal: 1,
      affectedAudiencesVerified: overall === 'HOLD' ? 0 : 1,
      affectedAudiencesTotal: 1,
      singlePointsCovered: 0,
      singlePointsTotal: 0,
    },
  };
}

describe('Rehearsal Gate decision table, waivers, and latency invariant', () => {
  const policy: GatePolicy = {
    schemaVersion: SCHEMA_VERSION,
    id: 'pol-1',
    blockOn: ['HOLD'],
    maxAgeHours: 24,
    approvalWindowDays: 2,
    failMode: 'FAIL_OPEN',
    approverAccountIds: ['acc-cab'],
    notes: 'Policy',
  };
  const now = new Date('2026-12-13T12:00:00Z');

  it('evaluates NO_SCENARIO, ALLOWED, BLOCKED (with non-leaking message), stale age/hash, FAIL_OPEN/FAIL_CLOSED, and WAIVED states', () => {
    const scenario = baseScenario();

    const noScn = evaluateGateDecision({
      issueKey: 'PAY-999',
      transitionId: 'tr-1',
      waivers: [],
      storageAvailable: true,
      now,
    });
    expect(noScn.result).toBe(true);
    expect(noScn.outcome).toBe('NO_SCENARIO');

    const failOpen = evaluateGateDecision({
      issueKey: 'PAY-10',
      transitionId: 'tr-1',
      waivers: [],
      storageAvailable: false,
      policy,
      now,
    });
    expect(failOpen.result).toBe(true);
    expect(failOpen.outcome).toBe('FAIL_OPEN');

    const failClosed = evaluateGateDecision({
      issueKey: 'PAY-10',
      transitionId: 'tr-1',
      waivers: [],
      storageAvailable: false,
      policy: { ...policy, failMode: 'FAIL_CLOSED' },
      now,
    });
    expect(failClosed.result).toBe(false);
    expect(failClosed.outcome).toBe('BLOCKED');

    const goRes = evaluateGateDecision({
      issueKey: 'PAY-10',
      transitionId: 'tr-1',
      scenario,
      verdict: makeVerdict('GO'),
      policy,
      waivers: [],
      storageAvailable: true,
      now,
    });
    expect(goRes.result).toBe(true);
    expect(goRes.outcome).toBe('ALLOWED');

    const holdRes = evaluateGateDecision({
      issueKey: 'PAY-10',
      transitionId: 'tr-1',
      scenario,
      verdict: makeVerdict('HOLD'),
      policy,
      waivers: [],
      storageAvailable: true,
      now,
    });
    expect(holdRes.result).toBe(false);
    expect(holdRes.outcome).toBe('BLOCKED');
    // Minimal message must not leak private blocker summary text
    expect(holdRes.errorMessage).toContain('Not ready');
    expect(holdRes.errorMessage).not.toContain('FAQ missing');

    const staleAge = evaluateGateDecision({
      issueKey: 'PAY-10',
      transitionId: 'tr-1',
      scenario,
      verdict: makeVerdict('GO', '2026-12-10T00:00:00Z'),
      policy,
      waivers: [],
      storageAvailable: true,
      now,
    });
    expect(staleAge.result).toBe(false);
    expect(staleAge.reasonCode).toBe('VERDICT_STALE_AGE');

    const staleHash = evaluateGateDecision({
      issueKey: 'PAY-10',
      transitionId: 'tr-1',
      scenario,
      verdict: makeVerdict('GO', '2026-12-13T11:00:00Z', 'h-1'),
      expectedInputsHash: 'h-2',
      policy,
      waivers: [],
      storageAvailable: true,
      now,
    });
    expect(staleHash.result).toBe(false);
    expect(staleHash.reasonCode).toBe('VERDICT_STALE_INPUTS');

    const activeWaiver: Waiver = {
      schemaVersion: SCHEMA_VERSION,
      id: 'w-1',
      scenarioId: scenario.id,
      waivedStates: ['HOLD'],
      reason: 'Executive exception approved during incident window.',
      approverAccountId: 'acc-cab',
      createdAt: '2026-12-13T09:00:00Z',
      expiresAt: '2026-12-14T09:00:00Z',
      status: 'ACTIVE',
      auditRef: 'aud-1',
    };
    const waived = evaluateGateDecision({
      issueKey: 'PAY-10',
      transitionId: 'tr-1',
      scenario,
      verdict: makeVerdict('HOLD'),
      policy,
      waivers: [activeWaiver],
      storageAvailable: true,
      now,
    });
    expect(waived.result).toBe(true);
    expect(waived.outcome).toBe('WAIVED');

    const expiredWaiver: Waiver = { ...activeWaiver, expiresAt: '2026-12-13T11:00:00Z' };
    const expiredRes = evaluateGateDecision({
      issueKey: 'PAY-10',
      transitionId: 'tr-1',
      scenario,
      verdict: makeVerdict('HOLD'),
      policy,
      waivers: [expiredWaiver],
      storageAvailable: true,
      now,
    });
    expect(expiredRes.result).toBe(false);

    const revokedWaiver: Waiver = { ...activeWaiver, status: 'REVOKED' };
    const revokedRes = evaluateGateDecision({
      issueKey: 'PAY-10',
      transitionId: 'tr-1',
      scenario,
      verdict: makeVerdict('HOLD'),
      policy,
      waivers: [revokedWaiver],
      storageAvailable: true,
      now,
    });
    expect(revokedRes.result).toBe(false);
  });

  it('enforces waiver auth/validation, runs stored gate with 0 REST/LLM calls, and meets low p95 latency', async () => {
    const h = new FakePlatformHarness();
    const scenario = baseScenario();
    await h.repo.saveScenario(scenario);
    await h.repo.saveGatePolicy(policy);
    await h.repo.saveVerdict(makeVerdict('HOLD', '2026-12-13T11:30:00Z'));

    await expect(
      createGateWaiver({
        scenario,
        waivedStates: ['HOLD'],
        reason: 'too short',
        expiryDays: 2,
        approverAccountId: 'acc-cab',
        repo: h.repo,
      }),
    ).rejects.toThrow();

    await expect(
      createGateWaiver({
        scenario,
        waivedStates: ['HOLD'],
        reason: 'Valid long waiver justification exceeding twenty characters.',
        expiryDays: 2,
        approverAccountId: 'acc-unauthorized',
        repo: h.repo,
      }),
    ).rejects.toThrow();

    // Verify 0 REST calls and 0 LLM calls during stored gate evaluation
    let restCalls = 0;
    const origGetIssue = h.jira.getIssue;
    h.jira.getIssue = async (k) => {
      restCalls += 1;
      return origGetIssue(k);
    };

    const latencies: number[] = [];
    for (let i = 0; i < 20; i += 1) {
      const res = await runStoredGateEvaluation({
        issueKey: 'PAY-10',
        transitionId: 'tr-approve',
        repo: h.repo,
        now,
      });
      expect(res.outcome).toBe('BLOCKED');
      latencies.push(res.decision.latencyMs);
    }
    latencies.sort((a, b) => a - b);
    const p95 = latencies[Math.floor(latencies.length * 0.95)] ?? 0;
    expect(p95).toBeLessThan(100);
    expect(restCalls).toBe(0);
    expect(h.llmCallsCount).toBe(0);

    const waiver = await createGateWaiver({
      scenario,
      waivedStates: ['HOLD'],
      reason: 'CAB chair approved temporary launch waiver with mitigation plan.',
      expiryDays: 3,
      approverAccountId: 'acc-cab',
      approverDisplayName: 'CAB Chair',
      repo: h.repo,
    });
    expect(waiver.status).toBe('ACTIVE');

    const waivedEval = await runStoredGateEvaluation({
      issueKey: 'PAY-10',
      transitionId: 'tr-approve',
      repo: h.repo,
      now: new Date(),
    });
    expect(waivedEval.outcome).toBe('WAIVED');

    const revoked = await revokeGateWaiver({
      scenario,
      waiverId: waiver.id,
      actorAccountId: 'acc-cab',
      repo: h.repo,
    });
    expect(revoked.status).toBe('REVOKED');
  });
});

describe('Readiness Runway, Readiness Report, Seeder, Continuity consent, and Outcome guard', () => {
  it('computes T-7/T-3/T-1 runway checkpoints, skips cached tests, and deduplicates T-3 HOLD escalations', async () => {
    const h = new FakePlatformHarness();
    const space = await h.confluence.createSpace({ key: 'SUP', name: 'Support' });
    await h.confluence.createPage({
      spaceId: space.id,
      title: 'Support FAQ',
      storageBody: '<p>Supported countries: TBD pending legal confirmation.</p>',
    });

    const scenario = baseScenario();
    await h.repo.saveScenario(scenario);
    const test: RehearsalTest = {
      schemaVersion: SCHEMA_VERSION,
      id: 'test-runway-1',
      scenarioId: scenario.id,
      audienceId: 'aud-sup',
      task: 'Which countries are supported?',
      requiredFacts: [{ id: 'supported-countries', label: 'Supported countries list' }],
      criticality: 'CRITICAL',
      origin: 'TEMPLATE',
      editable: true,
    };
    await h.repo.saveTest(test);

    // Pre-populate run + cache
    await runSingleRehearsalTest({
      scenario,
      test,
      audience: scenario.audiences[0]!,
      actingAccountId: 'acc-lead-1',
      budget: DEFAULT_BUDGET,
      repo: h.repo,
      deps: { jira: h.jira, confluence: h.confluence, jsm: h.jsm, twg: h.twg, llm: h.llm },
    });
    const callsAfterPrime = h.llmCallsCount;

    const dates = computeTargetRunwayDates(scenario.targetDate!, [7, 3, 1]);
    expect(dates.map((d) => d.tMinusDays)).toEqual([7, 3, 1]);

    // At T-3 due time, cached test should be skipped (0 extra LLM calls), and escalation sent once
    const runAtT3 = await evaluateDueRunwayCheckpoints({
      scenario,
      checkpointDays: [7, 3, 1],
      budget: DEFAULT_BUDGET,
      repo: h.repo,
      deps: { jira: h.jira, confluence: h.confluence, jsm: h.jsm, twg: h.twg, llm: h.llm },
      actorAccountId: 'acc-lead-1',
      now: new Date('2026-12-17T13:00:00Z'), // T-7 & T-3 due
    });
    expect(runAtT3.executed.length).toBe(2);
    expect(runAtT3.cacheSkippedTestIds).toContain(test.id);
    expect(runAtT3.escalated).toBe(true);
    expect(h.llmCallsCount).toBe(callsAfterPrime);

    // Re-running at same timestamp should execute nothing new and send no duplicate notification
    const rerun = await evaluateDueRunwayCheckpoints({
      scenario,
      checkpointDays: [7, 3, 1],
      budget: DEFAULT_BUDGET,
      repo: h.repo,
      deps: { jira: h.jira, confluence: h.confluence, jsm: h.jsm, twg: h.twg, llm: h.llm },
      actorAccountId: 'acc-lead-1',
      now: new Date('2026-12-17T14:00:00Z'),
    });
    expect(rerun.executed).toHaveLength(0);
    expect((await h.repo.listNotifications()).filter((n) => n.kind === 'RUNWAY_HOLD')).toHaveLength(
      1,
    );
  });

  it('generates deterministic Readiness Reports without LLM calls and computes diffs cleanly', () => {
    const scenario = baseScenario();
    const vHold = makeVerdict('HOLD');
    const vGo = makeVerdict('GO', '2026-12-13T11:00:00Z', 'h-2');
    const r1 = buildDeterministicReadinessReport({
      scenario,
      verdict: vHold,
      consequences: [
        {
          id: 'con-1',
          blockerKind: 'TEST',
          summary: 'Support cannot currently verify: Supported countries list',
          audiences: ['Support'],
          missingFacts: ['Supported countries list'],
          linkedRefs: [],
          owners: ['acc-lead-1'],
          evidenceRefs: [],
        },
      ],
      pathToGo: [
        {
          id: 'step-1',
          blockerId: 'con-1',
          action: 'Approve Support FAQ repair proposal',
          owner: 'acc-lead-1',
          dependsOn: [],
          requiresHuman: true,
          wouldResolve: ['con-1'],
        },
      ],
      runs: [],
      waivers: [],
      nowIso: '2026-12-13T10:30:00Z',
    });
    const r1Repeat = buildDeterministicReadinessReport({
      scenario,
      verdict: vHold,
      consequences: [
        {
          id: 'con-1',
          blockerKind: 'TEST',
          summary: 'Support cannot currently verify: Supported countries list',
          audiences: ['Support'],
          missingFacts: ['Supported countries list'],
          linkedRefs: [],
          owners: ['acc-lead-1'],
          evidenceRefs: [],
        },
      ],
      pathToGo: [
        {
          id: 'step-1',
          blockerId: 'con-1',
          action: 'Approve Support FAQ repair proposal',
          owner: 'acc-lead-1',
          dependsOn: [],
          requiresHuman: true,
          wouldResolve: ['con-1'],
        },
      ],
      runs: [],
      waivers: [],
      nowIso: '2026-12-13T10:30:00Z',
    });

    expect(r1.fingerprint).toBe(r1Repeat.fingerprint);
    expect(r1.markdown).toBe(r1Repeat.markdown);

    const r2 = buildDeterministicReadinessReport({
      scenario,
      verdict: vGo,
      consequences: [],
      pathToGo: [],
      runs: [],
      waivers: [],
      nowIso: '2026-12-13T11:30:00Z',
    });
    const diff = diffReadinessReports(r1.markdown, r2.markdown);
    expect(diff).toContain('- - **Verdict**: **HOLD** (Not ready)');
    expect(diff).toContain('+ - **Verdict**: **GO** (Ready)');
  });

  it('seeds idempotently, applies demo drift, and cleanly removes all seeded objects', async () => {
    const h = new FakePlatformHarness();
    const first = await seedDemoWorkspace({
      repo: h.repo,
      deps: { jira: h.jira, confluence: h.confluence },
    });
    expect(first.alreadySeeded).toBe(false);
    expect(first.manifest.objects.length).toBeGreaterThan(15);

    const second = await seedDemoWorkspace({
      repo: h.repo,
      deps: { jira: h.jira, confluence: h.confluence },
    });
    expect(second.alreadySeeded).toBe(true);
    expect(second.manifest.scenarioId).toBe(first.manifest.scenarioId);

    const drift = await applyDemoDriftChange({
      repo: h.repo,
      deps: { jira: h.jira, confluence: h.confluence },
      actorAccountId: 'acc-lead-1',
    });
    expect(drift.newVersion).toBe(2);

    const removal = await removeDemoWorkspace({
      repo: h.repo,
      deps: { jira: h.jira, confluence: h.confluence },
      actorAccountId: 'acc-lead-1',
    });
    expect(removal.removedObjects).toBeGreaterThan(10);
    expect(await h.repo.getSeedManifest()).toBeUndefined();
    expect(await h.repo.getScenario(first.scenario.id)).toBeUndefined();
  });

  it('enforces Continuity consent before storing handover answers and builds HANDOVER_CARD + stand-in tests', async () => {
    const h = new FakePlatformHarness();
    const seeded = await seedDemoWorkspace({
      repo: h.repo,
      deps: { jira: h.jira, confluence: h.confluence },
    });
    const items = await buildContinuityFootprint({
      scenario: seeded.scenario,
      subjectAccountId: 'acc-lead-1',
      viewerAccountId: 'acc-lead-1',
      repo: h.repo,
      deps: { jira: h.jira, confluence: h.confluence, twg: h.twg },
    });
    const singlePoint = items.find((i) => i.coverage === 'SINGLE_POINT');
    expect(singlePoint).toBeDefined();

    await requestContinuitySession({
      scenarioId: seeded.scenario.id,
      subjectAccountId: 'acc-lead-1',
      requestedByAccountId: 'acc-mgr-1',
      repo: h.repo,
    });

    // Rejects answer storage before subject opts in
    await expect(
      recordGuidedHandoverAnswer({
        scenario: seeded.scenario,
        actingAccountId: 'acc-lead-1',
        subjectAccountId: 'acc-lead-1',
        footprintItemId: singlePoint!.id,
        whatIOwn: 'Provider A settlement failover',
        howToDoIt: 'Switch webhook signing secret and toggle flag',
        whoToAsk: 'Payments On-call (#pay-oncall)',
        knownTraps: 'Keep idempotency window 24h during failover',
        whereThingsLive: 'Understudy Demo Confluence space',
        repo: h.repo,
      }),
    ).rejects.toThrow(/consent/i);

    await optInContinuityConsent({
      scenarioId: seeded.scenario.id,
      actingAccountId: 'acc-lead-1',
      subjectAccountId: 'acc-lead-1',
      repo: h.repo,
    });

    const recorded = await recordGuidedHandoverAnswer({
      scenario: seeded.scenario,
      actingAccountId: 'acc-lead-1',
      subjectAccountId: 'acc-lead-1',
      footprintItemId: singlePoint!.id,
      whatIOwn: 'Provider A settlement failover',
      howToDoIt: 'Switch webhook signing secret and toggle flag',
      whoToAsk: 'Payments On-call (#pay-oncall)',
      knownTraps: 'Keep idempotency window 24h during failover',
      whereThingsLive: 'Understudy Demo Confluence space',
      repo: h.repo,
    });
    expect(recorded.proposal.type).toBe('HANDOVER_CARD');
    expect(recorded.standInTest.origin).toBe('OWNER_ANSWER');
  });

  it('guards Outcome capture with Insufficient history until MIN_OUTCOMES_FOR_SUMMARY (5)', async () => {
    const h = new FakePlatformHarness();
    for (let i = 0; i < MIN_OUTCOMES_FOR_SUMMARY - 1; i += 1) {
      await linkScenarioOutcome({
        scenarioId: 'scn-gate-1',
        issueKey: `INC-${i + 1}`,
        kind: 'INCIDENT',
        summary: 'Post-release alert',
        verdictAtRelease: 'HOLD',
        actorAccountId: 'acc-lead-1',
        repo: h.repo,
      });
    }
    const belowThreshold = summarizeOutcomes(await h.repo.listOutcomeLinks('scn-gate-1'));
    expect(belowThreshold.sufficientHistory).toBe(false);
    expect(belowThreshold.message).toContain('Insufficient history');

    await linkScenarioOutcome({
      scenarioId: 'scn-gate-1',
      issueKey: 'INC-5',
      kind: 'HOTFIX',
      summary: 'Hotfix patch',
      verdictAtRelease: 'REVIEW',
      actorAccountId: 'acc-lead-1',
      repo: h.repo,
    });
    const atThreshold = summarizeOutcomes(await h.repo.listOutcomeLinks('scn-gate-1'));
    expect(atThreshold.sufficientHistory).toBe(true);
    expect(atThreshold.precededByHoldOrReview).toBe(5);
  });
});
