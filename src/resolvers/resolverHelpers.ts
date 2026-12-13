import { z } from 'zod';
import { okResult, toErrorEnvelope, UnderstudyError } from '../domain/errors';
import { SCHEMA_VERSION, type Audience, type Scenario } from '../domain/types';
import {
  ConfluenceRestAdapter,
  createAdapterBundle,
  ForgeLlmAdapter,
  ForgeQueueAdapter,
  JiraRestAdapter,
  JsmRestAdapter,
  TeamworkGraphAdapter,
  type AdapterBundle,
} from '../adapters';
import { computeVerdict } from '../engines';
import { KvsStorageAdapter } from '../storage/kvsStorage';
import { UnderstudyRepository } from '../storage/repository';

export interface ServiceContext {
  repo: UnderstudyRepository;
  adapters: AdapterBundle;
}

export function createProductionServices(): ServiceContext {
  const storage = new KvsStorageAdapter();
  const repo = new UnderstudyRepository(storage);
  const adapters = createAdapterBundle({
    jira: new JiraRestAdapter(),
    confluence: new ConfluenceRestAdapter(),
    jsm: new JsmRestAdapter(),
    twg: new TeamworkGraphAdapter(),
    llm: new ForgeLlmAdapter(),
    queue: new ForgeQueueAdapter(),
    storage,
  });
  return { repo, adapters };
}

export async function resolveActor(
  ctx: ServiceContext,
  contextAccountId?: string,
): Promise<string> {
  if (contextAccountId) return contextAccountId;
  try {
    const me = await ctx.adapters.jira.getCurrentUser();
    return me.accountId;
  } catch {
    return 'current-user';
  }
}

export async function recomputeAndPersistVerdict(scenario: Scenario, ctx: ServiceContext) {
  const [claims, tests, latestRunsByTest, footprintItems] = await Promise.all([
    ctx.repo.listClaims(scenario.id),
    ctx.repo.listTests(scenario.id),
    ctx.repo.getLatestRunsByTest(scenario.id),
    ctx.repo.listFootprintItems(scenario.id),
  ]);
  const verdict = computeVerdict({
    scenario,
    claims,
    tests,
    latestRunsByTest,
    affectedAudienceIds: scenario.audiences.map((a) => a.id),
    footprintItems,
  });
  await ctx.repo.saveVerdict(verdict);
  return verdict;
}

export async function requireScenario(
  repo: UnderstudyRepository,
  scenarioId: string,
): Promise<Scenario> {
  const s = await repo.getScenario(scenarioId);
  if (!s) throw new UnderstudyError('NOT_FOUND', `Scenario ${scenarioId} not found`);
  return s;
}

export function defaultAudiences(projectKey?: string, spaceKey?: string): Audience[] {
  const spaces = spaceKey ? [spaceKey] : [];
  const projects = projectKey ? [projectKey] : [];
  return [
    {
      id: 'aud-support',
      kind: 'SUPPORT',
      label: 'Support',
      scope: { confluenceSpaceKeys: spaces, jiraProjectKeys: [], jsmProjectKeys: projects },
    },
    {
      id: 'aud-sales',
      kind: 'SALES_OPS',
      label: 'Sales Ops',
      scope: { confluenceSpaceKeys: [], jiraProjectKeys: projects, jsmProjectKeys: [] },
    },
    {
      id: 'aud-oncall',
      kind: 'ONCALL',
      label: 'On-call',
      scope: { confluenceSpaceKeys: spaces, jiraProjectKeys: [], jsmProjectKeys: [] },
    },
    {
      id: 'aud-leadership',
      kind: 'LEADERSHIP',
      label: 'Leadership',
      scope: { confluenceSpaceKeys: spaces, jiraProjectKeys: projects, jsmProjectKeys: [] },
    },
    {
      id: 'aud-standin',
      kind: 'STAND_IN',
      label: 'Stand-in',
      scope: { confluenceSpaceKeys: spaces, jiraProjectKeys: projects, jsmProjectKeys: [] },
    },
  ];
}

export function wrapResolver<I>(
  schema: z.ZodType<I>,
  getServices: () => ServiceContext,
  fn: (input: I, ctx: ServiceContext, accountId: string) => Promise<unknown>,
) {
  return async (req: { payload?: unknown; context?: { accountId?: string } }) => {
    try {
      const parsed = schema.safeParse(req.payload ?? {});
      if (!parsed.success) {
        throw new UnderstudyError('VALIDATION_ERROR', 'Invalid resolver input', {
          detail: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
        });
      }
      const ctx = getServices();
      const actor = await resolveActor(ctx, req.context?.accountId);
      const data = await fn(parsed.data, ctx, actor);
      return okResult(data);
    } catch (err) {
      return toErrorEnvelope(err);
    }
  };
}

export { SCHEMA_VERSION };
