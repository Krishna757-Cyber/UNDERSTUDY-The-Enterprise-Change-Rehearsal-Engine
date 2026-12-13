import React, { useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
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

  if (loading && !workspace) return <SkeletonPanel lines={6} />;
  if (!workspace) {
    return (
      <EmptyStatePanel
        title="No scenario loaded"
        detail="Select a scenario to review repair proposals and write-back history."
      />
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="surface-card">
        <div className="cue-label">Repair Engine · Human-Approved Write-Back Queue</div>
        <h1 style={{ margin: '4px 0 0 0', fontSize: '20px' }}>
          {workspace.repairs.length} Repair Proposal(s)
        </h1>
        <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: 'var(--text-300)' }}>
          Writes execute as the approving user only after explicit approval, then affected
          rehearsals re-run automatically.
        </p>
      </div>

      {workspace.repairs.length === 0 ? (
        <EmptyStatePanel
          title="No repair proposals drafted yet"
          detail="Proposals are generated exclusively from failed rehearsals or guided handover cards."
        />
      ) : (
        workspace.repairs.map((r) => {
          const edited = draftEdits[r.id] ?? r.draftMarkdown;
          const canApprove = r.status === 'PROPOSED' && r.canApprove !== false;
          return (
            <article
              key={r.id}
              className="surface-card"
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
