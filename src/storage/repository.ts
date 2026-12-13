import {
  AppSettingsSchema,
  type AppSettings,
  type AuditEvent,
  type BenchmarkRun,
  type CapabilityStatus,
  type Claim,
  type ContinuityConsent,
  type DriftEvent,
  type FootprintItem,
  type GateDecision,
  type GatePolicy,
  type NotificationItem,
  type OutcomeLink,
  type OwnerAnswer,
  type ReadinessReport,
  type RehearsalJobStatus,
  type RehearsalRun,
  type RehearsalTest,
  type RepairProposal,
  type RunwayCheckpoint,
  type Scenario,
  type SeedManifest,
  type Verdict,
  type Waiver,
} from '../domain/types';
import { deterministicId, sha256Hex } from '../domain/hash';
import type { StoragePort } from './storagePort';

export interface ResourceClaimPointer {
  scenarioId: string;
  claimId: string;
}

export interface BudgetHourUsage {
  calls: number;
  costUnits: number;
}

const PREFIX = 'understudy:';

export class UnderstudyRepository {
  public constructor(private readonly storage: StoragePort) {}

  private async listValues<T>(prefix: string): Promise<T[]> {
    const entries = await this.storage.listByPrefix<T>(prefix);
    return entries.map((e) => e.value);
  }

  private async deletePrefix(prefix: string): Promise<number> {
    const entries = await this.storage.listByPrefix<unknown>(prefix);
    await Promise.all(entries.map((entry) => this.storage.delete(entry.key)));
    return entries.length;
  }

  // --- Scenarios ---
  public async saveScenario(scenario: Scenario): Promise<void> {
    await this.storage.set(`${PREFIX}scenario:${scenario.id}`, scenario);
  }

  public async getScenario(scenarioId: string): Promise<Scenario | undefined> {
    return this.storage.get<Scenario>(`${PREFIX}scenario:${scenarioId}`);
  }

  public async listScenarios(): Promise<Scenario[]> {
    const items = await this.listValues<Scenario>(`${PREFIX}scenario:`);
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public async deleteScenarioTree(scenarioId: string): Promise<void> {
    await this.storage.delete(`${PREFIX}scenario:${scenarioId}`);
    await this.storage.delete(`${PREFIX}verdict:${scenarioId}`);
    await Promise.all([
      this.deletePrefix(`${PREFIX}claim:${scenarioId}:`),
      this.deletePrefix(`${PREFIX}drift:${scenarioId}:`),
      this.deletePrefix(`${PREFIX}test:${scenarioId}:`),
      this.deletePrefix(`${PREFIX}run:${scenarioId}:`),
      this.deletePrefix(`${PREFIX}repair:${scenarioId}:`),
      this.deletePrefix(`${PREFIX}footprint:${scenarioId}:`),
      this.deletePrefix(`${PREFIX}consent:${scenarioId}:`),
      this.deletePrefix(`${PREFIX}answer:${scenarioId}:`),
      this.deletePrefix(`${PREFIX}waiver:${scenarioId}:`),
      this.deletePrefix(`${PREFIX}report:${scenarioId}:`),
      this.deletePrefix(`${PREFIX}runway:${scenarioId}:`),
      this.deletePrefix(`${PREFIX}outcome:${scenarioId}:`),
      this.deletePrefix(`${PREFIX}budget:${scenarioId}:`),
    ]);
  }

  // --- Claims & Resource Index ---
  public async saveClaim(claim: Claim): Promise<void> {
    await this.storage.set(`${PREFIX}claim:${claim.scenarioId}:${claim.id}`, claim);
    const resourceIds = new Set<string>([claim.source.id]);
    for (const rule of claim.rules) {
      if ('issueKey' in rule) resourceIds.add(rule.issueKey);
      if ('pageId' in rule) resourceIds.add(rule.pageId);
      if ('versionId' in rule) resourceIds.add(rule.versionId);
    }
    for (const resId of resourceIds) {
      const idxKey = `${PREFIX}residx:${resId}`;
      const existing = (await this.storage.get<ResourceClaimPointer[]>(idxKey)) ?? [];
      if (!existing.some((p) => p.claimId === claim.id && p.scenarioId === claim.scenarioId)) {
        existing.push({ scenarioId: claim.scenarioId, claimId: claim.id });
        await this.storage.set(idxKey, existing);
      }
    }
  }

  public async getClaim(scenarioId: string, claimId: string): Promise<Claim | undefined> {
    return this.storage.get<Claim>(`${PREFIX}claim:${scenarioId}:${claimId}`);
  }

  public async listClaims(scenarioId: string): Promise<Claim[]> {
    return this.listValues<Claim>(`${PREFIX}claim:${scenarioId}:`);
  }

  public async findClaimsByResource(resourceId: string): Promise<Claim[]> {
    const pointers =
      (await this.storage.get<ResourceClaimPointer[]>(`${PREFIX}residx:${resourceId}`)) ?? [];
    const results: Claim[] = [];
    for (const ptr of pointers) {
      const claim = await this.getClaim(ptr.scenarioId, ptr.claimId);
      if (claim) results.push(claim);
    }
    return results;
  }

  // --- Drift Events (de-duplicated by fingerprint) ---
  public async recordDriftEvent(
    event: DriftEvent,
  ): Promise<{ stored: boolean; event: DriftEvent }> {
    const key = `${PREFIX}drift:${event.scenarioId}:${event.fingerprint}`;
    const existing = await this.storage.get<DriftEvent>(key);
    if (existing) {
      return { stored: false, event: existing };
    }
    await this.storage.set(key, event);
    return { stored: true, event };
  }

  public async listDriftEvents(scenarioId: string): Promise<DriftEvent[]> {
    const items = await this.listValues<DriftEvent>(`${PREFIX}drift:${scenarioId}:`);
    return items.sort((a, b) => b.time.localeCompare(a.time));
  }

  // --- Rehearsal Tests & Runs & Cache & Jobs ---
  public async saveTest(test: RehearsalTest): Promise<void> {
    await this.storage.set(`${PREFIX}test:${test.scenarioId}:${test.id}`, test);
  }

  public async getTest(scenarioId: string, testId: string): Promise<RehearsalTest | undefined> {
    return this.storage.get<RehearsalTest>(`${PREFIX}test:${scenarioId}:${testId}`);
  }

  public async listTests(scenarioId: string): Promise<RehearsalTest[]> {
    return this.listValues<RehearsalTest>(`${PREFIX}test:${scenarioId}:`);
  }

  public async saveRun(run: RehearsalRun): Promise<void> {
    await this.storage.set(`${PREFIX}run:${run.scenarioId}:${run.id}`, run);
  }

  public async listRuns(scenarioId: string): Promise<RehearsalRun[]> {
    const items = await this.listValues<RehearsalRun>(`${PREFIX}run:${scenarioId}:`);
    return items.sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
  }

  public async getLatestRunsByTest(scenarioId: string): Promise<Map<string, RehearsalRun>> {
    const runs = await this.listRuns(scenarioId);
    const map = new Map<string, RehearsalRun>();
    for (const run of runs) {
      if (!map.has(run.testId)) {
        map.set(run.testId, run);
      }
    }
    return map;
  }

  public async getCachedRun(cacheKey: string): Promise<RehearsalRun | undefined> {
    return this.storage.get<RehearsalRun>(`${PREFIX}cache:${cacheKey}`);
  }

  public async setCachedRun(cacheKey: string, run: RehearsalRun): Promise<void> {
    await this.storage.set(`${PREFIX}cache:${cacheKey}`, run);
  }

  public async saveJobStatus(job: RehearsalJobStatus): Promise<void> {
    await this.storage.set(`${PREFIX}job:${job.jobId}`, job);
  }

  public async getJobStatus(jobId: string): Promise<RehearsalJobStatus | undefined> {
    return this.storage.get<RehearsalJobStatus>(`${PREFIX}job:${jobId}`);
  }

  // --- Repairs ---
  public async saveRepair(proposal: RepairProposal): Promise<void> {
    await this.storage.set(`${PREFIX}repair:${proposal.scenarioId}:${proposal.id}`, proposal);
  }

  public async getRepair(
    scenarioId: string,
    repairId: string,
  ): Promise<RepairProposal | undefined> {
    return this.storage.get<RepairProposal>(`${PREFIX}repair:${scenarioId}:${repairId}`);
  }

  public async listRepairs(scenarioId: string): Promise<RepairProposal[]> {
    const items = await this.listValues<RepairProposal>(`${PREFIX}repair:${scenarioId}:`);
    return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  // --- Continuity ---
  public async saveFootprintItem(item: FootprintItem): Promise<void> {
    await this.storage.set(`${PREFIX}footprint:${item.scenarioId}:${item.id}`, item);
  }

  public async listFootprintItems(scenarioId: string): Promise<FootprintItem[]> {
    return this.listValues<FootprintItem>(`${PREFIX}footprint:${scenarioId}:`);
  }

  public async clearFootprintItems(scenarioId: string): Promise<void> {
    await this.deletePrefix(`${PREFIX}footprint:${scenarioId}:`);
  }

  public async saveConsent(consent: ContinuityConsent): Promise<void> {
    await this.storage.set(
      `${PREFIX}consent:${consent.scenarioId}:${consent.subjectAccountId}`,
      consent,
    );
  }

  public async getConsent(
    scenarioId: string,
    subjectAccountId: string,
  ): Promise<ContinuityConsent | undefined> {
    return this.storage.get<ContinuityConsent>(
      `${PREFIX}consent:${scenarioId}:${subjectAccountId}`,
    );
  }

  public async saveOwnerAnswer(answer: OwnerAnswer): Promise<void> {
    await this.storage.set(`${PREFIX}answer:${answer.scenarioId}:${answer.id}`, answer);
  }

  public async listOwnerAnswers(scenarioId: string): Promise<OwnerAnswer[]> {
    return this.listValues<OwnerAnswer>(`${PREFIX}answer:${scenarioId}:`);
  }

  // --- Verdicts ---
  public async saveVerdict(verdict: Verdict): Promise<void> {
    if (verdict.hypothetical) {
      throw new Error('Invariant violation: hypothetical verdicts must never be persisted');
    }
    await this.storage.set(`${PREFIX}verdict:${verdict.scenarioId}`, verdict);
  }

  public async getVerdict(scenarioId: string): Promise<Verdict | undefined> {
    return this.storage.get<Verdict>(`${PREFIX}verdict:${scenarioId}`);
  }

  // --- Gate Policy, Waivers, Decisions ---
  public async saveGatePolicy(policy: GatePolicy): Promise<void> {
    await this.storage.set(`${PREFIX}gatepolicy:${policy.id}`, policy);
  }

  public async getGatePolicy(policyId: string): Promise<GatePolicy | undefined> {
    return this.storage.get<GatePolicy>(`${PREFIX}gatepolicy:${policyId}`);
  }

  public async listGatePolicies(): Promise<GatePolicy[]> {
    return this.listValues<GatePolicy>(`${PREFIX}gatepolicy:`);
  }

  public async saveWaiver(waiver: Waiver): Promise<void> {
    await this.storage.set(`${PREFIX}waiver:${waiver.scenarioId}:${waiver.id}`, waiver);
  }

  public async listWaivers(scenarioId: string): Promise<Waiver[]> {
    const items = await this.listValues<Waiver>(`${PREFIX}waiver:${scenarioId}:`);
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public async recordGateDecision(decision: GateDecision): Promise<void> {
    await this.storage.set(`${PREFIX}gatedecision:${decision.at}_${decision.id}`, decision);
  }

  public async listGateDecisions(limit = 50): Promise<GateDecision[]> {
    const items = await this.listValues<GateDecision>(`${PREFIX}gatedecision:`);
    return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
  }

  // --- Readiness Reports ---
  public async saveReadinessReport(report: ReadinessReport): Promise<void> {
    await this.storage.set(`${PREFIX}report:${report.scenarioId}:${report.id}`, report);
  }

  public async listReadinessReports(scenarioId: string): Promise<ReadinessReport[]> {
    const items = await this.listValues<ReadinessReport>(`${PREFIX}report:${scenarioId}:`);
    return items.sort((a, b) => b.generatedAt.localeCompare(a.generatedAt));
  }

  // --- Runway ---
  public async saveRunwayCheckpoint(checkpoint: RunwayCheckpoint): Promise<void> {
    await this.storage.set(
      `${PREFIX}runway:${checkpoint.scenarioId}:T-${checkpoint.tMinusDays}`,
      checkpoint,
    );
  }

  public async listRunwayCheckpoints(scenarioId: string): Promise<RunwayCheckpoint[]> {
    const items = await this.listValues<RunwayCheckpoint>(`${PREFIX}runway:${scenarioId}:`);
    return items.sort((a, b) => b.tMinusDays - a.tMinusDays);
  }

  // --- Benchmark ---
  public async saveBenchmarkRun(run: BenchmarkRun): Promise<void> {
    await this.storage.set(`${PREFIX}benchmark:${run.startedAt}_${run.id}`, run);
  }

  public async listBenchmarkRuns(): Promise<BenchmarkRun[]> {
    const items = await this.listValues<BenchmarkRun>(`${PREFIX}benchmark:`);
    return items.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  }

  // --- Outcomes (P17 Stretch) ---
  public async saveOutcomeLink(outcome: OutcomeLink): Promise<void> {
    await this.storage.set(`${PREFIX}outcome:${outcome.scenarioId}:${outcome.id}`, outcome);
  }

  public async listOutcomeLinks(scenarioId: string): Promise<OutcomeLink[]> {
    const items = await this.listValues<OutcomeLink>(`${PREFIX}outcome:${scenarioId}:`);
    return items.sort((a, b) => b.linkedAt.localeCompare(a.linkedAt));
  }

  // --- Notifications & Budgets ---
  public async saveNotification(notification: NotificationItem): Promise<boolean> {
    const key = `${PREFIX}notif:${notification.recipientAccountId}:${notification.fingerprint}`;
    const existing = await this.storage.get<NotificationItem>(key);
    if (existing) return false;
    await this.storage.set(key, notification);
    return true;
  }

  public async listNotifications(accountId?: string): Promise<NotificationItem[]> {
    const prefix = accountId ? `${PREFIX}notif:${accountId}:` : `${PREFIX}notif:`;
    const items = await this.listValues<NotificationItem>(prefix);
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public async getHourlyBudgetUsage(
    scenarioId: string,
    now = new Date(),
  ): Promise<BudgetHourUsage> {
    const bucket = now.toISOString().slice(0, 13);
    return (
      (await this.storage.get<BudgetHourUsage>(`${PREFIX}budget:${scenarioId}:${bucket}`)) ?? {
        calls: 0,
        costUnits: 0,
      }
    );
  }

  public async addBudgetUsage(
    scenarioId: string,
    callsDelta: number,
    costDelta: number,
    now = new Date(),
  ): Promise<BudgetHourUsage> {
    const bucket = now.toISOString().slice(0, 13);
    const key = `${PREFIX}budget:${scenarioId}:${bucket}`;
    const current = await this.getHourlyBudgetUsage(scenarioId, now);
    const updated = {
      calls: current.calls + callsDelta,
      costUnits: Number((current.costUnits + costDelta).toFixed(4)),
    };
    await this.storage.set(key, updated);
    return updated;
  }

  // --- Append-Only Audit Log ---
  public async appendAudit(input: {
    actor: string;
    action: string;
    scenarioId?: string;
    refs: string[];
    before: unknown;
    after: unknown;
    detail?: string;
  }): Promise<AuditEvent> {
    const at = new Date().toISOString();
    const beforeHash = sha256Hex(input.before ?? null);
    const afterHash = sha256Hex(input.after ?? null);
    const id = deterministicId('aud', { at, actor: input.actor, action: input.action, afterHash });
    const event: AuditEvent = {
      id,
      at,
      actor: input.actor,
      action: input.action,
      ...(input.scenarioId ? { scenarioId: input.scenarioId } : {}),
      refs: input.refs,
      beforeHash,
      afterHash,
      ...(input.detail ? { detail: input.detail } : {}),
    };
    await this.storage.set(`${PREFIX}audit:${at}_${id}`, event);
    return event;
  }

  public async listAuditEvents(limit = 100): Promise<AuditEvent[]> {
    const items = await this.listValues<AuditEvent>(`${PREFIX}audit:`);
    return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
  }

  // --- Seed Manifest, Settings, Capabilities ---
  public async saveSeedManifest(manifest: SeedManifest): Promise<void> {
    await this.storage.set(`${PREFIX}seed:manifest`, manifest);
  }

  public async getSeedManifest(): Promise<SeedManifest | undefined> {
    return this.storage.get<SeedManifest>(`${PREFIX}seed:manifest`);
  }

  public async deleteSeedManifest(): Promise<void> {
    await this.storage.delete(`${PREFIX}seed:manifest`);
  }

  public async getSettings(): Promise<AppSettings> {
    const raw = await this.storage.get<AppSettings>(`${PREFIX}settings`);
    const parsed = AppSettingsSchema.safeParse(raw);
    return parsed.success ? parsed.data : AppSettingsSchema.parse({});
  }

  public async saveSettings(settings: AppSettings): Promise<AppSettings> {
    const validated = AppSettingsSchema.parse(settings);
    await this.storage.set(`${PREFIX}settings`, validated);
    return validated;
  }

  public async saveCapabilities(statuses: CapabilityStatus[]): Promise<void> {
    await this.storage.set(`${PREFIX}capabilities`, statuses);
  }

  public async getCapabilities(): Promise<CapabilityStatus[]> {
    return (await this.storage.get<CapabilityStatus[]>(`${PREFIX}capabilities`)) ?? [];
  }

  public async findScenarioByAnchor(anchorKeyOrId: string): Promise<Scenario | undefined> {
    const needle = anchorKeyOrId.trim().toLowerCase();
    if (!needle) return undefined;
    const scenarios = await this.listScenarios();
    return scenarios.find((s) => {
      if (s.id.toLowerCase() === needle || s.title.toLowerCase().includes(needle)) return true;
      if (s.anchors.jiraVersionId?.toLowerCase() === needle) return true;
      if (s.anchors.epicKeys.some((k) => k.toLowerCase() === needle)) return true;
      if (s.anchors.issueKeys.some((k) => k.toLowerCase() === needle)) return true;
      if (s.anchors.confluencePageIds.some((id) => id.toLowerCase() === needle)) return true;
      return false;
    });
  }

  public async purgeAllData(): Promise<{ deletedKeys: number }> {
    const deletedKeys = await this.deletePrefix(PREFIX);
    return { deletedKeys };
  }
}
