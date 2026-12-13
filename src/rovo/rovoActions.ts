import { deterministicId } from '../domain/hash';
import {
  verdictPlainLabelFor,
  type PathToGoStep,
  type Scenario,
  type SourceRef,
  type Verdict,
  type Waiver,
} from '../domain/types';
import type { AdapterBundle } from '../adapters';
import {
  buildConsequenceMap,
  buildDeterministicReadinessReport,
  computeVerdict,
  createRepairProposalFromRun,
  explainVerdict,
  planPathToGo,
  whatIf,
  type HypotheticalFix,
} from '../engines';
import type { UnderstudyRepository } from '../storage/repository';

export interface RovoActionRequest {
  actionKey: string;
  payload: Record<string, unknown>;
  context?: { accountId?: string };
}

async function resolveActor(adapters: AdapterBundle, req: RovoActionRequest): Promise<string> {
  if (req.context?.accountId) return req.context.accountId;
  try {
    const me = await adapters.jira.getCurrentUser();
    return me.accountId;
  } catch {
    return 'unknown-caller';
  }
}

async function filterReadableRefs(
  refs: SourceRef[],
  adapters: AdapterBundle,
): Promise<SourceRef[]> {
  const readable: SourceRef[] = [];
  for (const ref of refs) {
    try {
      if (ref.type === 'JIRA_ISSUE') {
        await adapters.jira.getIssue(ref.id);
        readable.push(ref);
      } else if (ref.type === 'CONFLUENCE_PAGE') {
        await adapters.confluence.getPage(ref.id);
        readable.push(ref);
      } else {
        readable.push(ref);
      }
    } catch {
      // Caller lacks read permission for this item; omit details to avoid leakage.
    }
  }
  return readable;
}

async function findScenario(
  repo: UnderstudyRepository,
  query: string,
): Promise<Scenario | undefined> {
  const byAnchor = await repo.findScenarioByAnchor(query);
  if (byAnchor) return byAnchor;
  const all = await repo.listScenarios();
  return all.find((s) => s.id === query || s.title.toLowerCase().includes(query.toLowerCase()));
}

async function loadState(scenario: Scenario, repo: UnderstudyRepository) {
  const [claims, tests, latestRunsByTest, footprintItems, repairs, waivers, runs] =
    await Promise.all([
      repo.listClaims(scenario.id),
      repo.listTests(scenario.id),
      repo.getLatestRunsByTest(scenario.id),
      repo.listFootprintItems(scenario.id),
      repo.listRepairs(scenario.id),
      repo.listWaivers(scenario.id),
      repo.listRuns(scenario.id),
    ]);
  const storedVerdict =
    (await repo.getVerdict(scenario.id)) ??
    computeVerdict({
      scenario,
      claims,
      tests,
      latestRunsByTest,
      affectedAudienceIds: scenario.audiences.map((a) => a.id),
      footprintItems,
    });
  return {
    scenario,
    claims,
    tests,
    latestRunsByTest,
    affectedAudienceIds: scenario.audiences.map((a) => a.id),
    footprintItems,
    repairs,
    waivers,
    runs,
    verdict: storedVerdict,
  };
}

export async function dispatchRovoAction(
  req: RovoActionRequest,
  repo: UnderstudyRepository,
  adapters: AdapterBundle,
): Promise<Record<string, unknown>> {
  const actor = await resolveActor(adapters, req);
  const p = req.payload ?? {};

  const finish = async (result: Record<string, unknown>) => {
    await repo.appendAudit({
      actor,
      action: `STAGE_MANAGER_TOOL:${req.actionKey}`,
      refs: [typeof p.scenarioId === 'string' ? p.scenarioId : String(p.changeRef ?? 'global')],
      before: p,
      after: { status: result.status ?? 'OK', actionKey: req.actionKey },
    });
    return result;
  };

  switch (req.actionKey) {
    case 'get-scenarios': {
      const kind = typeof p.kind === 'string' ? p.kind : undefined;
      const scenarios = (await repo.listScenarios()).filter((s) => !kind || s.kind === kind);
      const items = await Promise.all(
        scenarios.map(async (s) => {
          const v = await repo.getVerdict(s.id);
          return {
            id: s.id,
            title: s.title,
            kind: s.kind,
            targetDate: s.targetDate,
            overall: v?.overall ?? 'INSUFFICIENT_EVIDENCE',
            plainLabel: v?.plainLabel ?? "Can't tell yet",
          };
        }),
      );
      return finish({ scenarios: items, count: items.length });
    }

    case 'get-verdict': {
      const scenario = await findScenario(repo, String(p.scenarioId ?? ''));
      if (!scenario) {
        return finish({ status: 'NO_SCENARIO', plainLabel: 'No matching scenario' });
      }
      const st = await loadState(scenario, repo);
      const activeWaivers = st.waivers.filter(
        (w: Waiver) => w.status === 'ACTIVE' && Date.parse(w.expiresAt) > Date.now(),
      );
      return finish({
        scenarioId: scenario.id,
        title: scenario.title,
        overall: st.verdict.overall,
        plainLabel: st.verdict.plainLabel,
        axes: st.verdict.axes,
        counts: st.verdict.counts,
        activeWaivers,
      });
    }

    case 'explain-verdict': {
      const scenario = await findScenario(repo, String(p.scenarioId ?? ''));
      if (!scenario) return finish({ status: 'NO_SCENARIO' });
      const st = await loadState(scenario, repo);
      return finish({ scenarioId: scenario.id, explanation: explainVerdict(st.verdict, scenario) });
    }

    case 'list-failed-rehearsals': {
      const scenario = await findScenario(repo, String(p.scenarioId ?? ''));
      if (!scenario) return finish({ status: 'NO_SCENARIO' });
      const st = await loadState(scenario, repo);
      const failed = Array.from(st.latestRunsByTest.values()).filter(
        (r) => r.outcome === 'FAIL_MISSING' || r.outcome === 'FAIL_CONFLICT',
      );
      return finish({
        scenarioId: scenario.id,
        failedCount: failed.length,
        failedRuns: failed.map((r) => ({
          runId: r.id,
          testId: r.testId,
          audienceId: r.audienceId,
          outcome: r.outcome,
          missingContext: r.missingContext,
          summary: r.summary,
        })),
      });
    }

    case 'get-path-to-go': {
      const scenario = await findScenario(repo, String(p.scenarioId ?? ''));
      if (!scenario) return finish({ status: 'NO_SCENARIO' });
      const st = await loadState(scenario, repo);
      const consequences = buildConsequenceMap(st);
      const pathToGo = planPathToGo(st);
      return finish({
        scenarioId: scenario.id,
        overall: st.verdict.overall,
        plainLabel: st.verdict.plainLabel,
        consequences,
        pathToGo,
      });
    }

    case 'what-if': {
      const scenario = await findScenario(repo, String(p.scenarioId ?? ''));
      if (!scenario) return finish({ status: 'NO_SCENARIO' });
      const st = await loadState(scenario, repo);
      const resolveIds = String(p.resolveIds ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const fixes: HypotheticalFix[] = resolveIds.map((id) => {
        if (st.claims.some((c) => c.id === id)) return { kind: 'RESOLVE_CLAIM', entityId: id };
        if (st.tests.some((t) => t.id === id)) return { kind: 'PASS_TEST', entityId: id };
        return { kind: 'COVER_FOOTPRINT', entityId: id };
      });
      const hypotheticalVerdict: Verdict = whatIf(st, fixes);
      return finish({
        hypothetical: true,
        note: 'Hypothetical deterministic simulation only. Nothing persisted or written.',
        verdict: hypotheticalVerdict,
      });
    }

    case 'run-rehearsal': {
      const scenario = await findScenario(repo, String(p.scenarioId ?? ''));
      if (!scenario) return finish({ status: 'NO_SCENARIO' });
      const tests = (await repo.listTests(scenario.id)).filter(
        (t) => !p.testId || t.id === String(p.testId),
      );
      const settings = await repo.getSettings();
      const capped = tests.slice(0, settings.budget.maxTestsPerRun);
      const jobId = deterministicId('job', { s: scenario.id, at: Date.now() });
      await repo.saveJobStatus({
        jobId,
        scenarioId: scenario.id,
        status: 'QUEUED',
        totalTests: capped.length,
        completedTests: 0,
        runIds: [],
        startedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      await adapters.queue.push(
        capped.map((t) => ({
          kind: 'RUN_REHEARSAL_TEST',
          payload: { jobId, scenarioId: scenario.id, testId: t.id, actingAccountId: actor },
        })),
      );
      return finish({ jobId, queuedTests: capped.length, status: 'QUEUED' });
    }

    case 'prepare-repair': {
      const scenario = await findScenario(repo, String(p.scenarioId ?? ''));
      if (!scenario) return finish({ status: 'NO_SCENARIO' });
      const runs = await repo.listRuns(scenario.id);
      const run = runs.find((r) => r.id === String(p.runId ?? ''));
      if (!run) return finish({ status: 'NOT_FOUND', message: 'RehearsalRun not found' });
      const test = await repo.getTest(scenario.id, run.testId);
      if (!test) return finish({ status: 'NOT_FOUND', message: 'RehearsalTest not found' });
      const proposal = await createRepairProposalFromRun({
        scenario,
        run,
        test,
        repo,
        actorAccountId: actor,
      });
      return finish({
        proposalId: proposal.id,
        status: proposal.status,
        note: 'Proposal created only. A human must approve in Understudy before write-back.',
      });
    }

    case 'generate-readiness-report':
    case 'get-readiness-report': {
      const scenario = await findScenario(repo, String(p.scenarioId ?? ''));
      if (!scenario) return finish({ status: 'NO_SCENARIO' });
      const st = await loadState(scenario, repo);
      const consequences = buildConsequenceMap(st);
      const pathToGo = planPathToGo(st);
      const report = buildDeterministicReadinessReport({
        scenario,
        verdict: st.verdict,
        consequences,
        pathToGo,
        runs: st.runs,
        waivers: st.waivers,
      });
      await repo.saveReadinessReport(report);
      return finish({
        reportId: report.id,
        overall: report.overall,
        plainLabel: report.plainLabel,
        fingerprint: report.fingerprint,
        markdown: report.markdown,
        note: 'Generated in-app only. Publishing to Confluence/Jira requires a human click.',
      });
    }

    case 'create-review-task': {
      const scenario = await findScenario(repo, String(p.scenarioId ?? ''));
      if (!scenario || !scenario.anchors.jiraProjectKey) {
        return finish({ status: 'NO_SCENARIO', message: 'No target Jira project anchored.' });
      }
      const created = await adapters.jira.createIssue({
        projectKey: scenario.anchors.jiraProjectKey,
        summary: String(p.summary ?? `[Understudy Review] ${scenario.title}`),
        descriptionText: `Created via Stage Manager review action for scenario ${scenario.id}.`,
        labels: ['understudy-review'],
        assigneeAccountId: actor !== 'unknown-caller' ? actor : undefined,
      });
      return finish({ status: 'CREATED', issueKey: created.key, url: created.url });
    }

    case 'check-change-safety': {
      const changeRef = String(p.changeRef ?? '').trim();
      const intent = String(p.intent ?? 'RELEASE');
      const scenario = await findScenario(repo, changeRef);
      if (!scenario) {
        return finish({
          status: 'NO_SCENARIO',
          plainLabel: 'No matching scenario',
          intent,
          verdictAgeMs: 0,
          stale: false,
          blockers: [],
          pathToGo: [],
          waivers: [],
          links: [],
          instruction: 'Report NO_SCENARIO honestly instead of guessing.',
        });
      }

      const st = await loadState(scenario, repo);
      const policy = scenario.gatePolicyId
        ? await repo.getGatePolicy(scenario.gatePolicyId)
        : undefined;
      const ageMs = Math.max(0, Date.now() - Date.parse(st.verdict.computedAt));
      const stale = ageMs > (policy?.maxAgeHours ?? 24) * 3600 * 1000;
      const consequences = buildConsequenceMap(st);
      const pathToGo: PathToGoStep[] = planPathToGo(st);

      const blockers = await Promise.all(
        consequences.map(async (c) => ({
          id: c.id,
          kind: c.blockerKind,
          summary: c.summary,
          owner: c.owners[0] ?? scenario.createdBy,
          evidenceRefs: await filterReadableRefs(c.evidenceRefs, adapters),
        })),
      );

      const activeWaivers = st.waivers.filter(
        (w) => w.status === 'ACTIVE' && Date.parse(w.expiresAt) > Date.now(),
      );

      return finish({
        status: st.verdict.overall,
        plainLabel: verdictPlainLabelFor(st.verdict.overall),
        intent,
        scenarioId: scenario.id,
        scenarioTitle: scenario.title,
        verdictAgeMs: ageMs,
        stale,
        blockers,
        pathToGo,
        waivers: activeWaivers,
        links: Array.from(
          new Set(blockers.flatMap((b) => b.evidenceRefs.map((r) => r.url)).filter(Boolean)),
        ),
        stopRequired: st.verdict.overall === 'HOLD',
      });
    }

    case 'explain-claim': {
      const claimId = String(p.claimId ?? '');
      const scenarios = await repo.listScenarios();
      for (const scn of scenarios) {
        const claim = await repo.getClaim(scn.id, claimId);
        if (!claim) continue;
        const readableSource = await filterReadableRefs([claim.source], adapters);
        const drifts = (await repo.listDriftEvents(scn.id)).filter((d) => d.claimId === claim.id);
        return finish({
          claimId: claim.id,
          text: claim.text,
          status: claim.status,
          criticality: claim.criticality,
          rules: claim.rules,
          source: readableSource[0] ?? { id: claim.source.id, title: 'Restricted source' },
          driftEvents: drifts,
        });
      }
      return finish({ status: 'NOT_FOUND', claimId });
    }

    case 'who-knows': {
      const query = String(p.query ?? '').trim();
      const scenario = await findScenario(repo, query);
      const scenarios = scenario ? [scenario] : await repo.listScenarios();
      const matches = [];
      for (const scn of scenarios) {
        const items = await repo.listFootprintItems(scn.id);
        for (const item of items) {
          if (
            scenario ||
            item.source.id.toLowerCase().includes(query.toLowerCase()) ||
            item.subjectAccountId.toLowerCase().includes(query.toLowerCase()) ||
            item.source.title.toLowerCase().includes(query.toLowerCase())
          ) {
            const readable = await filterReadableRefs([item.source], adapters);
            if (readable.length > 0) {
              matches.push({
                scenarioId: scn.id,
                subjectAccountId: item.subjectAccountId,
                role: item.role,
                coverage: item.coverage,
                coverageReason: item.coverageReason,
                source: readable[0],
              });
            }
          }
        }
      }
      return finish({
        query,
        matches,
        note: 'Excludes private guided-handover interview answers; filtered by caller permissions.',
      });
    }

    default:
      return finish({ status: 'UNSUPPORTED_ACTION', actionKey: req.actionKey });
  }
}
