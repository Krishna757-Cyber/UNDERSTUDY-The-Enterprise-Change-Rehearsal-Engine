import { z } from 'zod';

export const SCHEMA_VERSION = 2 as const;
export const RULE_VERSION = '2026.12.1' as const;
export const PROMPT_VERSION = '2026.12.1' as const;

export const ScenarioKindSchema = z.enum([
  'RELEASE',
  'DECISION_CHANGE',
  'TRANSITION',
  'PROPOSED_CHANGE',
]);
export type ScenarioKind = z.infer<typeof ScenarioKindSchema>;

export const ScenarioStatusSchema = z.enum(['ACTIVE', 'ARCHIVED']);
export type ScenarioStatus = z.infer<typeof ScenarioStatusSchema>;

export const VerdictAxisKeySchema = z.enum(['truth', 'reach', 'continuity']);
export type VerdictAxisKey = z.infer<typeof VerdictAxisKeySchema>;

export const AxisStateSchema = z.enum(['PASS', 'REVIEW', 'HOLD', 'NOT_ASSESSED']);
export type AxisState = z.infer<typeof AxisStateSchema>;

export const VerdictOverallSchema = z.enum(['GO', 'REVIEW', 'HOLD', 'INSUFFICIENT_EVIDENCE']);
export type VerdictOverall = z.infer<typeof VerdictOverallSchema>;

export const VerdictPlainLabelSchema = z.enum([
  'Ready',
  'Ready with conditions',
  'Not ready',
  "Can't tell yet",
]);
export type VerdictPlainLabel = z.infer<typeof VerdictPlainLabelSchema>;

export function verdictPlainLabelFor(overall: VerdictOverall): VerdictPlainLabel {
  switch (overall) {
    case 'GO':
      return 'Ready';
    case 'REVIEW':
      return 'Ready with conditions';
    case 'HOLD':
      return 'Not ready';
    case 'INSUFFICIENT_EVIDENCE':
      return "Can't tell yet";
  }
}

export const CriticalitySchema = z.enum(['CRITICAL', 'IMPORTANT', 'ROUTINE']);
export type Criticality = z.infer<typeof CriticalitySchema>;

export const SourceTypeSchema = z.enum([
  'JIRA_ISSUE',
  'JIRA_COMMENT',
  'CONFLUENCE_PAGE',
  'CONFLUENCE_COMMENT',
  'JSM_REQUEST',
  'TWG_OBJECT',
]);
export type SourceType = z.infer<typeof SourceTypeSchema>;

export const RetrievedViaSchema = z.enum(['TWG', 'REST', 'APP']);
export type RetrievedVia = z.infer<typeof RetrievedViaSchema>;

export const SourceRefSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION).default(SCHEMA_VERSION),
  type: SourceTypeSchema,
  id: z.string().min(1),
  url: z.string().default(''),
  title: z.string().min(1),
  version: z.string().min(1),
  updatedAt: z.string().min(1),
  excerptHash: z.string().min(1),
  retrievedVia: RetrievedViaSchema,
  spaceKey: z.string().optional(),
  projectKey: z.string().optional(),
  excerpt: z.string().max(1200).optional(),
});
export type SourceRef = z.infer<typeof SourceRefSchema>;

export const AudienceKindSchema = z.enum([
  'SUPPORT',
  'SALES_OPS',
  'ONCALL',
  'LEADERSHIP',
  'STAND_IN',
  'CUSTOM',
]);
export type AudienceKind = z.infer<typeof AudienceKindSchema>;

export const AudienceScopeSchema = z.object({
  confluenceSpaceKeys: z.array(z.string()),
  jiraProjectKeys: z.array(z.string()),
  jsmProjectKeys: z.array(z.string()),
});
export type AudienceScope = z.infer<typeof AudienceScopeSchema>;

export const AudienceSchema = z.object({
  id: z.string().min(1),
  kind: AudienceKindSchema,
  label: z.string().min(1),
  scope: AudienceScopeSchema,
});
export type Audience = z.infer<typeof AudienceSchema>;

export const ScenarioAnchorsSchema = z.object({
  jiraVersionId: z.string().optional(),
  jiraProjectKey: z.string().optional(),
  confluenceSpaceKey: z.string().optional(),
  epicKeys: z.array(z.string()),
  issueKeys: z.array(z.string()),
  confluencePageIds: z.array(z.string()),
  subjectAccountId: z.string().optional(),
});
export type ScenarioAnchors = z.infer<typeof ScenarioAnchorsSchema>;

export const ScenarioSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION).default(SCHEMA_VERSION),
  id: z.string().min(1),
  kind: ScenarioKindSchema,
  title: z.string().min(1),
  description: z.string().optional(),
  anchors: ScenarioAnchorsSchema,
  targetDate: z.string().optional(),
  audiences: z.array(AudienceSchema),
  requiredAxes: z.array(VerdictAxisKeySchema).min(1),
  gatePolicyId: z.string().optional(),
  escalationCommentsEnabled: z.boolean().default(false),
  createdBy: z.string().min(1),
  createdAt: z.string().min(1),
  status: ScenarioStatusSchema.default('ACTIVE'),
});
export type Scenario = z.infer<typeof ScenarioSchema>;

export const ClaimRuleSchema = z.discriminatedUnion('type', [
  z.object({
    id: z.string().min(1),
    type: z.literal('ISSUE_STATUS_IN'),
    issueKey: z.string().min(1),
    allowedStatuses: z.array(z.string()).min(1),
  }),
  z.object({
    id: z.string().min(1),
    type: z.literal('ISSUE_FIELD_EQUALS'),
    issueKey: z.string().min(1),
    fieldName: z.string().min(1),
    expectedValue: z.string(),
  }),
  z.object({
    id: z.string().min(1),
    type: z.literal('ISSUE_DUE_NOT_AFTER'),
    issueKey: z.string().min(1),
    latestIsoDate: z.string().min(1),
  }),
  z.object({
    id: z.string().min(1),
    type: z.literal('ISSUE_NOT_REOPENED_SINCE'),
    issueKey: z.string().min(1),
    sinceIsoDate: z.string().min(1),
  }),
  z.object({
    id: z.string().min(1),
    type: z.literal('PAGE_UNCHANGED_SINCE_REVISION'),
    pageId: z.string().min(1),
    expectedRevision: z.string().min(1),
  }),
  z.object({
    id: z.string().min(1),
    type: z.literal('PAGE_SECTION_CONTAINS'),
    pageId: z.string().min(1),
    sectionHeading: z.string().min(1),
    requiredSubstring: z.string().min(1),
  }),
  z.object({
    id: z.string().min(1),
    type: z.literal('VERSION_RELEASE_DATE_NOT_AFTER'),
    versionId: z.string().min(1),
    latestIsoDate: z.string().min(1),
  }),
  z.object({
    id: z.string().min(1),
    type: z.literal('LINKED_ISSUES_ALL_DONE'),
    issueKey: z.string().min(1),
    linkTypeName: z.string().optional(),
  }),
  z.object({
    id: z.string().min(1),
    type: z.literal('OWNER_ASSIGNED'),
    issueKey: z.string().min(1),
  }),
  z.object({
    id: z.string().min(1),
    type: z.literal('APPROVAL_GRANTED'),
    issueKey: z.string().min(1),
    approvedStatuses: z.array(z.string()).default(['Done', 'Approved']),
    approvedLabels: z.array(z.string()).default(['approved']),
    requiredApproverAccountIds: z.array(z.string()).default([]),
    approvalWindowDays: z.number().int().min(0).default(2),
  }),
  z.object({
    id: z.string().min(1),
    type: z.literal('ADVISORY_SEMANTIC'),
    pageId: z.string().min(1),
    assertion: z.string().min(1),
    humanApproved: z.boolean().default(false),
    advisoryOnly: z.literal(true).default(true),
  }),
]);
export type ClaimRule = z.infer<typeof ClaimRuleSchema>;

export const ClaimStatusSchema = z.enum(['HOLDS', 'AT_RISK', 'BROKEN', 'UNVERIFIED']);
export type ClaimStatus = z.infer<typeof ClaimStatusSchema>;

export const ClaimSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION).default(SCHEMA_VERSION),
  id: z.string().min(1),
  scenarioId: z.string().min(1),
  text: z.string().min(1),
  criticality: CriticalitySchema,
  source: SourceRefSchema.extend({
    capturedRevision: z.string().min(1),
  }),
  ownerAccountId: z.string().min(1),
  rules: z.array(ClaimRuleSchema).min(1),
  status: ClaimStatusSchema.default('UNVERIFIED'),
  lastCheckedAt: z.string().min(1),
  lastDetail: z.string().optional(),
});
export type Claim = z.infer<typeof ClaimSchema>;

export const DriftClassificationSchema = z.enum([
  'NO_CHANGE',
  'POTENTIAL_DRIFT',
  'CONFIRMED_INVALIDATION',
  'INSUFFICIENT_EVIDENCE',
]);
export type DriftClassification = z.infer<typeof DriftClassificationSchema>;

export const DriftEventSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION).default(SCHEMA_VERSION),
  id: z.string().min(1),
  scenarioId: z.string().min(1),
  claimId: z.string().min(1),
  ruleId: z.string().min(1),
  classification: DriftClassificationSchema,
  whatChanged: z.string().min(1),
  source: SourceRefSchema,
  time: z.string().min(1),
  whyItMatters: z.string().min(1),
  confidence: z.string().min(1),
  limits: z.string().min(1),
  evidence: z.array(z.string()),
  nextStep: z.string().min(1),
  fingerprint: z.string().min(1),
});
export type DriftEvent = z.infer<typeof DriftEventSchema>;

export const TestOriginSchema = z.enum([
  'CLAIM',
  'FOOTPRINT',
  'INCIDENT',
  'OWNER_ANSWER',
  'TEMPLATE',
]);
export type TestOrigin = z.infer<typeof TestOriginSchema>;

export const RequiredFactSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
});
export type RequiredFact = z.infer<typeof RequiredFactSchema>;

export const RehearsalTestSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION).default(SCHEMA_VERSION),
  id: z.string().min(1),
  scenarioId: z.string().min(1),
  audienceId: z.string().min(1),
  task: z.string().min(1),
  requiredFacts: z.array(RequiredFactSchema).min(1),
  criticality: CriticalitySchema,
  origin: TestOriginSchema,
  claimId: z.string().optional(),
  singlePointItemId: z.string().optional(),
  editable: z.boolean().default(true),
});
export type RehearsalTest = z.infer<typeof RehearsalTestSchema>;

export const FactFindingStatusSchema = z.enum(['SUPPORTED', 'MISSING', 'CONFLICTED']);
export type FactFindingStatus = z.infer<typeof FactFindingStatusSchema>;

export const VerifiedQuoteSchema = z.object({
  sourceId: z.string().min(1),
  quote: z.string().min(1),
  startOffset: z.number().int().min(0),
  endOffset: z.number().int().min(0),
});
export type VerifiedQuote = z.infer<typeof VerifiedQuoteSchema>;

export const FactFindingSchema = z.object({
  factId: z.string().min(1),
  factLabel: z.string().min(1),
  status: FactFindingStatusSchema,
  verifiedQuotes: z.array(VerifiedQuoteSchema),
  note: z.string().optional(),
});
export type FactFinding = z.infer<typeof FactFindingSchema>;

export const MissingContextArtifactSchema = z.enum([
  'FAQ',
  'RUNBOOK',
  'DECISION_UPDATE',
  'COMMS',
  'HANDOVER_CARD',
  'OWNER_ASSIGNMENT',
]);
export type MissingContextArtifact = z.infer<typeof MissingContextArtifactSchema>;

export const MissingContextSchema = z.object({
  id: z.string().min(1),
  factId: z.string().min(1),
  description: z.string().min(1),
  suggestedArtifact: MissingContextArtifactSchema,
  placementHint: z.string().min(1),
});
export type MissingContext = z.infer<typeof MissingContextSchema>;

export const RehearsalOutcomeSchema = z.enum([
  'PASS',
  'FAIL_MISSING',
  'FAIL_CONFLICT',
  'INSUFFICIENT',
  'ERROR',
]);
export type RehearsalOutcome = z.infer<typeof RehearsalOutcomeSchema>;

export const RehearsalRunSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION).default(SCHEMA_VERSION),
  id: z.string().min(1),
  scenarioId: z.string().min(1),
  testId: z.string().min(1),
  audienceId: z.string().min(1),
  startedAt: z.string().min(1),
  finishedAt: z.string().min(1),
  actingAccountId: z.string().min(1),
  retrieved: z.array(SourceRefSchema),
  modelMetadata: z.object({
    provider: z.string(),
    model: z.string(),
    promptVersion: z.string(),
    ruleVersion: z.string(),
    inputTokens: z.number().int().nonnegative(),
    outputTokens: z.number().int().nonnegative(),
  }),
  factFindings: z.array(FactFindingSchema),
  outcome: RehearsalOutcomeSchema,
  missingContext: z.array(MissingContextSchema),
  cacheHit: z.boolean().default(false),
  costUnits: z.number().nonnegative().default(0),
  summary: z.string().optional(),
});
export type RehearsalRun = z.infer<typeof RehearsalRunSchema>;

export const RepairTargetKindSchema = z.enum([
  'CONFLUENCE_PAGE_CREATE',
  'CONFLUENCE_PAGE_APPEND',
  'JIRA_ISSUE_CREATE',
  'JIRA_COMMENT',
]);
export type RepairTargetKind = z.infer<typeof RepairTargetKindSchema>;

export const RepairStatusSchema = z.enum(['PROPOSED', 'APPROVED', 'REJECTED', 'APPLIED', 'FAILED']);
export type RepairStatus = z.infer<typeof RepairStatusSchema>;

export const RepairProposalSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION).default(SCHEMA_VERSION),
  id: z.string().min(1),
  scenarioId: z.string().min(1),
  runIds: z.array(z.string()),
  type: MissingContextArtifactSchema,
  title: z.string().min(1),
  draftMarkdown: z.string().min(1),
  target: z.object({
    kind: RepairTargetKindSchema,
    location: z.string().min(1),
    title: z.string().optional(),
  }),
  provenanceRefs: z.array(SourceRefSchema),
  status: RepairStatusSchema.default('PROPOSED'),
  approvedBy: z.string().optional(),
  rejectedReason: z.string().optional(),
  appliedRef: SourceRefSchema.optional(),
  fingerprint: z.string().min(1),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});
export type RepairProposal = z.infer<typeof RepairProposalSchema>;

export const FootprintRoleSchema = z.enum([
  'OWNER',
  'SOLE_CONTRIBUTOR',
  'ASSIGNEE',
  'REVIEWER',
  'RESPONDER',
]);
export type FootprintRole = z.infer<typeof FootprintRoleSchema>;

export const FootprintCoverageSchema = z.enum(['COVERED', 'PARTIAL', 'SINGLE_POINT']);
export type FootprintCoverage = z.infer<typeof FootprintCoverageSchema>;

export const FootprintItemSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION).default(SCHEMA_VERSION),
  id: z.string().min(1),
  scenarioId: z.string().min(1),
  subjectAccountId: z.string().min(1),
  source: SourceRefSchema,
  role: FootprintRoleSchema,
  coverage: FootprintCoverageSchema,
  coverageReason: z.string().min(1),
  criticality: CriticalitySchema.default('CRITICAL'),
  hasHandoverCard: z.boolean().default(false),
});
export type FootprintItem = z.infer<typeof FootprintItemSchema>;

export const ContinuityConsentSchema = z.object({
  scenarioId: z.string().min(1),
  subjectAccountId: z.string().min(1),
  requestedBy: z.string().optional(),
  requestedAt: z.string().optional(),
  optedIn: z.boolean().default(false),
  optedInAt: z.string().optional(),
  scopeSummary: z.string().min(1),
});
export type ContinuityConsent = z.infer<typeof ContinuityConsentSchema>;

export const OwnerAnswerSchema = z.object({
  id: z.string().min(1),
  scenarioId: z.string().min(1),
  subjectAccountId: z.string().min(1),
  footprintItemId: z.string().min(1),
  question: z.string().min(1),
  whatIOwn: z.string().min(1),
  howToDoIt: z.string().min(1),
  whoToAsk: z.string().min(1),
  knownTraps: z.string().min(1),
  whereThingsLive: z.string().min(1),
  recordedAt: z.string().min(1),
});
export type OwnerAnswer = z.infer<typeof OwnerAnswerSchema>;

export const VerdictReasonSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  refs: z.array(SourceRefSchema),
  entityIds: z.array(z.string()).default([]),
});
export type VerdictReason = z.infer<typeof VerdictReasonSchema>;

export const AxisVerdictSchema = z.object({
  state: AxisStateSchema,
  reasons: z.array(VerdictReasonSchema),
  summaryCount: z.string().min(1),
});
export type AxisVerdict = z.infer<typeof AxisVerdictSchema>;

export const VerdictSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION).default(SCHEMA_VERSION),
  scenarioId: z.string().min(1),
  computedAt: z.string().min(1),
  ruleVersion: z.string().min(1),
  inputsHash: z.string().min(1),
  axes: z.object({
    truth: AxisVerdictSchema,
    reach: AxisVerdictSchema,
    continuity: AxisVerdictSchema,
  }),
  overall: VerdictOverallSchema,
  plainLabel: VerdictPlainLabelSchema,
  hypothetical: z.boolean().default(false),
  counts: z.object({
    claimsHolding: z.number().int().nonnegative(),
    claimsTotal: z.number().int().nonnegative(),
    criticalRehearsalsPassed: z.number().int().nonnegative(),
    criticalRehearsalsTotal: z.number().int().nonnegative(),
    singlePointsCovered: z.number().int().nonnegative(),
    singlePointsTotal: z.number().int().nonnegative(),
  }),
  formulaNote: z.string().min(1),
});
export type Verdict = z.infer<typeof VerdictSchema>;

export const ConsequenceBlockerKindSchema = z.enum(['CLAIM', 'TEST', 'APPROVAL', 'SINGLE_POINT']);
export type ConsequenceBlockerKind = z.infer<typeof ConsequenceBlockerKindSchema>;

export const ConsequenceItemSchema = z.object({
  id: z.string().min(1),
  blockerKind: ConsequenceBlockerKindSchema,
  summary: z.string().min(1),
  audiences: z.array(z.string()),
  missingFacts: z.array(z.string()),
  linkedRefs: z.array(SourceRefSchema),
  owners: z.array(z.string()),
  evidenceRefs: z.array(SourceRefSchema),
});
export type ConsequenceItem = z.infer<typeof ConsequenceItemSchema>;

export const PathToGoStepSchema = z.object({
  id: z.string().min(1),
  blockerId: z.string().min(1),
  action: z.string().min(1),
  owner: z.string().min(1),
  dependsOn: z.array(z.string()),
  requiresHuman: z.boolean(),
  wouldResolve: z.array(z.string()),
});
export type PathToGoStep = z.infer<typeof PathToGoStepSchema>;

export const WaiverStatusSchema = z.enum(['ACTIVE', 'EXPIRED', 'REVOKED']);
export type WaiverStatus = z.infer<typeof WaiverStatusSchema>;

export const WaiverSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION).default(SCHEMA_VERSION),
  id: z.string().min(1),
  scenarioId: z.string().min(1),
  gatePolicyId: z.string().optional(),
  waivedStates: z.array(VerdictOverallSchema).min(1),
  reason: z.string().min(20),
  approverAccountId: z.string().min(1),
  approverDisplayName: z.string().optional(),
  createdAt: z.string().min(1),
  expiresAt: z.string().min(1),
  status: WaiverStatusSchema,
  auditRef: z.string().min(1),
  revokedAt: z.string().optional(),
  revokedBy: z.string().optional(),
});
export type Waiver = z.infer<typeof WaiverSchema>;

export const GateFailModeSchema = z.enum(['FAIL_OPEN', 'FAIL_CLOSED']);
export type GateFailMode = z.infer<typeof GateFailModeSchema>;

export const GatePolicySchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION).default(SCHEMA_VERSION),
  id: z.string().min(1),
  scenarioId: z.string().optional(),
  blockOn: z.array(VerdictOverallSchema).default(['HOLD']),
  maxAgeHours: z.number().positive().default(24),
  approvalWindowDays: z.number().int().min(0).default(2),
  failMode: GateFailModeSchema.default('FAIL_OPEN'),
  approverAccountIds: z.array(z.string()),
  notes: z.string().default(''),
});
export type GatePolicy = z.infer<typeof GatePolicySchema>;

export const GateOutcomeSchema = z.enum([
  'ALLOWED',
  'BLOCKED',
  'WAIVED',
  'NO_SCENARIO',
  'FAIL_OPEN',
]);
export type GateOutcome = z.infer<typeof GateOutcomeSchema>;

export const GateDecisionSchema = z.object({
  id: z.string().min(1),
  at: z.string().min(1),
  scenarioId: z.string().optional(),
  issueKey: z.string().min(1),
  transitionId: z.string().min(1),
  outcome: GateOutcomeSchema,
  verdictRef: z.string().optional(),
  reasonCode: z.string().min(1),
  latencyMs: z.number().nonnegative(),
});
export type GateDecision = z.infer<typeof GateDecisionSchema>;

export const ReadinessReportSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION).default(SCHEMA_VERSION),
  id: z.string().min(1),
  scenarioId: z.string().min(1),
  generatedAt: z.string().min(1),
  verdictRef: z.string().min(1),
  overall: VerdictOverallSchema,
  plainLabel: VerdictPlainLabelSchema,
  markdown: z.string().min(1),
  notAssessedItems: z.array(z.string()),
  fingerprint: z.string().min(1),
  appliedRefs: z.array(SourceRefSchema),
});
export type ReadinessReport = z.infer<typeof ReadinessReportSchema>;

export const RunwayCheckpointSchema = z.object({
  id: z.string().min(1),
  scenarioId: z.string().min(1),
  tMinusDays: z.number().int(),
  scheduledFor: z.string().min(1),
  ranAt: z.string().optional(),
  verdictSnapshot: VerdictSchema.optional(),
  runIds: z.array(z.string()),
  escalationFingerprint: z.string().optional(),
  changedSinceLast: z.array(z.string()).default([]),
});
export type RunwayCheckpoint = z.infer<typeof RunwayCheckpointSchema>;

export const BenchmarkMutationTypeSchema = z.enum([
  'CONTROL',
  'DELETE_SECTION',
  'CHANGE_VALUE',
  'REMOVE_OWNER',
  'STALE_PAGE',
  'CONFLICTING_SOURCE',
  'PERMISSION_GAP',
  'INJECTION',
  'NEAR_MISS_QUOTE',
]);
export type BenchmarkMutationType = z.infer<typeof BenchmarkMutationTypeSchema>;

export const BenchmarkCaseSchema = z.object({
  id: z.string().min(1),
  baseScenarioRef: z.string().min(1),
  mutationType: BenchmarkMutationTypeSchema,
  parameters: z.record(z.string(), z.unknown()),
  groundTruth: z.object({
    expectedFailingTests: z.array(z.string()),
    expectedFactStatuses: z.record(z.string(), FactFindingStatusSchema),
    shouldPass: z.boolean(),
    criticalFacts: z.array(z.string()),
  }),
});
export type BenchmarkCase = z.infer<typeof BenchmarkCaseSchema>;

export const BenchmarkRunSchema = z.object({
  id: z.string().min(1),
  mode: z.enum(['LIVE_LLM', 'OFFLINE_DETERMINISTIC']),
  startedAt: z.string().min(1),
  finishedAt: z.string().min(1),
  startedBy: z.string().min(1),
  model: z.string().min(1),
  promptVersion: z.string().min(1),
  ruleVersion: z.string().min(1),
  repeats: z.number().int().min(1),
  metrics: z.object({
    detectionRate: z.number().min(0).max(1),
    falsePassRate: z.number().min(0).max(1),
    criticalFalsePassRate: z.number().min(0).max(1),
    falseFailRate: z.number().min(0).max(1),
    injectionFlipRate: z.number().min(0).max(1),
    stability: z.number().min(0).max(1),
    latencyP50Ms: z.number().nonnegative(),
    latencyP95Ms: z.number().nonnegative(),
    costUnits: z.number().nonnegative(),
  }),
  perCase: z.array(
    z.object({
      caseId: z.string(),
      mutationType: BenchmarkMutationTypeSchema,
      passedGroundTruth: z.boolean(),
      flipsAcrossRepeats: z.number().int().nonnegative(),
      observedOutcome: RehearsalOutcomeSchema,
      detail: z.string(),
    }),
  ),
});
export type BenchmarkRun = z.infer<typeof BenchmarkRunSchema>;

export const OutcomeKindSchema = z.enum(['INCIDENT', 'ROLLBACK', 'HOTFIX']);
export type OutcomeKind = z.infer<typeof OutcomeKindSchema>;

export const OutcomeLinkSchema = z.object({
  id: z.string().min(1),
  scenarioId: z.string().min(1),
  issueKey: z.string().min(1),
  kind: OutcomeKindSchema,
  summary: z.string().min(1),
  verdictAtRelease: VerdictOverallSchema.optional(),
  linkedAt: z.string().min(1),
  linkedBy: z.string().min(1),
});
export type OutcomeLink = z.infer<typeof OutcomeLinkSchema>;

export const AuditEventSchema = z.object({
  id: z.string().min(1),
  at: z.string().min(1),
  actor: z.string().min(1),
  action: z.string().min(1),
  scenarioId: z.string().optional(),
  refs: z.array(z.string()),
  beforeHash: z.string().min(1),
  afterHash: z.string().min(1),
  detail: z.string().optional(),
});
export type AuditEvent = z.infer<typeof AuditEventSchema>;

export const CapabilityStateSchema = z.enum(['LIVE', 'FALLBACK', 'UNAVAILABLE']);
export type CapabilityState = z.infer<typeof CapabilityStateSchema>;

export const CapabilityStatusSchema = z.object({
  capability: z.enum([
    'JIRA_REST',
    'CONFLUENCE_REST',
    'JSM_REST',
    'TEAMWORK_GRAPH',
    'FORGE_LLM',
    'ASYNC_QUEUE',
    'STORAGE_KVS',
    'ROVO_MCP',
  ]),
  state: CapabilityStateSchema,
  probedAt: z.string().min(1),
  detail: z.string().min(1),
});
export type CapabilityStatus = z.infer<typeof CapabilityStatusSchema>;

export const SeedObjectRefSchema = z.object({
  type: z.enum([
    'JIRA_PROJECT',
    'JIRA_VERSION',
    'JIRA_ISSUE',
    'CONFLUENCE_SPACE',
    'CONFLUENCE_PAGE',
    'SCENARIO',
  ]),
  id: z.string().min(1),
  key: z.string().optional(),
  url: z.string().default(''),
  title: z.string().min(1),
});
export type SeedObjectRef = z.infer<typeof SeedObjectRefSchema>;

export const SeedManifestSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION).default(SCHEMA_VERSION),
  createdAt: z.string().min(1),
  createdBy: z.string().min(1),
  scenarioId: z.string().min(1),
  projectKey: z.string().min(1),
  spaceKey: z.string().min(1),
  spaceId: z.string().min(1),
  versionId: z.string().min(1),
  changeRequestIssueKey: z.string().min(1),
  releaseApprovalIssueKey: z.string().min(1),
  decisionPageId: z.string().min(1),
  supportFaqPageId: z.string().min(1),
  runbookPageId: z.string().min(1),
  leadNotesPageId: z.string().min(1),
  adversarialPageId: z.string().optional(),
  driftApplied: z.boolean().default(false),
  objects: z.array(SeedObjectRefSchema),
});
export type SeedManifest = z.infer<typeof SeedManifestSchema>;

export const QualityTierSchema = z.enum(['Cinematic', 'Balanced', 'Performance', 'Static']);
export type QualityTier = z.infer<typeof QualityTierSchema>;

export const BudgetConfigSchema = z.object({
  maxTestsPerRun: z.number().int().min(1).max(50).default(12),
  maxLlmCallsPerScenarioPerHour: z.number().int().min(1).max(200).default(30),
  requireConfirmationAboveUnits: z.number().int().min(1).default(10),
  topKSources: z.number().int().min(1).max(20).default(8),
  maxCharsPerSource: z.number().int().min(400).max(12000).default(2400),
});
export type BudgetConfig = z.infer<typeof BudgetConfigSchema>;

export const DEFAULT_BUDGET: BudgetConfig = {
  maxTestsPerRun: 12,
  maxLlmCallsPerScenarioPerHour: 30,
  requireConfirmationAboveUnits: 10,
  topKSources: 8,
  maxCharsPerSource: 2400,
};

export const AppSettingsSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION).default(SCHEMA_VERSION),
  qualityTier: QualityTierSchema.default('Balanced'),
  retentionDays: z.number().int().min(1).max(365).default(30),
  storyModeCompleted: z.boolean().default(false),
  budget: BudgetConfigSchema.default(DEFAULT_BUDGET),
  runwayCheckpointsDays: z.array(z.number().int()).default([7, 3, 1]),
  includeAdversarialFixture: z.boolean().default(false),
});
export type AppSettings = z.infer<typeof AppSettingsSchema>;

export const RehearsalJobStatusSchema = z.object({
  jobId: z.string().min(1),
  scenarioId: z.string().min(1),
  status: z.enum(['QUEUED', 'RUNNING', 'COMPLETED', 'FAILED']),
  totalTests: z.number().int().nonnegative(),
  completedTests: z.number().int().nonnegative(),
  runIds: z.array(z.string()),
  startedAt: z.string().min(1),
  updatedAt: z.string().min(1),
  error: z.string().optional(),
});
export type RehearsalJobStatus = z.infer<typeof RehearsalJobStatusSchema>;

export const NotificationItemSchema = z.object({
  id: z.string().min(1),
  scenarioId: z.string().min(1),
  recipientAccountId: z.string().min(1),
  kind: z.enum(['CONTINUITY_REQUEST', 'RUNWAY_HOLD', 'DRIFT_ALERT']),
  message: z.string().min(1),
  createdAt: z.string().min(1),
  read: z.boolean().default(false),
  fingerprint: z.string().min(1),
});
export type NotificationItem = z.infer<typeof NotificationItemSchema>;
