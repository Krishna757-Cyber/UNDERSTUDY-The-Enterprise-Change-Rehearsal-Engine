import { UnderstudyError } from '../domain/errors';
import { deterministicId, sha256Hex } from '../domain/hash';
import {
  SCHEMA_VERSION,
  type ContinuityConsent,
  type FootprintItem,
  type OwnerAnswer,
  type RehearsalTest,
  type RepairProposal,
  type Scenario,
} from '../domain/types';
import {
  mapConfluencePageToSourceRef,
  mapJiraIssueToSourceRef,
  type ConfluencePort,
  type JiraPort,
  type TwgPort,
} from '../adapters';
import type { UnderstudyRepository } from '../storage/repository';

export async function buildContinuityFootprint(input: {
  scenario: Scenario;
  subjectAccountId: string;
  viewerAccountId: string;
  repo: UnderstudyRepository;
  deps: { jira: JiraPort; confluence: ConfluencePort; twg: TwgPort };
}): Promise<FootprintItem[]> {
  await input.repo.clearFootprintItems(input.scenario.id);
  const items = new Map<string, FootprintItem>();
  const repairs = await input.repo.listRepairs(input.scenario.id);
  const hasAppliedHandover = (refId: string) =>
    repairs.some(
      (r) =>
        r.type === 'HANDOVER_CARD' &&
        r.status === 'APPLIED' &&
        (r.provenanceRefs.some((p) => p.id === refId) || r.draftMarkdown.includes(refId)),
    );

  // 1. Teamwork Graph curated queries when LIVE (strictly filtered as viewer)
  const twgWork = await input.deps.twg.getUserAssignedWork(input.subjectAccountId);
  for (const ref of twgWork) {
    const id = deterministicId('fp', { s: input.scenario.id, id: ref.id, role: 'ASSIGNEE' });
    items.set(ref.id, {
      schemaVersion: SCHEMA_VERSION,
      id,
      scenarioId: input.scenario.id,
      subjectAccountId: input.subjectAccountId,
      source: ref,
      role: 'ASSIGNEE',
      coverage: hasAppliedHandover(ref.id) ? 'COVERED' : 'PARTIAL',
      coverageReason: hasAppliedHandover(ref.id)
        ? 'Handover card applied'
        : 'Discovered via Teamwork Graph assigned work without explicit handover backup',
      criticality: 'IMPORTANT',
      hasHandoverCard: hasAppliedHandover(ref.id),
    });
  }

  // 2. Jira REST fallback / enrichment as viewer
  for (const key of input.scenario.anchors.issueKeys.slice(0, 25)) {
    try {
      const issue = await input.deps.jira.getIssue(key);
      const isSubjectAssignee = issue.assigneeAccountId === input.subjectAccountId;
      const isSubjectReporter = issue.reporterAccountId === input.subjectAccountId;
      const isUnassignedHandoff = !issue.assigneeAccountId && issue.labels.includes('handoff-task');
      if (!isSubjectAssignee && !isSubjectReporter && !isUnassignedHandoff) continue;

      const ref = mapJiraIssueToSourceRef(issue, 'REST');
      const handoverOk = hasAppliedHandover(issue.key);
      const isSinglePoint =
        isUnassignedHandoff || (isSubjectAssignee && issue.comments.length <= 1);
      const coverage = handoverOk ? 'COVERED' : isSinglePoint ? 'SINGLE_POINT' : 'PARTIAL';
      const coverageReason = handoverOk
        ? 'Handover card applied and verified'
        : isUnassignedHandoff
          ? 'Handoff task has no confirmed owner'
          : 'Subject is sole assignee with no secondary reviewer comments';

      items.set(issue.key, {
        schemaVersion: SCHEMA_VERSION,
        id: deterministicId('fp', { s: input.scenario.id, id: issue.key }),
        scenarioId: input.scenario.id,
        subjectAccountId: input.subjectAccountId,
        source: ref,
        role: isUnassignedHandoff ? 'OWNER' : isSubjectAssignee ? 'ASSIGNEE' : 'RESPONDER',
        coverage,
        coverageReason,
        criticality:
          issue.labels.includes('security') ||
          issue.labels.includes('handoff-task') ||
          issue.labels.includes('critical')
            ? 'CRITICAL'
            : 'IMPORTANT',
        hasHandoverCard: handoverOk,
      });
    } catch {
      // Viewer permissions govern visibility: skip unreadable items.
    }
  }

  // 3. Confluence pages authored/sole-contributed
  for (const pageId of input.scenario.anchors.confluencePageIds.slice(0, 15)) {
    try {
      const page = await input.deps.confluence.getPage(pageId);
      const contributors = page.contributorAccountIds;
      const isSoleContributor =
        contributors.length <= 1 &&
        (page.authorAccountId === input.subjectAccountId ||
          contributors[0] === input.subjectAccountId);
      if (!isSoleContributor && !contributors.includes(input.subjectAccountId)) continue;

      const ref = mapConfluencePageToSourceRef(page, 'REST');
      const handoverOk = hasAppliedHandover(page.id);
      const coverage = handoverOk ? 'COVERED' : isSoleContributor ? 'SINGLE_POINT' : 'PARTIAL';
      const coverageReason = handoverOk
        ? 'Handover card applied for page'
        : isSoleContributor
          ? 'Sole contributor on critical page with no co-editor'
          : 'Multiple contributors recorded';

      items.set(page.id, {
        schemaVersion: SCHEMA_VERSION,
        id: deterministicId('fp', { s: input.scenario.id, id: page.id }),
        scenarioId: input.scenario.id,
        subjectAccountId: input.subjectAccountId,
        source: ref,
        role: isSoleContributor ? 'SOLE_CONTRIBUTOR' : 'OWNER',
        coverage,
        coverageReason,
        criticality: 'CRITICAL',
        hasHandoverCard: handoverOk,
      });
    } catch {
      // Viewer permission check skips unreadable pages.
    }
  }

  const list = Array.from(items.values());
  for (const item of list) {
    await input.repo.saveFootprintItem(item);
  }
  await input.repo.appendAudit({
    actor: input.viewerAccountId,
    action: 'CONTINUITY_FOOTPRINT_MAPPED',
    scenarioId: input.scenario.id,
    refs: list.map((i) => i.source.id),
    before: null,
    after: {
      total: list.length,
      singlePoints: list.filter((i) => i.coverage === 'SINGLE_POINT').length,
    },
  });
  return list;
}

export async function requestContinuitySession(input: {
  scenarioId: string;
  subjectAccountId: string;
  requestedByAccountId: string;
  repo: UnderstudyRepository;
}): Promise<ContinuityConsent> {
  const now = new Date().toISOString();
  const existing = await input.repo.getConsent(input.scenarioId, input.subjectAccountId);
  const consent: ContinuityConsent = {
    scenarioId: input.scenarioId,
    subjectAccountId: input.subjectAccountId,
    requestedBy: input.requestedByAccountId,
    requestedAt: now,
    optedIn: existing?.optedIn ?? false,
    optedInAt: existing?.optedInAt,
    scopeSummary:
      'Analyses Jira assigned/reported issues and Confluence authored pages visible to the subject and viewer. No personal performance score is computed.',
  };
  await input.repo.saveConsent(consent);
  await input.repo.saveNotification({
    id: deterministicId('notif', { s: input.scenarioId, to: input.subjectAccountId, now }),
    scenarioId: input.scenarioId,
    recipientAccountId: input.subjectAccountId,
    kind: 'CONTINUITY_REQUEST',
    message: `Role continuity handover session requested for scenario ${input.scenarioId}.`,
    createdAt: now,
    read: false,
    fingerprint: sha256Hex({
      kind: 'CONTINUITY_REQUEST',
      s: input.scenarioId,
      to: input.subjectAccountId,
    }),
  });
  return consent;
}

export async function optInContinuityConsent(input: {
  scenarioId: string;
  actingAccountId: string;
  subjectAccountId: string;
  repo: UnderstudyRepository;
}): Promise<ContinuityConsent> {
  if (input.actingAccountId !== input.subjectAccountId) {
    throw new UnderstudyError(
      'PERMISSION_DENIED',
      'Only the continuity subject can opt in to store guided handover answers.',
    );
  }
  const existing = await input.repo.getConsent(input.scenarioId, input.subjectAccountId);
  const now = new Date().toISOString();
  const updated: ContinuityConsent = {
    scenarioId: input.scenarioId,
    subjectAccountId: input.subjectAccountId,
    requestedBy: existing?.requestedBy,
    requestedAt: existing?.requestedAt,
    optedIn: true,
    optedInAt: now,
    scopeSummary:
      existing?.scopeSummary ??
      'Subject opted in to guided handover card creation for role continuity.',
  };
  await input.repo.saveConsent(updated);
  await input.repo.appendAudit({
    actor: input.actingAccountId,
    action: 'CONTINUITY_CONSENT_OPTED_IN',
    scenarioId: input.scenarioId,
    refs: [input.subjectAccountId],
    before: { optedIn: existing?.optedIn ?? false },
    after: { optedIn: true },
  });
  return updated;
}

export async function recordGuidedHandoverAnswer(input: {
  scenario: Scenario;
  actingAccountId: string;
  subjectAccountId: string;
  footprintItemId: string;
  whatIOwn: string;
  howToDoIt: string;
  whoToAsk: string;
  knownTraps: string;
  whereThingsLive: string;
  repo: UnderstudyRepository;
}): Promise<{ answer: OwnerAnswer; proposal: RepairProposal; standInTest: RehearsalTest }> {
  const consent = await input.repo.getConsent(input.scenario.id, input.subjectAccountId);
  if (!consent?.optedIn) {
    throw new UnderstudyError(
      'APPROVAL_REQUIRED',
      'Continuity opt-in consent is required before storing guided handover answers.',
    );
  }

  const items = await input.repo.listFootprintItems(input.scenario.id);
  const fpItem = items.find((i) => i.id === input.footprintItemId);
  if (!fpItem) {
    throw new UnderstudyError('NOT_FOUND', `Footprint item ${input.footprintItemId} not found`);
  }

  const now = new Date().toISOString();
  const question = `How should a stand-in operate "${fpItem.source.title}" (${fpItem.source.id})?`;
  const answer: OwnerAnswer = {
    id: deterministicId('ans', { s: input.scenario.id, fp: fpItem.id, now }),
    scenarioId: input.scenario.id,
    subjectAccountId: input.subjectAccountId,
    footprintItemId: fpItem.id,
    question,
    whatIOwn: input.whatIOwn.trim(),
    howToDoIt: input.howToDoIt.trim(),
    whoToAsk: input.whoToAsk.trim(),
    knownTraps: input.knownTraps.trim(),
    whereThingsLive: input.whereThingsLive.trim(),
    recordedAt: now,
  };
  await input.repo.saveOwnerAnswer(answer);

  const cardMarkdown = [
    `## Handover Card: ${fpItem.source.title}`,
    '',
    `Source reference: \`${fpItem.source.id}\``,
    '',
    `- **What I own**: ${answer.whatIOwn}`,
    `- **How to do it**: ${answer.howToDoIt}`,
    `- **Who to ask**: ${answer.whoToAsk}`,
    `- **Known traps**: ${answer.knownTraps}`,
    `- **Where things live**: ${answer.whereThingsLive}`,
    '',
    '### Provenance',
    `- [1] Owner answer recorded by ${input.subjectAccountId} at ${now}`,
    `- [2] Source ${fpItem.source.title} (${fpItem.source.id}, via=${fpItem.source.retrievedVia})`,
  ].join('\n');

  const spaceKey =
    input.scenario.anchors.confluenceSpaceKey ?? fpItem.source.spaceKey ?? 'UNDERSTUDY';

  const proposal: RepairProposal = {
    schemaVersion: SCHEMA_VERSION,
    id: deterministicId('rep', { s: input.scenario.id, handover: fpItem.id, now }),
    scenarioId: input.scenario.id,
    runIds: [],
    type: 'HANDOVER_CARD',
    title: `[Understudy Handover] ${fpItem.source.title}`,
    draftMarkdown: cardMarkdown,
    target: {
      kind: 'CONFLUENCE_PAGE_CREATE',
      location: spaceKey,
      title: `[Understudy Handover] ${fpItem.source.title}`,
    },
    provenanceRefs: [fpItem.source],
    status: 'PROPOSED',
    fingerprint: sha256Hex({ kind: 'HANDOVER_CARD', fpId: fpItem.id, text: cardMarkdown }),
    createdAt: now,
    updatedAt: now,
  };
  await input.repo.saveRepair(proposal);

  const standInAudience =
    input.scenario.audiences.find((a) => a.kind === 'STAND_IN') ?? input.scenario.audiences[0];
  const standInTest: RehearsalTest = {
    schemaVersion: SCHEMA_VERSION,
    id: deterministicId('test', { s: input.scenario.id, fp: fpItem.id, standIn: true }),
    scenarioId: input.scenario.id,
    audienceId: standInAudience?.id ?? 'aud-standin',
    task: `Stand-in drill for ${fpItem.source.title}: explain how to execute, escalation contact, and known operational traps.`,
    requiredFacts: [
      { id: 'handover-howto', label: answer.howToDoIt.slice(0, 70) },
      { id: 'handover-traps', label: answer.knownTraps.slice(0, 70) },
    ],
    criticality: fpItem.criticality,
    origin: 'OWNER_ANSWER',
    singlePointItemId: fpItem.id,
    editable: true,
  };
  await input.repo.saveTest(standInTest);

  await input.repo.appendAudit({
    actor: input.actingAccountId,
    action: 'CONTINUITY_HANDOVER_RECORDED',
    scenarioId: input.scenario.id,
    refs: [answer.id, proposal.id, standInTest.id],
    before: null,
    after: { proposalStatus: proposal.status },
  });

  return { answer, proposal, standInTest };
}
