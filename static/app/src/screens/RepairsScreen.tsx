import React, { useRef, useState } from 'react';
import { CheckCircle2, Wrench, XCircle } from 'lucide-react';
import { useStaggerEntrance } from '../utils/motion';
import { callResolver } from '../api/bridgeClient';
import { useAppStore } from '../state/useAppStore';
import {
  EmptyStatePanel,
  SafeMarkdownBlock,
  SkeletonPanel,
  SourceChip,
  formatDateShort,
} from '../components/BackstagePrimitives';

export const RepairsScreen: React.FC = () => {
  const { workspace, loading, runAction } = useAppStore();
  const [draftEdits, setDraftEdits] = useState<Record<string, string>>({});
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const rootRef = useRef<HTMLDivElement>(null);
  useStaggerEntrance(
    rootRef,
    '.repair-stagger',
    `${workspace?.scenario.id ?? 'none'}-${workspace?.repairs.length ?? 0}`,
  );

  if (loading && !workspace) return <SkeletonPanel lines={6} />;
  if (!workspace) {
    return (
      <EmptyStatePanel
        title="No scenario loaded"
        detail="Select a scenario to review repair proposals and write-back history."
      />
    );
  }

  const latestRunsByTest = new Map<string, (typeof workspace.runs)[number]>();
  for (const run of workspace.runs) {
    const cur = latestRunsByTest.get(run.testId);
    if (!cur || run.finishedAt.localeCompare(cur.finishedAt) > 0) {
      latestRunsByTest.set(run.testId, run);
    }
  }
  const undraftedFailures = Array.from(latestRunsByTest.values()).filter(
    (run) =>
      (run.outcome === 'FAIL_MISSING' || run.outcome === 'FAIL_CONFLICT') &&
      !workspace.repairs.some((rep) => rep.runIds.includes(run.id)),
  );

  const handleDraftAllFailures = async () => {
    await runAction(
      `Drafting ${undraftedFailures.length} repair proposal(s) from failed rehearsals...`,
      async () => {
        let last: unknown = null;
        for (const run of undraftedFailures) {
          last = await callResolver('proposeRepair', {
            scenarioId: workspace.scenario.id,
            runId: run.id,
          });
        }
        return last;
      },
    );
  };

  return (
    <div ref={rootRef} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div
        className="surface-card"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div>
          <div className="cue-label">Repair Engine · Human-Approved Write-Back Queue</div>
          <h1 style={{ margin: '4px 0 0 0', fontSize: '20px' }}>
            {workspace.repairs.length} Repair Proposal(s)
          </h1>
          <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: 'var(--text-300)' }}>
            Writes execute as the approving user only after explicit approval, then affected
            rehearsals re-run automatically.
          </p>
        </div>
        {undraftedFailures.length > 0 && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void handleDraftAllFailures()}
          >
            <Wrench size={14} aria-hidden="true" /> Draft Repairs ({undraftedFailures.length})
          </button>
        )}
      </div>

      {workspace.repairs.length === 0 ? (
        <EmptyStatePanel
          title="No repair proposals drafted yet"
          detail={
            undraftedFailures.length > 0
              ? `${undraftedFailures.length} failed rehearsal(s) have missing or conflicted context ready to draft.`
              : 'Proposals are generated exclusively from failed rehearsals or guided handover cards.'
          }
          actionLabel={
            undraftedFailures.length > 0 ? `Draft Repairs (${undraftedFailures.length})` : undefined
          }
          onAction={undraftedFailures.length > 0 ? () => void handleDraftAllFailures() : undefined}
        />
      ) : (
        workspace.repairs.map((r) => {
          const edited = draftEdits[r.id] ?? r.draftMarkdown;
          const canApprove = r.status === 'PROPOSED' && r.canApprove !== false;
          return (
            <article
              key={r.id}
              className="surface-card repair-stagger"
              style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '8px',
                }}
              >
                <div>
                  <span className="mono-id" style={{ color: 'var(--accent-cyan)' }}>
                    {r.type}
                  </span>{' '}
                  <strong style={{ fontSize: '16px' }}>{r.title}</strong>
                </div>
                <span
                  className="mono-id"
                  style={{
                    color:
                      r.status === 'APPLIED'
                        ? 'var(--state-go)'
                        : r.status === 'REJECTED'
                          ? 'var(--state-hold)'
                          : 'var(--state-review)',
                  }}
                >
                  {r.status}
                </span>
              </div>

              <div style={{ fontSize: '12px', color: 'var(--text-300)' }}>
                Target: <span className="mono-id">{r.target.kind}</span> &rarr; {r.target.location}{' '}
                · Updated {formatDateShort(r.updatedAt)}
              </div>

              {r.status === 'PROPOSED' && edited.includes('[NEEDS OWNER INPUT]') && (
                <div
                  role="note"
                  style={{
                    padding: '8px 10px',
                    borderRadius: '10px',
                    border: '1px solid rgba(255, 181, 71, 0.45)',
                    backgroundColor: 'rgba(255, 181, 71, 0.1)',
                    color: 'var(--state-review)',
                    fontSize: '12px',
                  }}
                >
                  Contains <code>[NEEDS OWNER INPUT]</code> placeholders — replace them with
                  verified facts above/below so automatic re-rehearsal can confirm the missing
                  facts.
                </div>
              )}

              {r.status === 'PROPOSED' ? (
                <textarea
                  aria-label={`Draft markdown for ${r.title}`}
                  rows={8}
                  value={edited}
                  onChange={(e) => setDraftEdits((prev) => ({ ...prev, [r.id]: e.target.value }))}
                  style={{
                    inlineSize: '100%',
                    padding: '10px',
                    borderRadius: '10px',
                    border: '1px solid rgba(150,185,235,0.2)',
                    backgroundColor: 'var(--ink-900)',
                    color: 'var(--text-100)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '12px',
                  }}
                />
              ) : (
                <div
                  style={{
                    padding: '10px',
                    borderRadius: '10px',
                    backgroundColor: 'var(--ink-900)',
                  }}
                >
                  <SafeMarkdownBlock markdown={r.draftMarkdown} />
                </div>
              )}

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {r.provenanceRefs.slice(0, 4).map((ref) => (
                  <SourceChip key={ref.id} source={ref} />
                ))}
              </div>

              {r.status === 'PROPOSED' && (
                <div
                  style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}
                >
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!canApprove}
                    title={
                      canApprove
                        ? 'Approve and write back as current user'
                        : 'Current user lacks write permission on target'
                    }
                    onClick={() =>
                      void runAction('Applying repair and re-running rehearsals...', () =>
                        callResolver('approveRepair', {
                          scenarioId: workspace.scenario.id,
                          repairId: r.id,
                          editedDraftMarkdown: edited,
                        }),
                      )
                    }
                  >
                    <CheckCircle2 size={14} aria-hidden="true" /> Approve & Apply
                  </button>

                  <input
                    aria-label={`Rejection reason for ${r.title}`}
                    placeholder="Rejection reason (>= 5 chars)"
                    value={rejectReasons[r.id] ?? ''}
                    onChange={(e) =>
                      setRejectReasons((prev) => ({ ...prev, [r.id]: e.target.value }))
                    }
                    style={{
                      padding: '7px 10px',
                      borderRadius: '10px',
                      border: '1px solid rgba(150,185,235,0.2)',
                      backgroundColor: 'var(--ink-900)',
                      color: 'var(--text-100)',
                      fontSize: '12px',
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={(rejectReasons[r.id] ?? '').trim().length < 5}
                    onClick={() =>
                      void runAction('Rejecting repair proposal...', () =>
                        callResolver('rejectRepair', {
                          scenarioId: workspace.scenario.id,
                          repairId: r.id,
                          reason: rejectReasons[r.id] ?? '',
                        }),
                      )
                    }
                  >
                    <XCircle size={14} aria-hidden="true" /> Reject
                  </button>
                </div>
              )}

              {r.appliedRef && (
                <div style={{ fontSize: '12px', color: 'var(--state-go)' }}>
                  Applied to {r.appliedRef.title} (rev {r.appliedRef.version})
                </div>
              )}
              {r.rejectedReason && (
                <div style={{ fontSize: '12px', color: 'var(--state-hold)' }}>
                  Rejected reason: {r.rejectedReason}
                </div>
              )}
            </article>
          );
        })
      )}
    </div>
  );
};
