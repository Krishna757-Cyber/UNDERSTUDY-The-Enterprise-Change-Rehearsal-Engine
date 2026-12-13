import { deterministicId } from '../domain/hash';
import type { OutcomeKind, OutcomeLink, VerdictOverall } from '../domain/types';
import type { UnderstudyRepository } from '../storage/repository';

export const MIN_OUTCOMES_FOR_SUMMARY = 5;

export interface OutcomeSummary {
  sufficientHistory: boolean;
  minimumRequired: number;
  totalLinked: number;
  message: string;
  precededByHoldOrReview: number;
  links: OutcomeLink[];
}

export async function linkScenarioOutcome(input: {
  scenarioId: string;
  issueKey: string;
  kind: OutcomeKind;
  summary: string;
  verdictAtRelease?: VerdictOverall;
  actorAccountId: string;
  repo: UnderstudyRepository;
}): Promise<OutcomeLink> {
  const now = new Date().toISOString();
  const link: OutcomeLink = {
    id: deterministicId('out', { s: input.scenarioId, key: input.issueKey, now }),
    scenarioId: input.scenarioId,
    issueKey: input.issueKey.trim().toUpperCase(),
    kind: input.kind,
    summary: input.summary.trim(),
    verdictAtRelease: input.verdictAtRelease,
    linkedAt: now,
    linkedBy: input.actorAccountId,
  };
  await input.repo.saveOutcomeLink(link);
  await input.repo.appendAudit({
    actor: input.actorAccountId,
    action: 'OUTCOME_LINKED',
    scenarioId: input.scenarioId,
    refs: [link.id, link.issueKey],
    before: null,
    after: link,
  });
  return link;
}

export function summarizeOutcomes(links: OutcomeLink[]): OutcomeSummary {
  if (links.length < MIN_OUTCOMES_FOR_SUMMARY) {
    return {
      sufficientHistory: false,
      minimumRequired: MIN_OUTCOMES_FOR_SUMMARY,
      totalLinked: links.length,
      message: `Insufficient history: ${links.length} of ${MIN_OUTCOMES_FOR_SUMMARY} minimum linked post-release outcomes recorded.`,
      precededByHoldOrReview: 0,
      links,
    };
  }
  const precededByHoldOrReview = links.filter(
    (l) => l.verdictAtRelease === 'HOLD' || l.verdictAtRelease === 'REVIEW',
  ).length;
  return {
    sufficientHistory: true,
    minimumRequired: MIN_OUTCOMES_FOR_SUMMARY,
    totalLinked: links.length,
    message: `${precededByHoldOrReview} of ${links.length} linked outcomes were preceded by HOLD or REVIEW verdicts.`,
    precededByHoldOrReview,
    links,
  };
}
