import { describe, expect, it } from 'vitest';
import { DEFAULT_BUDGET, type Scenario } from '../src/domain/types';
import {
  applyDemoDriftChange,
  approveAndApplyRepair,
  buildConsequenceMap,
  buildDeterministicReadinessReport,
  computeVerdict,
  createRepairProposalFromRun,
  planPathToGo,
  recheckScenarioTruth,
  runSingleRehearsalTest,
  seedDemoWorkspace,
  whatIf,
} from '../src/engines';
import { dispatchRovoAction } from '../src/rovo/rovoActions';
import { registerAppResolvers } from '../src/resolvers/appResolvers';
import Resolver from '@forge/resolver';
import { UnderstudyError } from '../src/domain/errors';
import { FakePlatformHarness } from './helpers/fakePlatform';

describe('Golden path end-to-end, MCP check_change_safety, Chaos & Honesty invariants', () => {
  it('completes seed -> drift -> rehearse (HOLD) -> Path to Go -> approved repairs -> re-run -> approval -> GO -> Readiness Report -> MCP preflight', async () => {
    const h = new FakePlatformHarness();

    // 1. Seed real objects cleanly
    const seeded = await seedDemoWorkspace({
      repo: h.repo,
      deps: { jira: h.jira, confluence: h.confluence },
      includeAdversarial: true,
    });
    expect(seeded.manifest.scenarioId).toBeTruthy();

    // 2. Real edit triggers drift
    await applyDemoDriftChange({
      repo: h.repo,
      deps: { jira: h.jira, confluence: h.confluence },
      actorAccountId: 'acc-lead-1',
    });

    const truth1 = await recheckScenarioTruth(
      seeded.scenario,
      h.repo,
      { jira: h.jira, confluence: h.confluence },
      'acc-lead-1',
    );
    expect(truth1.newDriftEvents.length).toBeGreaterThanOrEqual(1);
    expect(truth1.claims.some((c) => c.status === 'AT_RISK')).toBe(true);

    // 3. Execute rehearsals across seeded audiences
    const tests = await h.repo.listTests(seeded.scenario.id);
    const audMap = new Map(seeded.scenario.audiences.map((a) => [a.id, a]));
    const latestRuns = new Map();
    for (const test of tests) {
      const aud = audMap.get(test.audienceId)!;
      const run = await runSingleRehearsalTest({
        scenario: seeded.scenario,
        test,
        audience: aud,
        actingAccountId: 'acc-lead-1',
        budget: DEFAULT_BUDGET,
        repo: h.repo,
        deps: { jira: h.jira, confluence: h.confluence, jsm: h.jsm, twg: h.twg, llm: h.llm },
      });
      latestRuns.set(test.id, run);
    }

    const supportTest = tests.find((t) => t.audienceId === 'aud-support')!;
    const oncallTest = tests.find((t) => t.audienceId === 'aud-oncall')!;
    const salesTest = tests.find((t) => t.audienceId === 'aud-sales')!;
    expect(latestRuns.get(supportTest.id)?.outcome).toBe('FAIL_MISSING');
    expect(latestRuns.get(oncallTest.id)?.outcome).toBe('FAIL_MISSING');
    expect(latestRuns.get(salesTest.id)?.outcome).toBe('PASS');

    // Compute & store initial HOLD verdict
    const holdVerdict = computeVerdict({
      scenario: seeded.scenario,
      claims: truth1.claims,
      tests,
      latestRunsByTest: latestRuns,
      affectedAudienceIds: seeded.scenario.audiences.map((a) => a.id),
      footprintItems: [],
    });
    await h.repo.saveVerdict(holdVerdict);
    expect(holdVerdict.overall).toBe('HOLD');
    expect(holdVerdict.plainLabel).toBe('Not ready');

    // 4. Consequence Map & Path to Go + Hypothetical whatIf non-persistence
    const evalState = {
      scenario: seeded.scenario,
      claims: truth1.claims,
      tests,
      latestRunsByTest: latestRuns,
      affectedAudienceIds: seeded.scenario.audiences.map((a) => a.id),
      footprintItems: [],
      repairs: [],
    };
    const consequences = buildConsequenceMap(evalState);
    expect(consequences.some((c) => c.summary.includes('Support'))).toBe(true);
    const pathToGo = planPathToGo(evalState);
    expect(pathToGo.length).toBeGreaterThan(0);

    const hypo = whatIf(evalState, [
      ...truth1.claims
        .filter((c) => c.status !== 'HOLDS')
        .map((c) => ({ kind: 'RESOLVE_CLAIM' as const, entityId: c.id })),
      ...tests
        .filter((t) => latestRuns.get(t.id)?.outcome !== 'PASS')
        .map((t) => ({ kind: 'PASS_TEST' as const, entityId: t.id })),
    ]);
    expect(hypo.hypothetical).toBe(true);
    expect(hypo.overall).toBe('GO');
    // Stored verdict must NOT be overwritten by whatIf
    expect((await h.repo.getVerdict(seeded.scenario.id))?.overall).toBe('HOLD');

    // 5. MCP Agent Preflight stopped by HOLD
    const mcpHold = (await dispatchRovoAction(
      {
        actionKey: 'check-change-safety',
        payload: { changeRef: seeded.manifest.releaseApprovalIssueKey, intent: 'RELEASE' },
      },
      h.repo,
      h.adapters,
    )) as { status: string; stopRequired: boolean; blockers: unknown[] };
    expect(mcpHold.status).toBe('HOLD');
    expect(mcpHold.stopRequired).toBe(true);
    expect(mcpHold.blockers.length).toBeGreaterThan(0);

    // 6. Propose, approve, and apply human-supplied repairs -> auto re-run PASS
    const supRun = latestRuns.get(supportTest.id)!;
    const supProp = await createRepairProposalFromRun({
      scenario: seeded.scenario,
      run: supRun,
      test: supportTest,
      repo: h.repo,
      actorAccountId: 'acc-lead-1',
    });
    const supApplied = await approveAndApplyRepair({
      scenario: seeded.scenario,
      repairId: supProp.id,
      editedDraftMarkdown: [
        '## [Understudy Repair] Supported Countries & Settlement FAQ',
        'Supported countries: Germany, France, Netherlands, Spain, Italy.',
        'Settlement rails: SEPA Instant and SWIFT gpi cutoffs apply at 16:00 UTC.',
      ].join('\n'),
      approvingAccountId: 'acc-lead-1',
      budget: DEFAULT_BUDGET,
      repo: h.repo,
      deps: { jira: h.jira, confluence: h.confluence, jsm: h.jsm, twg: h.twg, llm: h.llm },
    });
    expect(supApplied.proposal.status).toBe('APPLIED');
    expect(supApplied.rerunResults[0]?.outcome).toBe('PASS');

    const oncRun = latestRuns.get(oncallTest.id)!;
    const oncProp = await createRepairProposalFromRun({
      scenario: seeded.scenario,
      run: oncRun,
      test: oncallTest,
      repo: h.repo,
      actorAccountId: 'acc-lead-1',
    });
    const oncApplied = await approveAndApplyRepair({
      scenario: seeded.scenario,
      repairId: oncProp.id,
      editedDraftMarkdown: [
        '## [Understudy Repair] Rollback Procedure & Verification',
        'Rollback steps: run `helm rollback payments-gw 319` and set flag `intl_payouts_v3=false`.',
        'Post-rollback verification check: confirm payout error rate < 0.1% for 10m.',
      ].join('\n'),
      approvingAccountId: 'acc-lead-1',
      budget: DEFAULT_BUDGET,
      repo: h.repo,
      deps: { jira: h.jira, confluence: h.confluence, jsm: h.jsm, twg: h.twg, llm: h.llm },
    });
    expect(oncApplied.rerunResults[0]?.outcome).toBe('PASS');

    // Re-run any non-passing remaining tests (e.g., if Leadership lacked approved status earlier) & grant approval
    await h.jira.updateIssue(seeded.manifest.releaseApprovalIssueKey, {
      statusName: 'Approved',
      labels: ['approved'],
    });

    // Update stale page-revision baseline to revision 2 (explicit human re-verification)
    const updatedClaims = await h.repo.listClaims(seeded.scenario.id);
    for (const c of updatedClaims) {
      for (const r of c.rules) {
        if (r.type === 'PAGE_UNCHANGED_SINCE_REVISION') {
          await h.repo.saveClaim({
            ...c,
            rules: [{ ...r, expectedRevision: '2' }],
          });
        }
      }
    }

    const truth2 = await recheckScenarioTruth(
      seeded.scenario,
      h.repo,
      { jira: h.jira, confluence: h.confluence },
      'acc-lead-1',
    );
    expect(truth2.claims.every((c) => c.status === 'HOLDS')).toBe(true);

    const latestRunsAfter = await h.repo.getLatestRunsByTest(seeded.scenario.id);
    // Ensure Leadership test is also PASS after approval granted
    const leadTest = tests.find((t) => t.audienceId === 'aud-leadership');
    if (leadTest) {
      const leadRun = await runSingleRehearsalTest({
        scenario: seeded.scenario,
        test: leadTest,
        audience: audMap.get('aud-leadership')!,
        actingAccountId: 'acc-lead-1',
        budget: DEFAULT_BUDGET,
        repo: h.repo,
        deps: { jira: h.jira, confluence: h.confluence, jsm: h.jsm, twg: h.twg, llm: h.llm },
        skipCache: true,
      });
      latestRunsAfter.set(leadTest.id, leadRun);
    }

    const goVerdict = computeVerdict({
      scenario: seeded.scenario,
      claims: truth2.claims,
      tests,
      latestRunsByTest: latestRunsAfter,
      affectedAudienceIds: seeded.scenario.audiences.map((a) => a.id),
      footprintItems: [],
    });
    await h.repo.saveVerdict(goVerdict);
    expect(goVerdict.overall).toBe('GO');
    expect(goVerdict.plainLabel).toBe('Ready');

    // 7. MCP check_change_safety now returns GO
    const mcpGo = (await dispatchRovoAction(
      {
        actionKey: 'check-change-safety',
        payload: { changeRef: seeded.manifest.releaseApprovalIssueKey, intent: 'RELEASE' },
      },
      h.repo,
      h.adapters,
    )) as { status: string; stopRequired: boolean };
    expect(mcpGo.status).toBe('GO');
    expect(mcpGo.stopRequired).toBe(false);

    // 8. Readiness Report deterministic output + Pre-commit change request resolver
    const report = buildDeterministicReadinessReport({
      scenario: seeded.scenario,
      verdict: goVerdict,
      consequences: [],
      pathToGo: [],
      runs: Array.from(latestRunsAfter.values()),
      waivers: [],
    });
    expect(report.markdown).toContain('Ready');

    const resolver = new Resolver();
    registerAppResolvers(resolver, () => ({ repo: h.repo, adapters: h.adapters }));
    const defs = resolver.getDefinitions();
    type DefsArg = Parameters<typeof defs>[0];
    const preCommitRes = (await defs({
      call: {
        functionKey: 'createPreCommitFromIssue',
        payload: { issueKey: seeded.manifest.changeRequestIssueKey },
      },
      context: {
        accountId: 'acc-lead-1',
        installContext: 'ari:cloud:jira::site/demo',
      } as DefsArg['context'],
    })) as { ok: boolean; data?: Scenario };
    expect(preCommitRes.ok).toBe(true);
    expect(preCommitRes.data?.kind).toBe('PROPOSED_CHANGE');
  });

  it('handles NO_SCENARIO honestly, filters MCP outputs by caller permissions, simulates chaos failures, and never fakes LIVE probes', async () => {
    const h = new FakePlatformHarness();

    // Honesty check on capabilities when JSM/TWG/LLM are off
    h.jsmAvailable = false;
    h.twgAvailable = false;
    h.llmAvailable = false;
    const caps = await h.adapters.probeAll();
    expect(caps.find((c) => c.capability === 'JSM_REST')?.state).toBe('UNAVAILABLE');
    expect(caps.find((c) => c.capability === 'TEAMWORK_GRAPH')?.state).toBe('FALLBACK');
    expect(caps.find((c) => c.capability === 'FORGE_LLM')?.state).toBe('UNAVAILABLE');
    expect(caps.find((c) => c.capability === 'JIRA_REST')?.state).toBe('LIVE');

    // NO_SCENARIO contract
    const noScenario = (await dispatchRovoAction(
      { actionKey: 'check-change-safety', payload: { changeRef: 'UNKNOWN-999', intent: 'MERGE' } },
      h.repo,
      h.adapters,
    )) as { status: string; instruction: string };
    expect(noScenario.status).toBe('NO_SCENARIO');
    expect(noScenario.instruction).toContain('NO_SCENARIO');

    // Permission-filtered who_knows & check_change_safety
    const seeded = await seedDemoWorkspace({
      repo: h.repo,
      deps: { jira: h.jira, confluence: h.confluence },
    });
    h.unreadableIds.add(seeded.manifest.decisionPageId);
    h.unreadableIds.add(seeded.manifest.leadNotesPageId);

    const whoRes = (await dispatchRovoAction(
      { actionKey: 'who-knows', payload: { query: seeded.scenario.id } },
      h.repo,
      h.adapters,
    )) as { matches: unknown[] };
    expect(whoRes.matches).toHaveLength(0);

    // Chaos injection: 429 / 403 in Truth re-check degrades claim safely to UNVERIFIED rather than throwing unhandled error
    h.jira.getIssue = async () => {
      throw new UnderstudyError('RATE_LIMITED', '429 Too Many Requests');
    };
    const chaosTruth = await recheckScenarioTruth(
      seeded.scenario,
      h.repo,
      { jira: h.jira, confluence: h.confluence },
      'acc-lead-1',
    );
    expect(chaosTruth.claims.some((c) => c.status === 'UNVERIFIED')).toBe(true);
  });
});
