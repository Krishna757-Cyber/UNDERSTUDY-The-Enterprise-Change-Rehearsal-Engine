import type Resolver from '@forge/resolver';
import { z } from 'zod';
import { GatePolicySchema, OutcomeKindSchema, VerdictOverallSchema } from '../domain/types';
import {
  buildConsequenceMap,
  buildContinuityFootprint,
  buildDeterministicReadinessReport,
  diffReadinessReports,
  estimateBenchmarkCost,
  evaluateDueRunwayCheckpoints,
  linkScenarioOutcome,
  optInContinuityConsent,
  planPathToGo,
  publishReadinessReport,
  recordGuidedHandoverAnswer,
  requestContinuitySession,
  createGateWaiver,
  revokeGateWaiver,
  runLiveMutationBenchmark,
  runOfflineDeterministicBenchmark,
  runStoredGateEvaluation,
  whatIf,
  type HypotheticalFix,
} from '../engines';
import {
  recomputeAndPersistVerdict,
  requireScenario,
  wrapResolver,
  type ServiceContext,
} from './resolverHelpers';

const EmptySchema = z.object({}).passthrough();
const ScenarioIdSchema = z.object({ scenarioId: z.string().min(1) });

export function registerGovernanceResolvers(
  resolver: Resolver,
  getServices: () => ServiceContext,
): void {
  const wrap = <I>(
    schema: z.ZodType<I>,
    fn: (input: I, ctx: ServiceContext, accountId: string) => Promise<unknown>,
  ) => wrapResolver(schema, getServices, fn);

  resolver.define(
    'mapFootprint',
    wrap(
      z.object({ scenarioId: z.string().min(1), subjectAccountId: z.string().optional() }),
      async ({ scenarioId, subjectAccountId }, ctx, actor) => {
        const scenario = await requireScenario(ctx.repo, scenarioId);
        const subject = subjectAccountId ?? scenario.anchors.subjectAccountId ?? actor;
        const items = await buildContinuityFootprint({
          scenario,
          subjectAccountId: subject,
          viewerAccountId: actor,
          repo: ctx.repo,
          deps: ctx.adapters,
        });
        const verdict = await recomputeAndPersistVerdict(scenario, ctx);
        return { items, verdict };
      },
    ),
  );

  resolver.define(
    'requestContinuity',
    wrap(
      z.object({ scenarioId: z.string().min(1), subjectAccountId: z.string().min(1) }),
      async ({ scenarioId, subjectAccountId }, ctx, actor) =>
        requestContinuitySession({
          scenarioId,
          subjectAccountId,
          requestedByAccountId: actor,
          repo: ctx.repo,
        }),
    ),
  );

  resolver.define(
    'optInContinuity',
    wrap(
      z.object({ scenarioId: z.string().min(1), subjectAccountId: z.string().min(1) }),
      async ({ scenarioId, subjectAccountId }, ctx, actor) =>
        optInContinuityConsent({
          scenarioId,
          actingAccountId: actor,
          subjectAccountId,
          repo: ctx.repo,
        }),
    ),
  );

  resolver.define(
    'submitHandoverAnswer',
    wrap(
      z.object({
        scenarioId: z.string().min(1),
        subjectAccountId: z.string().min(1),
        footprintItemId: z.string().min(1),
        whatIOwn: z.string().min(3),
        howToDoIt: z.string().min(3),
        whoToAsk: z.string().min(2),
        knownTraps: z.string().min(3),
        whereThingsLive: z.string().min(3),
      }),
      async (p, ctx, actor) => {
        const scenario = await requireScenario(ctx.repo, p.scenarioId);
        const res = await recordGuidedHandoverAnswer({
          scenario,
          actingAccountId: actor,
          subjectAccountId: p.subjectAccountId,
          footprintItemId: p.footprintItemId,
          whatIOwn: p.whatIOwn,
          howToDoIt: p.howToDoIt,
          whoToAsk: p.whoToAsk,
          knownTraps: p.knownTraps,
          whereThingsLive: p.whereThingsLive,
          repo: ctx.repo,
        });
        const verdict = await recomputeAndPersistVerdict(scenario, ctx);
        return { ...res, verdict };
      },
    ),
  );

  resolver.define(
    'evaluateWhatIf',
    wrap(
      z.object({
        scenarioId: z.string().min(1),
        fixes: z.array(
          z.object({
            kind: z.enum(['RESOLVE_CLAIM', 'PASS_TEST', 'COVER_FOOTPRINT']),
            entityId: z.string().min(1),
          }),
        ),
      }),
      async ({ scenarioId, fixes }, ctx) => {
        const scenario = await requireScenario(ctx.repo, scenarioId);
        const [claims, tests, latestRunsByTest, footprintItems, repairs] = await Promise.all([
          ctx.repo.listClaims(scenario.id),
          ctx.repo.listTests(scenario.id),
          ctx.repo.getLatestRunsByTest(scenario.id),
          ctx.repo.listFootprintItems(scenario.id),
          ctx.repo.listRepairs(scenario.id),
        ]);
        return whatIf(
          {
            scenario,
            claims,
            tests,
            latestRunsByTest,
            affectedAudienceIds: scenario.audiences.map((a) => a.id),
            footprintItems,
            repairs,
          },
          fixes as HypotheticalFix[],
        );
      },
    ),
  );

  resolver.define(
    'generateReadinessReport',
    wrap(ScenarioIdSchema, async ({ scenarioId }, ctx) => {
      const scenario = await requireScenario(ctx.repo, scenarioId);
      const [
        claims,
        tests,
        latestRunsByTest,
        footprintItems,
        repairs,
        waivers,
        runs,
        existingReports,
      ] = await Promise.all([
        ctx.repo.listClaims(scenario.id),
        ctx.repo.listTests(scenario.id),
        ctx.repo.getLatestRunsByTest(scenario.id),
        ctx.repo.listFootprintItems(scenario.id),
        ctx.repo.listRepairs(scenario.id),
        ctx.repo.listWaivers(scenario.id),
        ctx.repo.listRuns(scenario.id),
        ctx.repo.listReadinessReports(scenario.id),
      ]);
      const verdict = await recomputeAndPersistVerdict(scenario, ctx);
      const state = {
        scenario,
        claims,
        tests,
        latestRunsByTest,
        affectedAudienceIds: scenario.audiences.map((a) => a.id),
        footprintItems,
        repairs,
      };
      const report = buildDeterministicReadinessReport({
        scenario,
        verdict,
        consequences: buildConsequenceMap(state),
        pathToGo: planPathToGo(state),
        runs,
        waivers,
      });
      const prev = existingReports[0];
      const diff = prev ? diffReadinessReports(prev.markdown, report.markdown) : undefined;
      await ctx.repo.saveReadinessReport(report);
      return { report, diff };
    }),
  );

  resolver.define(
    'publishReadinessReport',
    wrap(
      z.object({
        scenarioId: z.string().min(1),
        reportId: z.string().min(1),
        targetKind: z.enum(['CONFLUENCE_PAGE', 'JIRA_COMMENT']),
        targetLocation: z.string().min(1),
      }),
      async ({ scenarioId, reportId, targetKind, targetLocation }, ctx, actor) => {
        const scenario = await requireScenario(ctx.repo, scenarioId);
        return publishReadinessReport({
          scenario,
          reportId,
          targetKind,
          targetLocation,
          actorAccountId: actor,
          repo: ctx.repo,
          deps: ctx.adapters,
        });
      },
    ),
  );

  resolver.define(
    'dryRunGate',
    wrap(
      z.object({
        issueKey: z.string().min(1),
        transitionId: z.string().default('Approve release'),
      }),
      async ({ issueKey, transitionId }, ctx) =>
        runStoredGateEvaluation({ issueKey, transitionId, repo: ctx.repo }),
    ),
  );

  resolver.define(
    'saveGatePolicy',
    wrap(GatePolicySchema, async (policy, ctx, actor) => {
      await ctx.repo.saveGatePolicy(policy);
      await ctx.repo.appendAudit({
        actor,
        action: 'GATE_POLICY_UPDATED',
        scenarioId: policy.scenarioId,
        refs: [policy.id],
        before: null,
        after: policy,
      });
      return policy;
    }),
  );

  resolver.define(
    'createWaiver',
    wrap(
      z.object({
        scenarioId: z.string().min(1),
        waivedStates: z.array(VerdictOverallSchema).min(1),
        reason: z.string().min(20),
        expiryDays: z.number().int().min(1).max(14).default(7),
      }),
      async (p, ctx, actor) => {
        const scenario = await requireScenario(ctx.repo, p.scenarioId);
        return createGateWaiver({
          scenario,
          waivedStates: p.waivedStates,
          reason: p.reason,
          expiryDays: p.expiryDays,
          approverAccountId: actor,
          repo: ctx.repo,
        });
      },
    ),
  );

  resolver.define(
    'revokeWaiver',
    wrap(
      z.object({ scenarioId: z.string().min(1), waiverId: z.string().min(1) }),
      async ({ scenarioId, waiverId }, ctx, actor) => {
        const scenario = await requireScenario(ctx.repo, scenarioId);
        return revokeGateWaiver({ scenario, waiverId, actorAccountId: actor, repo: ctx.repo });
      },
    ),
  );

  resolver.define(
    'listGateDecisions',
    wrap(EmptySchema, async (_p, ctx) => ctx.repo.listGateDecisions(50)),
  );

  resolver.define(
    'runRunwayCheck',
    wrap(ScenarioIdSchema, async ({ scenarioId }, ctx, actor) => {
      const scenario = await requireScenario(ctx.repo, scenarioId);
      const settings = await ctx.repo.getSettings();
      return evaluateDueRunwayCheckpoints({
        scenario,
        checkpointDays: settings.runwayCheckpointsDays,
        budget: settings.budget,
        repo: ctx.repo,
        deps: ctx.adapters,
        actorAccountId: actor,
      });
    }),
  );

  resolver.define(
    'toggleEscalationComments',
    wrap(
      z.object({ scenarioId: z.string().min(1), enabled: z.boolean() }),
      async ({ scenarioId, enabled }, ctx, actor) => {
        const scenario = await requireScenario(ctx.repo, scenarioId);
        const updated = { ...scenario, escalationCommentsEnabled: enabled };
        await ctx.repo.saveScenario(updated);
        await ctx.repo.appendAudit({
          actor,
          action: 'RUNWAY_ESCALATION_TOGGLED',
          scenarioId: scenario.id,
          refs: [scenario.id],
          before: { enabled: scenario.escalationCommentsEnabled },
          after: { enabled },
        });
        return updated;
      },
    ),
  );

  resolver.define(
    'getBenchmarkState',
    wrap(EmptySchema, async (_p, ctx) => ({
      runs: await ctx.repo.listBenchmarkRuns(),
      estimate: estimateBenchmarkCost(3),
    })),
  );

  resolver.define(
    'runOfflineBenchmark',
    wrap(
      z.object({ repeats: z.number().int().min(1).max(10).default(5) }),
      async ({ repeats }, ctx, actor) =>
        runOfflineDeterministicBenchmark({ repo: ctx.repo, startedBy: actor, repeats }),
    ),
  );

  resolver.define(
    'runLiveBenchmark',
    wrap(
      z.object({ confirmedCost: z.boolean(), repeats: z.number().int().min(1).max(5).default(3) }),
      async ({ confirmedCost, repeats }, ctx, actor) =>
        runLiveMutationBenchmark({
          repo: ctx.repo,
          deps: ctx.adapters,
          actorAccountId: actor,
          confirmedCost,
          repeats,
        }),
    ),
  );

  resolver.define(
    'linkOutcome',
    wrap(
      z.object({
        scenarioId: z.string().min(1),
        issueKey: z.string().min(2),
        kind: OutcomeKindSchema,
        summary: z.string().min(3),
      }),
      async (p, ctx, actor) => {
        const scenario = await requireScenario(ctx.repo, p.scenarioId);
        const verdict = await ctx.repo.getVerdict(scenario.id);
        return linkScenarioOutcome({
          scenarioId: scenario.id,
          issueKey: p.issueKey,
          kind: p.kind,
          summary: p.summary,
          verdictAtRelease: verdict?.overall,
          actorAccountId: actor,
          repo: ctx.repo,
        });
      },
    ),
  );

  resolver.define(
    'listAuditEvents',
    wrap(EmptySchema, async (_p, ctx) => ctx.repo.listAuditEvents(100)),
  );
}
