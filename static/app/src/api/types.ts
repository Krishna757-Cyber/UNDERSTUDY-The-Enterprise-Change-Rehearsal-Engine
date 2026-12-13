export type VerdictOverall = 'GO' | 'REVIEW' | 'HOLD' | 'INSUFFICIENT_EVIDENCE';
export type AxisState = 'PASS' | 'REVIEW' | 'HOLD' | 'NOT_ASSESSED';
export type QualityTier = 'Cinematic' | 'Balanced' | 'Performance' | 'Static';
export type CapabilityState = 'LIVE' | 'FALLBACK' | 'UNAVAILABLE';

export interface CapabilityStatus {
  capability: string;
  state: CapabilityState;
  probedAt: string;
  detail: string;
}

export interface SourceRef {
  type: string;
  id: string;
  url: string;
  title: string;
  version: string;
  updatedAt: string;
  excerptHash: string;
  retrievedVia: 'TWG' | 'REST' | 'APP';
  spaceKey?: string;
  projectKey?: string;
  excerpt?: string;
}

export interface Audience {
  id: string;
  kind: 'SUPPORT' | 'SALES_OPS' | 'ONCALL' | 'LEADERSHIP' | 'STAND_IN' | 'CUSTOM';
  label: string;
  scope: {
    confluenceSpaceKeys: string[];
    jiraProjectKeys: string[];
    jsmProjectKeys: string[];
  };
}

export interface Scenario {
  id: string;
  kind: 'RELEASE' | 'DECISION_CHANGE' | 'TRANSITION' | 'PROPOSED_CHANGE';
  title: string;
  description?: string;
  anchors: {
    jiraVersionId?: string;
    jiraProjectKey?: string;
    confluenceSpaceKey?: string;
    epicKeys: string[];
    issueKeys: string[];
    confluencePageIds: string[];
    subjectAccountId?: string;
  };
  targetDate?: string;
  audiences: Audience[];
  requiredAxes: Array<'truth' | 'reach' | 'continuity'>;
  gatePolicyId?: string;
  escalationCommentsEnabled: boolean;
  createdBy: string;
  createdAt: string;
  status: 'ACTIVE' | 'ARCHIVED';
}

export interface Claim {
  id: string;
  scenarioId: string;
  text: string;
  criticality: 'CRITICAL' | 'IMPORTANT' | 'ROUTINE';
  source: SourceRef & { capturedRevision: string };
  ownerAccountId: string;
  rules: Array<{ id: string; type: string; [k: string]: unknown }>;
  status: 'HOLDS' | 'AT_RISK' | 'BROKEN' | 'UNVERIFIED';
  lastCheckedAt: string;
  lastDetail?: string;
}

export interface DriftEvent {
  id: string;
  scenarioId: string;
  claimId: string;
  ruleId: string;
  classification:
    'NO_CHANGE' | 'POTENTIAL_DRIFT' | 'CONFIRMED_INVALIDATION' | 'INSUFFICIENT_EVIDENCE';
  whatChanged: string;
  source: SourceRef;
  time: string;
  whyItMatters: string;
  confidence: string;
  limits: string;
  evidence: string[];
  nextStep: string;
  fingerprint: string;
}

export interface RehearsalTest {
  id: string;
  scenarioId: string;
  audienceId: string;
  task: string;
  requiredFacts: Array<{ id: string; label: string }>;
  criticality: 'CRITICAL' | 'IMPORTANT' | 'ROUTINE';
  origin: string;
  claimId?: string;
  singlePointItemId?: string;
  editable: boolean;
}

export interface FactFinding {
  factId: string;
  factLabel: string;
  status: 'SUPPORTED' | 'MISSING' | 'CONFLICTED';
  verifiedQuotes: Array<{
    sourceId: string;
    quote: string;
    startOffset: number;
    endOffset: number;
  }>;
  note?: string;
}

export interface RehearsalRun {
  id: string;
  scenarioId: string;
  testId: string;
  audienceId: string;
  startedAt: string;
  finishedAt: string;
  actingAccountId: string;
  retrieved: SourceRef[];
  modelMetadata: {
    provider: string;
    model: string;
    promptVersion: string;
    ruleVersion: string;
    inputTokens: number;
    outputTokens: number;
  };
  factFindings: FactFinding[];
  outcome: 'PASS' | 'FAIL_MISSING' | 'FAIL_CONFLICT' | 'INSUFFICIENT' | 'ERROR';
  missingContext: Array<{
    id: string;
    factId: string;
    description: string;
    suggestedArtifact: string;
    placementHint: string;
  }>;
  cacheHit: boolean;
  costUnits: number;
  summary?: string;
}

export interface RepairProposal {
  id: string;
  scenarioId: string;
  runIds: string[];
  type: string;
  title: string;
  draftMarkdown: string;
  target: { kind: string; location: string; title?: string };
  provenanceRefs: SourceRef[];
  status: 'PROPOSED' | 'APPROVED' | 'REJECTED' | 'APPLIED' | 'FAILED';
  approvedBy?: string;
  rejectedReason?: string;
  appliedRef?: SourceRef;
  fingerprint: string;
  createdAt: string;
  updatedAt: string;
  canApprove?: boolean;
}

export interface FootprintItem {
  id: string;
  scenarioId: string;
  subjectAccountId: string;
  source: SourceRef;
  role: string;
  coverage: 'COVERED' | 'PARTIAL' | 'SINGLE_POINT';
  coverageReason: string;
  criticality: 'CRITICAL' | 'IMPORTANT' | 'ROUTINE';
  hasHandoverCard: boolean;
}

export interface ContinuityConsent {
  scenarioId: string;
  subjectAccountId: string;
  requestedBy?: string;
  requestedAt?: string;
  optedIn: boolean;
  optedInAt?: string;
  scopeSummary: string;
}

export interface OwnerAnswer {
  id: string;
  footprintItemId: string;
  question: string;
  whatIOwn: string;
  howToDoIt: string;
  whoToAsk: string;
  knownTraps: string;
  whereThingsLive: string;
  recordedAt: string;
}

export interface VerdictReason {
  code: string;
  message: string;
  refs: SourceRef[];
  entityIds: string[];
}

export interface AxisVerdict {
  state: AxisState;
  reasons: VerdictReason[];
  summaryCount: string;
}

export interface Verdict {
  scenarioId: string;
  computedAt: string;
  ruleVersion: string;
  inputsHash: string;
  axes: { truth: AxisVerdict; reach: AxisVerdict; continuity: AxisVerdict };
  overall: VerdictOverall;
  plainLabel: string;
  hypothetical: boolean;
  counts: {
    claimsHolding: number;
    claimsTotal: number;
    criticalRehearsalsPassed: number;
    criticalRehearsalsTotal: number;
    singlePointsCovered: number;
    singlePointsTotal: number;
  };
  formulaNote: string;
}

export interface ConsequenceItem {
  id: string;
  blockerKind: 'CLAIM' | 'TEST' | 'APPROVAL' | 'SINGLE_POINT';
  summary: string;
  audiences: string[];
  missingFacts: string[];
  linkedRefs: SourceRef[];
  owners: string[];
  evidenceRefs: SourceRef[];
}

export interface PathToGoStep {
  id: string;
  blockerId: string;
  action: string;
  owner: string;
  dependsOn: string[];
  requiresHuman: boolean;
  wouldResolve: string[];
}

export interface Waiver {
  id: string;
  scenarioId: string;
  waivedStates: VerdictOverall[];
  reason: string;
  approverAccountId: string;
  approverDisplayName?: string;
  createdAt: string;
  expiresAt: string;
  status: 'ACTIVE' | 'EXPIRED' | 'REVOKED';
  auditRef: string;
}

export interface GatePolicy {
  id: string;
  scenarioId?: string;
  blockOn: VerdictOverall[];
  maxAgeHours: number;
  approvalWindowDays: number;
  failMode: 'FAIL_OPEN' | 'FAIL_CLOSED';
  approverAccountIds: string[];
  notes: string;
}

export interface GateDecision {
  id: string;
  at: string;
  scenarioId?: string;
  issueKey: string;
  transitionId: string;
  outcome: 'ALLOWED' | 'BLOCKED' | 'WAIVED' | 'NO_SCENARIO' | 'FAIL_OPEN';
  verdictRef?: string;
  reasonCode: string;
  latencyMs: number;
}

export interface ReadinessReport {
  id: string;
  scenarioId: string;
  generatedAt: string;
  verdictRef: string;
  overall: VerdictOverall;
  plainLabel: string;
  markdown: string;
  notAssessedItems: string[];
  fingerprint: string;
  appliedRefs: SourceRef[];
}

export interface RunwayCheckpoint {
  id: string;
  scenarioId: string;
  tMinusDays: number;
  scheduledFor: string;
  ranAt?: string;
  verdictSnapshot?: Verdict;
  runIds: string[];
  escalationFingerprint?: string;
  changedSinceLast: string[];
}

export interface BenchmarkRun {
  id: string;
  mode: 'LIVE_LLM' | 'OFFLINE_DETERMINISTIC';
  startedAt: string;
  finishedAt: string;
  startedBy: string;
  model: string;
  promptVersion: string;
  ruleVersion: string;
  repeats: number;
  metrics: {
    detectionRate: number;
    falsePassRate: number;
    criticalFalsePassRate: number;
    falseFailRate: number;
    injectionFlipRate: number;
    stability: number;
    latencyP50Ms: number;
    latencyP95Ms: number;
    costUnits: number;
  };
  perCase: Array<{
    caseId: string;
    mutationType: string;
    passedGroundTruth: boolean;
    flipsAcrossRepeats: number;
    observedOutcome: string;
    detail: string;
  }>;
}

export interface AuditEvent {
  id: string;
  at: string;
  actor: string;
  action: string;
  scenarioId?: string;
  refs: string[];
  beforeHash: string;
  afterHash: string;
  detail?: string;
}

export interface SeedManifest {
  scenarioId: string;
  projectKey: string;
  spaceKey: string;
  versionId: string;
  changeRequestIssueKey: string;
  releaseApprovalIssueKey: string;
  decisionPageId: string;
  supportFaqPageId: string;
  runbookPageId: string;
  leadNotesPageId: string;
  adversarialPageId?: string;
  driftApplied: boolean;
  objects: Array<{ type: string; id: string; key?: string; url: string; title: string }>;
}

export interface AppSettings {
  qualityTier: QualityTier;
  retentionDays: number;
  storyModeCompleted: boolean;
  budget: {
    maxTestsPerRun: number;
    maxLlmCallsPerScenarioPerHour: number;
    requireConfirmationAboveUnits: number;
    topKSources: number;
    maxCharsPerSource: number;
  };
  runwayCheckpointsDays: number[];
  includeAdversarialFixture: boolean;
}

export interface ScenarioWorkspace {
  scenario: Scenario;
  claims: Claim[];
  driftEvents: DriftEvent[];
  tests: RehearsalTest[];
  runs: RehearsalRun[];
  repairs: RepairProposal[];
  footprintItems: FootprintItem[];
  consent?: ContinuityConsent;
  ownerAnswers: OwnerAnswer[];
  verdict: Verdict;
  explainTree: {
    overall: VerdictOverall;
    plainLabel: string;
    hypothetical: boolean;
    axes: Array<{
      axis: 'truth' | 'reach' | 'continuity';
      required: boolean;
      state: AxisState;
      summaryCount: string;
      reasons: VerdictReason[];
    }>;
    formulaNote: string;
  };
  consequences: ConsequenceItem[];
  pathToGo: PathToGoStep[];
  policy?: GatePolicy;
  waivers: Waiver[];
  reports: ReadinessReport[];
  runwaySchedule: Array<{ tMinusDays: number; scheduledFor: string }>;
  runwayCheckpoints: RunwayCheckpoint[];
  impactMap: {
    nodes: SourceRef[];
    edges: Array<{
      fromId: string;
      toId: string;
      label: string;
      provenance: 'TWG' | 'REST' | 'APP';
    }>;
    affectedAudienceIds: string[];
  };
  reachMatrix: Array<{
    audienceId: string;
    audienceLabel: string;
    testId: string;
    task: string;
    criticality: 'CRITICAL' | 'IMPORTANT' | 'ROUTINE';
    outcome: string;
    runId?: string;
  }>;
  outcomeSummary: {
    sufficientHistory: boolean;
    minimumRequired: number;
    totalLinked: number;
    message: string;
    precededByHoldOrReview: number;
    links: Array<{ id: string; issueKey: string; kind: string; summary: string; linkedAt: string }>;
  };
  hourlyUsage: { calls: number; costUnits: number };
  budget: AppSettings['budget'];
}

export interface BootstrapPayload {
  actorAccountId: string;
  settings: AppSettings;
  capabilities: CapabilityStatus[];
  scenarios: Array<{ scenario: Scenario; verdict?: Verdict }>;
  seedManifest?: SeedManifest;
  notifications: Array<{ id: string; kind: string; message: string; createdAt: string }>;
}
