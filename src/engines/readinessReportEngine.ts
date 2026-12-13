import { UnderstudyError } from '../domain/errors';
import { deterministicId, sha256Hex } from '../domain/hash';
import {
  PROMPT_VERSION,
  RULE_VERSION,
  SCHEMA_VERSION,
  type ConsequenceItem,
  type PathToGoStep,
  type ReadinessReport,
  type RehearsalRun,
  type Scenario,
  type SourceRef,
  type Verdict,
  type Waiver,
} from '../domain/types';
import {
  mapConfluencePageToSourceRef,
  markdownToConfluenceStorage,
  type ConfluencePort,
  type JiraPort,
} from '../adapters';
import type { UnderstudyRepository } from '../storage/repository';

export function buildDeterministicReadinessReport(input: {
  scenario: Scenario;
  verdict: Verdict;
  consequences: ConsequenceItem[];
  pathToGo: PathToGoStep[];
  runs: RehearsalRun[];
  waivers: Waiver[];
  nowIso?: string;
}): ReadinessReport {
  const generatedAt = input.nowIso ?? new Date().toISOString();
  const activeWaivers = input.waivers.filter(
    (w) => w.status === 'ACTIVE' && Date.parse(w.expiresAt) > Date.parse(generatedAt),
  );

  const notAssessedItems: string[] = [];
  if (input.verdict.axes.truth.state === 'NOT_ASSESSED') {
    notAssessedItems.push('Truth axis: no claims or assumptions assessed yet.');
  }
  if (input.verdict.axes.reach.state === 'NOT_ASSESSED') {
    notAssessedItems.push('Reach axis: not all affected audiences completed rehearsals.');
  }
  if (input.verdict.axes.continuity.state === 'NOT_ASSESSED') {
    const req =
      input.scenario.requiredAxes.includes('continuity') || input.scenario.kind === 'TRANSITION';
    notAssessedItems.push(
      req
        ? 'Continuity axis: no footprint items assessed yet.'
        : 'Continuity axis: optional and not enabled for this scenario.',
    );
  }

  const lines: string[] = [
    `# Understudy Readiness Report: ${input.scenario.title}`,
    '',
    `- **Scenario ID**: \`${input.scenario.id}\` (${input.scenario.kind})`,
    `- **Verdict**: **${input.verdict.overall}** (${input.verdict.plainLabel})`,
    `- **Target Date**: ${input.scenario.targetDate ?? 'Unscheduled'}`,
    `- **Rule Version**: \`${RULE_VERSION}\` | **Prompt Version**: \`${PROMPT_VERSION}\``,
    `- **Inputs Hash**: \`${input.verdict.inputsHash}\``,
    '',
    '## Axis Summary',
    `- **Truth**: ${input.verdict.axes.truth.state} — ${input.verdict.axes.truth.summaryCount}`,
    `- **Reach**: ${input.verdict.axes.reach.state} — ${input.verdict.axes.reach.summaryCount}`,
    `- **Continuity**: ${input.verdict.axes.continuity.state} — ${input.verdict.axes.continuity.summaryCount}`,
    '',
    '## Consequence Map (Derived from Stored Evidence)',
  ];

  if (input.consequences.length === 0) {
    lines.push('- No blocking consequences derived from current stored evidence.');
  } else {
    for (const item of input.consequences) {
      lines.push(
        `- [${item.blockerKind}] ${item.summary} (Audiences: ${item.audiences.join(', ')}; Owners: ${item.owners.join(', ')})`,
      );
    }
  }

  lines.push('', '## Path to Go');
  if (input.pathToGo.length === 0) {
    lines.push('- All required conditions hold; no remediation steps outstanding.');
  } else {
    input.pathToGo.forEach((step, idx) => {
      const tag = step.requiresHuman ? 'Human action required' : 'Automated check';
      lines.push(`${idx + 1}. ${step.action} — Owner: ${step.owner} (${tag})`);
    });
  }

  lines.push('', '## Active Waivers');
  if (activeWaivers.length === 0) {
    lines.push('- None.');
  } else {
    for (const w of activeWaivers) {
      lines.push(
        `- Waived [${w.waivedStates.join(', ')}] by ${w.approverDisplayName ?? w.approverAccountId} until ${w.expiresAt}: ${w.reason}`,
      );
    }
  }

  lines.push('', '## Not Assessed');
  if (notAssessedItems.length === 0) {
    lines.push('- All required axes were assessed.');
  } else {
    for (const item of notAssessedItems) lines.push(`- ${item}`);
  }

  lines.push('', '## Evidence Receipts');
  if (input.runs.length === 0) {
    lines.push('- No rehearsal runs recorded yet.');
  } else {
    for (const run of input.runs.slice(0, 12)) {
      lines.push(
        `- Run \`${run.id}\` (${run.outcome}) as \`${run.actingAccountId}\` at ${run.finishedAt}`,
      );
      for (const ff of run.factFindings) {
        const quote = ff.verifiedQuotes[0];
        if (quote) {
          lines.push(
            `  - ${ff.factLabel}: ${ff.status} — "${quote.quote.slice(0, 160)}" (source=${quote.sourceId})`,
          );
        } else {
          lines.push(`  - ${ff.factLabel}: ${ff.status}`);
        }
      }
      for (const ref of run.retrieved.slice(0, 4)) {
        lines.push(
          `  - Source \`${ref.id}\` v${ref.version} (${ref.retrievedVia}, updated ${ref.updatedAt})`,
        );
      }
    }
  }

  const markdownBody = lines.join('\n');
  // Fingerprint ignores generatedAt so identical state yields identical fingerprint
  const fingerprint = sha256Hex({
    scenarioId: input.scenario.id,
    inputsHash: input.verdict.inputsHash,
    markdownBody,
  });

  const markdown = `${markdownBody}\n\n---\nGenerated: ${generatedAt} | Fingerprint: \`${fingerprint.slice(0, 16)}\`\n`;

  return {
    schemaVersion: SCHEMA_VERSION,
    id: deterministicId('repdoc', { scenarioId: input.scenario.id, fingerprint }),
    scenarioId: input.scenario.id,
    generatedAt,
    verdictRef: input.verdict.inputsHash,
    overall: input.verdict.overall,
    plainLabel: input.verdict.plainLabel,
    markdown,
    notAssessedItems,
    fingerprint,
    appliedRefs: [],
  };
}

export function diffReadinessReports(previousMarkdown: string, nextMarkdown: string): string {
  const prevLines = previousMarkdown.split('\n');
  const nextLines = nextMarkdown.split('\n');
  const prevSet = new Set(prevLines);
  const nextSet = new Set(nextLines);
  const diffLines: string[] = [];

  for (const line of prevLines) {
    if (!nextSet.has(line) && line.trim()) {
      diffLines.push(`- ${line}`);
    }
  }
  for (const line of nextLines) {
    if (!prevSet.has(line) && line.trim()) {
      diffLines.push(`+ ${line}`);
    }
  }
  return diffLines.length === 0
    ? 'No substantive changes since previous Readiness Report.'
    : diffLines.join('\n');
}

export async function publishReadinessReport(input: {
  scenario: Scenario;
  reportId: string;
  targetKind: 'CONFLUENCE_PAGE' | 'JIRA_COMMENT';
  targetLocation: string;
  actorAccountId: string;
  repo: UnderstudyRepository;
  deps: { jira: JiraPort; confluence: ConfluencePort };
}): Promise<{ report: ReadinessReport; publishedRef: SourceRef }> {
  const reports = await input.repo.listReadinessReports(input.scenario.id);
  const report = reports.find((r) => r.id === input.reportId);
  if (!report) {
    throw new UnderstudyError('NOT_FOUND', `Readiness report ${input.reportId} not found`);
  }

  // Idempotent guard per target & report fingerprint
  const alreadyPublished = report.appliedRefs.find((ref) =>
    input.targetKind === 'CONFLUENCE_PAGE'
      ? ref.type === 'CONFLUENCE_PAGE' && ref.spaceKey === input.targetLocation
      : ref.type === 'JIRA_COMMENT' && ref.id.startsWith(input.targetLocation),
  );
  if (alreadyPublished) {
    return { report, publishedRef: alreadyPublished };
  }

  let publishedRef: SourceRef;
  if (input.targetKind === 'CONFLUENCE_PAGE') {
    const space = await input.deps.confluence.getSpaceByKey(input.targetLocation);
    if (!space) {
      throw new UnderstudyError('NOT_FOUND', `Confluence space ${input.targetLocation} not found`);
    }
    const page = await input.deps.confluence.createPage({
      spaceId: space.id,
      title: `Readiness Report — ${input.scenario.title} (${report.overall})`,
      storageBody: markdownToConfluenceStorage(report.markdown),
    });
    publishedRef = mapConfluencePageToSourceRef(page, 'REST');
  } else {
    const comment = await input.deps.jira.addComment(input.targetLocation, report.markdown);
    publishedRef = {
      schemaVersion: SCHEMA_VERSION,
      type: 'JIRA_COMMENT',
      id: `${input.targetLocation}#${comment.id}`,
      url: comment.url,
      title: `Readiness Report comment on ${input.targetLocation}`,
      version: comment.updatedAt,
      updatedAt: comment.updatedAt,
      excerptHash: sha256Hex(report.markdown),
      retrievedVia: 'REST',
      projectKey: input.targetLocation.split('-')[0],
    };
  }

  const updated: ReadinessReport = {
    ...report,
    appliedRefs: [...report.appliedRefs, publishedRef],
  };
  await input.repo.saveReadinessReport(updated);
  await input.repo.appendAudit({
    actor: input.actorAccountId,
    action: 'READINESS_REPORT_PUBLISHED',
    scenarioId: input.scenario.id,
    refs: [report.id, publishedRef.id],
    before: null,
    after: { targetKind: input.targetKind, refId: publishedRef.id },
  });
  return { report: updated, publishedRef };
}
