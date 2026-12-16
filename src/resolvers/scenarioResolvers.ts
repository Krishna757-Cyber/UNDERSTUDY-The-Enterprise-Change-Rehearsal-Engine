import type Resolver from '@forge/resolver';
import { z } from 'zod';
import { UnderstudyError } from '../domain/errors';
import { deterministicId, sha256Hex } from '../domain/hash';
import {
  AppSettingsSchema,
  ClaimRuleSchema,
  SCHEMA_VERSION,
  ScenarioKindSchema,
  VerdictAxisKeySchema,
  type Claim,
  type GatePolicy,
  type Scenario,
  type SourceRef,
} from '../domain/types';
import { mapConfluencePageToSourceRef, mapJiraIssueToSourceRef } from '../adapters';
import {
  applyDemoDriftChange,
  approveAndApplyRepair,
  buildConsequenceMap,
  buildImpactMap,
  buildReachMatrix,
  buildTemplateTests,
  canUserApproveRepair,
  computeTargetRunwayDates,
  computeVerdict,
  createRepairProposalFromRun,
  explainVerdict,
  planDryRun,
  planPathToGo,
  recheckScenarioTruth,
  rejectRepairProposal,
  removeDemoWorkspace,
  runSingleRehearsalTest,
  seedDemoWorkspace,
  summarizeOutcomes,
} from '../engines';
import {
  defaultAudiences,
  recomputeAndPersistVerdict,
  requireScenario,
  wrapResolver,
  type ServiceContext,
} from './resolverHelpers';

const EmptySchema = z.object({}).passthrough();
const ScenarioIdSchema = z.object({ scenarioId: z.string().min(1) });

export function registerScenarioResolvers(
  resolver: Resolver,
  getServices: () => ServiceContext,
): void {
  const wrap = <I>(
    schema: z.ZodType<I>,
    fn: (input: I, ctx: ServiceContext, accountId: string) => Promise<unknown>,
  ) => wrapResolver(schema, getServices, fn);

  resolver.define(
    'getBootstrap',
    wrap(EmptySchema, async (_p, ctx, actor) => {
      const [settings, capabilities, scenarios, seedManifest, notifications] = await Promise.all([
        ctx.repo.getSettings(),
        ctx.repo.getCapabilities(),
        ctx.repo.listScenarios(),
        ctx.repo.getSeedManifest(),
        ctx.repo.listNotifications(actor),
      ]);
      const scenarioSummaries = await Promise.all(
        scenarios.map(async (s) => ({
          scenario: s,
          verdict: await ctx.repo.getVerdict(s.id),
        })),
      );
      return {
        actorAccountId: actor,
        settings,
        capabilities,
        scenarios: scenarioSummaries,
        seedManifest,
        notifications,
      };
    }),
  );

  resolver.define(
    'probeCapabilities',
    wrap(EmptySchema, async (_p, ctx) => {
      const statuses = await ctx.adapters.probeAll();
      await ctx.repo.saveCapabilities(statuses);
      return statuses;
    }),
  );

  resolver.define(
    'getSettings',
    wrap(EmptySchema, async (_p, ctx) => ctx.repo.getSettings()),
  );
  resolver.define(
    'saveSettings',
    wrap(AppSettingsSchema, async (settings, ctx, actor) => {
      const saved = await ctx.repo.saveSettings(settings);
      await ctx.repo.appendAudit({
        actor,
        action: 'SETTINGS_UPDATED',
        refs: ['settings'],
        before: null,
        after: saved,
      });
      return saved;
    }),
  );

  resolver.define(
    'purgeAllData',
    wrap(EmptySchema, async (_p, ctx) => ctx.repo.purgeAllData()),
  );

  resolver.define(
    'loadDemoWorkspace',
    wrap(
      z.object({
        fallbackProjectKey: z.string().optional(),
        fallbackSpaceKey: z.string().optional(),
        includeAdversarial: z.boolean().optional(),
      }),
      async (p, ctx) => {
        const res = await seedDemoWorkspace({
          repo: ctx.repo,
          deps: ctx.adapters,
          fallbackProjectKey: p.fallbackProjectKey,
          fallbackSpaceKey: p.fallbackSpaceKey,
          includeAdversarial: p.includeAdversarial,
        });
        await recomputeAndPersistVerdict(res.scenario, ctx);
        return res;
      },
    ),
  );

  resolver.define(
    'removeDemoWorkspace',
    wrap(EmptySchema, async (_p, ctx, actor) => {
      return removeDemoWorkspace({ repo: ctx.repo, deps: ctx.adapters, actorAccountId: actor });
    }),
  );

  resolver.define(
    'applyDemoDrift',
    wrap(EmptySchema, async (_p, ctx, actor) => {
      const driftEdit = await applyDemoDriftChange({
        repo: ctx.repo,
        deps: ctx.adapters,
        actorAccountId: actor,
      });
      const manifest = await ctx.repo.getSeedManifest();
      if (manifest) {
        const scenario = await requireScenario(ctx.repo, manifest.scenarioId);
        await recheckScenarioTruth(scenario, ctx.repo, ctx.adapters, actor);
        await recomputeAndPersistVerdict(scenario, ctx);
      }
      return driftEdit;
    }),
  );

  resolver.define(
    'getScenarioWorkspace',
    wrap(ScenarioIdSchema, async ({ scenarioId }, ctx, actor) => {
      const scenario = await requireScenario(ctx.repo, scenarioId);
      const [
        claims,
        driftEvents,
        tests,
        runs,
        latestRunsByTest,
        repairs,
        footprintItems,
        consent,
        ownerAnswers,
        policy,
        waivers,
        reports,
        runwayCheckpoints,
        outcomes,
        hourlyUsage,
        settings,
      ] = await Promise.all([
        ctx.repo.listClaims(scenario.id),
        ctx.repo.listDriftEvents(scenario.id),
        ctx.repo.listTests(scenario.id),
        ctx.repo.listRuns(scenario.id),
        ctx.repo.getLatestRunsByTest(scenario.id),
        ctx.repo.listRepairs(scenario.id),
        ctx.repo.listFootprintItems(scenario.id),
        ctx.repo.getConsent(scenario.id, scenario.anchors.subjectAccountId ?? actor),
        ctx.repo.listOwnerAnswers(scenario.id),
        scenario.gatePolicyId
          ? ctx.repo.getGatePolicy(scenario.gatePolicyId)
          : Promise.resolve(undefined),
        ctx.repo.listWaivers(scenario.id),
        ctx.repo.listReadinessReports(scenario.id),
        ctx.repo.listRunwayCheckpoints(scenario.id),
        ctx.repo.listOutcomeLinks(scenario.id),
        ctx.repo.getHourlyBudgetUsage(scenario.id),
        ctx.repo.getSettings(),
      ]);

      const impactMap = await buildImpactMap(scenario, claims, actor, ctx.adapters);
      const storedVerdict =
        (await ctx.repo.getVerdict(scenario.id)) ??
        computeVerdict({
          scenario,
          claims,
          tests,
          latestRunsByTest,
          affectedAudienceIds: impactMap.affectedAudienceIds,
          footprintItems,
        });
      const state = {
        scenario,
        claims,
        tests,
        latestRunsByTest,
        affectedAudienceIds: impactMap.affectedAudienceIds,
        footprintItems,
        repairs,
      };
      const repairsWithPerms = await Promise.all(
        repairs.map(async (r) => ({
          ...r,
          canApprove: await canUserApproveRepair(r, ctx.adapters),
        })),
      );

      return {
        scenario,
        claims,
        driftEvents,
        tests,
        runs,
        repairs: repairsWithPerms,
        footprintItems,
        consent,
        ownerAnswers,
        verdict: storedVerdict,
        explainTree: explainVerdict(storedVerdict, scenario),
        consequences: buildConsequenceMap(state),
        pathToGo: planPathToGo(state),
        policy,
        waivers,
        reports,
        runwaySchedule: scenario.targetDate
          ? computeTargetRunwayDates(scenario.targetDate, settings.runwayCheckpointsDays)
          : [],
        runwayCheckpoints,
        impactMap,
        reachMatrix: buildReachMatrix(scenario, tests, latestRunsByTest),
        outcomeSummary: summarizeOutcomes(outcomes),
        hourlyUsage,
        budget: settings.budget,
      };
    }),
  );

  resolver.define(
    'createScenario',
    wrap(
      z.object({
        kind: ScenarioKindSchema,
        title: z.string().min(3),
        jiraProjectKey: z.string().optional(),
        confluenceSpaceKey: z.string().optional(),
        issueKeys: z.array(z.string()).default([]),
        confluencePageIds: z.array(z.string()).default([]),
        targetDate: z.string().optional(),
        requiredAxes: z.array(VerdictAxisKeySchema).optional(),
        subjectAccountId: z.string().optional(),
      }),
      async (p, ctx, actor) => {
        const id = deterministicId('scn', { title: p.title, kind: p.kind, at: Date.now() });
        const requiredAxes =
          p.requiredAxes && p.requiredAxes.length > 0
            ? p.requiredAxes
            : p.kind === 'TRANSITION'
              ? (['truth', 'reach', 'continuity'] as const)
              : (['truth', 'reach'] as const);
        const policy: GatePolicy = {
          schemaVersion: SCHEMA_VERSION,
          id: `policy-${id}`,
          scenarioId: id,
          blockOn: ['HOLD'],
          maxAgeHours: 24,
          approvalWindowDays: 2,
          failMode: 'FAIL_OPEN',
          approverAccountIds: [actor],
          notes: 'Scenario gate policy.',
        };
        await ctx.repo.saveGatePolicy(policy);

        const scenario: Scenario = {
          schemaVersion: SCHEMA_VERSION,
          id,
          kind: p.kind,
          title: p.title,
          anchors: {
            jiraProjectKey: p.jiraProjectKey,
            confluenceSpaceKey: p.confluenceSpaceKey,
            epicKeys: [],
            issueKeys: p.issueKeys,
            confluencePageIds: p.confluencePageIds,
            subjectAccountId: p.subjectAccountId ?? actor,
          },
          targetDate: p.targetDate,
          audiences: defaultAudiences(p.jiraProjectKey, p.confluenceSpaceKey),
          requiredAxes: [...requiredAxes],
          gatePolicyId: policy.id,
          escalationCommentsEnabled: false,
          createdBy: actor,
          createdAt: new Date().toISOString(),
          status: 'ACTIVE',
        };
        await ctx.repo.saveScenario(scenario);
        for (const t of buildTemplateTests(scenario)) await ctx.repo.saveTest(t);
        await recomputeAndPersistVerdict(scenario, ctx);
        return scenario;
      },
    ),
  );

  resolver.define(
    'createPreCommitFromIssue',
    wrap(z.object({ issueKey: z.string().min(1) }), async ({ issueKey }, ctx, actor) => {
      const existing = await ctx.repo.findScenarioByAnchor(issueKey);
      if (existing && existing.kind === 'PROPOSED_CHANGE') return existing;
      const issue = await ctx.adapters.jira.getIssue(issueKey);
      const manifest = await ctx.repo.getSeedManifest();
      const linkedKeys = [issue.key, ...issue.links.map((l) => l.linkedIssueKey)];
      const spaceKey = manifest?.spaceKey;
      const id = deterministicId('scn', { kind: 'PROPOSED_CHANGE', issueKey: issue.key });
      const policy: GatePolicy = {
        schemaVersion: SCHEMA_VERSION,
        id: `policy-${id}`,
        scenarioId: id,
        blockOn: ['HOLD'],
        maxAgeHours: 24,
        approvalWindowDays: 2,
        failMode: 'FAIL_OPEN',
        approverAccountIds: [actor],
        notes: 'Pre-commit advisory gate policy.',
      };
      await ctx.repo.saveGatePolicy(policy);

      const scenario: Scenario = {
        schemaVersion: SCHEMA_VERSION,
        id,
        kind: 'PROPOSED_CHANGE',
        title: `Pre-commit: ${issue.summary}`,
        description: `Pre-commit rehearsal anchored on ${issue.key} prior to approval.`,
        anchors: {
          jiraProjectKey: issue.projectKey,
          confluenceSpaceKey: spaceKey,
          epicKeys: [],
          issueKeys: linkedKeys,
          confluencePageIds: manifest
            ? [manifest.decisionPageId, manifest.supportFaqPageId, manifest.runbookPageId]
            : [],
          subjectAccountId: actor,
        },
        targetDate: issue.dueDate,
        audiences: defaultAudiences(issue.projectKey, spaceKey),
        requiredAxes: ['truth', 'reach'],
        gatePolicyId: policy.id,
        escalationCommentsEnabled: false,
        createdBy: actor,
        createdAt: new Date().toISOString(),
        status: 'ACTIVE',
      };
      await ctx.repo.saveScenario(scenario);

      const issueRef: SourceRef = mapJiraIssueToSourceRef(issue, 'REST');
      const approvalClaim: Claim = {
        schemaVersion: SCHEMA_VERSION,
        id: deterministicId('claim', { s: scenario.id, key: issue.key }),
        scenarioId: scenario.id,
        text: `Proposed change ${issue.key} approved before merge/release`,
        criticality: 'CRITICAL',
        source: { ...issueRef, capturedRevision: issueRef.version },
        ownerAccountId: issue.assigneeAccountId ?? actor,
        rules: [
          {
            id: deterministicId('rule', { s: scenario.id, key: issue.key }),
            type: 'APPROVAL_GRANTED',
            issueKey: issue.key,
            approvedStatuses: ['Done', 'Approved'],
            approvedLabels: ['approved'],
            requiredApproverAccountIds: [],
            approvalWindowDays: 2,
          },
        ],
        status: 'AT_RISK',
        lastCheckedAt: new Date().toISOString(),
      };
      await ctx.repo.saveClaim(approvalClaim);
      for (const t of buildTemplateTests(scenario)) await ctx.repo.saveTest(t);
      await recheckScenarioTruth(scenario, ctx.repo, ctx.adapters, actor);
      await recomputeAndPersistVerdict(scenario, ctx);
      return scenario;
    }),
  );

  resolver.define(
    'recheckTruth',
    wrap(ScenarioIdSchema, async ({ scenarioId }, ctx, actor) => {
      const scenario = await requireScenario(ctx.repo, scenarioId);
      const res = await recheckScenarioTruth(scenario, ctx.repo, ctx.adapters, actor);
      const verdict = await recomputeAndPersistVerdict(scenario, ctx);
      return { ...res, verdict };
    }),
  );

  resolver.define(
    'addClaimRule',
    wrap(
      z.object({
        scenarioId: z.string().min(1),
        text: z.string().min(4),
        criticality: z.enum(['CRITICAL', 'IMPORTANT', 'ROUTINE']),
        rule: ClaimRuleSchema,
      }),
      async (p, ctx, actor) => {
        const scenario = await requireScenario(ctx.repo, p.scenarioId);
        let sourceRef: SourceRef;
        if ('issueKey' in p.rule) {
          sourceRef = mapJiraIssueToSourceRef(
            await ctx.adapters.jira.getIssue(p.rule.issueKey),
            'REST',
          );
        } else if ('pageId' in p.rule) {
          sourceRef = mapConfluencePageToSourceRef(
            await ctx.adapters.confluence.getPage(p.rule.pageId),
            'REST',
          );
        } else {
          sourceRef = {
            schemaVersion: SCHEMA_VERSION,
            type: 'JIRA_ISSUE',
            id: scenario.anchors.issueKeys[0] ?? scenario.id,
            url: '',
            title: scenario.title,
            version: '1',
            updatedAt: new Date().toISOString(),
            excerptHash: sha256Hex(p.text),
            retrievedVia: 'APP',
          };
        }
        const claim: Claim = {
          schemaVersion: SCHEMA_VERSION,
          id: deterministicId('claim', { s: scenario.id, text: p.text, at: Date.now() }),
          scenarioId: scenario.id,
          text: p.text,
          criticality: p.criticality,
          source: { ...sourceRef, capturedRevision: sourceRef.version },
          ownerAccountId: actor,
          rules: [p.rule],
          status: 'UNVERIFIED',
          lastCheckedAt: new Date().toISOString(),
        };
        await ctx.repo.saveClaim(claim);
        await recheckScenarioTruth(scenario, ctx.repo, ctx.adapters, actor, new Set([claim.id]));
        return recomputeAndPersistVerdict(scenario, ctx);
      },
    ),
  );

  resolver.define(
    'grantIssueApproval',
    wrap(
      z.object({ scenarioId: z.string().min(1), issueKey: z.string().min(1) }),
      async ({ scenarioId, issueKey }, ctx, actor) => {
        const scenario = await requireScenario(ctx.repo, scenarioId);
        const issue = await ctx.adapters.jira.getIssue(issueKey);
        const nextLabels = Array.from(new Set([...issue.labels, 'approved']));
        await ctx.adapters.jira.updateIssue(issueKey, { labels: nextLabels, statusName: 'Done' });
        await recheckScenarioTruth(scenario, ctx.repo, ctx.adapters, actor);
        const verdict = await recomputeAndPersistVerdict(scenario, ctx);
        await ctx.repo.appendAudit({
          actor,
          action: 'RELEASE_APPROVAL_GRANTED',
          scenarioId: scenario.id,
          refs: [issueKey],
          before: { labels: issue.labels, status: issue.statusName },
          after: { labels: nextLabels, status: 'Done' },
        });
        return { issueKey, verdict };
      },
    ),
  );

  resolver.define(
    'reconfirmClaimBaseline',
    wrap(
      z.object({ scenarioId: z.string().min(1), claimId: z.string().min(1) }),
      async ({ scenarioId, claimId }, ctx, actor) => {
        const scenario = await requireScenario(ctx.repo, scenarioId);
        const claim = await ctx.repo.getClaim(scenario.id, claimId);
        if (!claim) {
          throw new UnderstudyError('NOT_FOUND', `Claim ${claimId} not found`);
        }
        const nextRules = await Promise.all(
          claim.rules.map(async (rule) => {
            if (rule.type === 'PAGE_UNCHANGED_SINCE_REVISION') {
              const latestPage = await ctx.adapters.confluence.getPage(rule.pageId);
              return { ...rule, expectedRevision: String(latestPage.versionNumber) };
            }
            return rule;
          }),
        );
        await ctx.repo.saveClaim({ ...claim, rules: nextRules });
        await recheckScenarioTruth(scenario, ctx.repo, ctx.adapters, actor, new Set([claim.id]));
        const verdict = await recomputeAndPersistVerdict(scenario, ctx);
        await ctx.repo.appendAudit({
          actor,
          action: 'CLAIM_BASELINE_RECONFIRMED',
          scenarioId: scenario.id,
          refs: [claim.id],
          before: { status: claim.status },
          after: { updatedRules: nextRules.length },
        });
        return { claimId, verdict };
      },
    ),
  );

  resolver.define(
    'dryRunRehearsals',
    wrap(ScenarioIdSchema, async ({ scenarioId }, ctx, actor) => {
      const scenario = await requireScenario(ctx.repo, scenarioId);
      const [tests, settings] = await Promise.all([
        ctx.repo.listTests(scenario.id),
        ctx.repo.getSettings(),
      ]);
      return planDryRun({
        scenario,
        tests,
        budget: settings.budget,
        repo: ctx.repo,
        deps: ctx.adapters,
        actingAccountId: actor,
      });
    }),
  );

  resolver.define(
    'runRehearsals',
    wrap(
      z.object({
        scenarioId: z.string().min(1),
        testIds: z.array(z.string()).optional(),
        asyncQueue: z.boolean().default(false),
      }),
      async (p, ctx, actor) => {
        const scenario = await requireScenario(ctx.repo, p.scenarioId);
        const [allTests, settings] = await Promise.all([
          ctx.repo.listTests(scenario.id),
          ctx.repo.getSettings(),
        ]);
        const selected = (
          p.testIds && p.testIds.length > 0
            ? allTests.filter((t) => p.testIds!.includes(t.id))
            : allTests
        ).slice(0, settings.budget.maxTestsPerRun);

        if (p.asyncQueue) {
          const jobId = deterministicId('job', { s: scenario.id, at: Date.now() });
          const job = {
            jobId,
            scenarioId: scenario.id,
            status: 'QUEUED' as const,
            totalTests: selected.length,
            completedTests: 0,
            runIds: [],
            startedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          await ctx.repo.saveJobStatus(job);
          await ctx.adapters.queue.push(
            selected.map((t) => ({
              kind: 'RUN_REHEARSAL_TEST',
              payload: { jobId, scenarioId: scenario.id, testId: t.id, actingAccountId: actor },
            })),
          );
          return { mode: 'QUEUED', job };
        }

        const audMap = new Map(scenario.audiences.map((a) => [a.id, a]));
        const runs = (
          await Promise.all(
            selected.map(async (test) => {
              const aud = audMap.get(test.audienceId);
              if (!aud) return undefined;
              return runSingleRehearsalTest({
                scenario,
                test,
                audience: aud,
                actingAccountId: actor,
                budget: settings.budget,
                repo: ctx.repo,
                deps: ctx.adapters,
              });
            }),
          )
        ).filter((r): r is NonNullable<typeof r> => Boolean(r));
        const verdict = await recomputeAndPersistVerdict(scenario, ctx);
        return { mode: 'SYNC', runs, verdict };
      },
    ),
  );

  resolver.define(
    'getJobStatus',
    wrap(z.object({ jobId: z.string().min(1) }), async ({ jobId }, ctx) =>
      ctx.repo.getJobStatus(jobId),
    ),
  );

  resolver.define(
    'proposeRepair',
    wrap(
      z.object({ scenarioId: z.string().min(1), runId: z.string().min(1) }),
      async ({ scenarioId, runId }, ctx, actor) => {
        const scenario = await requireScenario(ctx.repo, scenarioId);
        const runs = await ctx.repo.listRuns(scenario.id);
        const run = runs.find((r) => r.id === runId);
        if (!run) throw new UnderstudyError('NOT_FOUND', `Run ${runId} not found`);
        const test = await ctx.repo.getTest(scenario.id, run.testId);
        if (!test) throw new UnderstudyError('NOT_FOUND', `Test ${run.testId} not found`);
        return createRepairProposalFromRun({
          scenario,
          run,
          test,
          repo: ctx.repo,
          actorAccountId: actor,
          llm: ctx.adapters.llm,
        });
      },
    ),
  );

  resolver.define(
    'approveRepair',
    wrap(
      z.object({
        scenarioId: z.string().min(1),
        repairId: z.string().min(1),
        editedDraftMarkdown: z.string().optional(),
      }),
      async ({ scenarioId, repairId, editedDraftMarkdown }, ctx, actor) => {
        const scenario = await requireScenario(ctx.repo, scenarioId);
        const settings = await ctx.repo.getSettings();
        const res = await approveAndApplyRepair({
          scenario,
          repairId,
          editedDraftMarkdown,
          approvingAccountId: actor,
          budget: settings.budget,
          repo: ctx.repo,
          deps: ctx.adapters,
        });
        await recheckScenarioTruth(scenario, ctx.repo, ctx.adapters, actor);
        const verdict = await recomputeAndPersistVerdict(scenario, ctx);
        return { ...res, verdict };
      },
    ),
  );

  resolver.define(
    'rejectRepair',
    wrap(
      z.object({
        scenarioId: z.string().min(1),
        repairId: z.string().min(1),
        reason: z.string().min(5),
      }),
      async ({ scenarioId, repairId, reason }, ctx, actor) =>
        rejectRepairProposal({
          scenarioId,
          repairId,
          reason,
          actorAccountId: actor,
          repo: ctx.repo,
        }),
    ),
  );
}
