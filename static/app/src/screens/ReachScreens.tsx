import React, { useState } from 'react';
import { Play, Wrench } from 'lucide-react';
import { callResolver } from '../api/bridgeClient';
import { useAppStore } from '../state/useAppStore';
import {
  EmptyStatePanel,
  SkeletonPanel,
  SourceChip,
  formatDateShort,
} from '../components/BackstagePrimitives';

export const ReachScreen: React.FC = () => {
  const { workspace, loading, setRoute, setSelectedRunId, runAction } = useAppStore();

  if (loading && !workspace) return <SkeletonPanel lines={6} />;
  if (!workspace) {
    return (
      <EmptyStatePanel
        title="No scenario loaded"
        detail="Load a scenario to view affected audiences and rehearsal reach."
      />
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div
        className="surface-card"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          alignItems: 'center',
        }}
      >
        <div>
          <div className="cue-label">Reach Engine · Audiences × Tests Matrix</div>
          <h1 style={{ margin: '4px 0 0 0', fontSize: '20px' }}>
            {workspace.verdict.axes.reach.summaryCount}
          </h1>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() =>
            void runAction('Running audience rehearsals...', () =>
              callResolver('runRehearsals', { scenarioId: workspace.scenario.id }),
            )
          }
        >
          <Play size={14} aria-hidden="true" /> Run All Rehearsals
        </button>
      </div>

      <div className="surface-card" style={{ overflowX: 'auto' }}>
        <table style={{ inlineSize: '100%', borderCollapse: 'collapse', textAlign: 'start' }}>
          <thead>
            <tr
              style={{
                borderBottom: '1px solid rgba(150,185,235,0.14)',
                color: 'var(--text-300)',
                fontSize: '12px',
              }}
            >
              <th style={{ padding: '8px' }}>Audience</th>
              <th style={{ padding: '8px' }}>Task</th>
              <th style={{ padding: '8px' }}>Criticality</th>
              <th style={{ padding: '8px' }}>Outcome</th>
              <th style={{ padding: '8px' }}>Inspect</th>
            </tr>
          </thead>
          <tbody className="tabular-data">
            {workspace.reachMatrix.map((cell) => {
              const color =
                cell.outcome === 'PASS'
                  ? 'var(--state-go)'
                  : cell.outcome.startsWith('FAIL')
                    ? 'var(--state-hold)'
                    : 'var(--state-insufficient)';
              return (
                <tr key={cell.testId} style={{ borderBottom: '1px solid rgba(150,185,235,0.08)' }}>
                  <td style={{ padding: '8px', fontWeight: 600 }}>{cell.audienceLabel}</td>
                  <td style={{ padding: '8px' }}>{cell.task}</td>
                  <td style={{ padding: '8px' }} className="mono-id">
                    {cell.criticality}
                  </td>
                  <td style={{ padding: '8px', color, fontWeight: 600 }}>{cell.outcome}</td>
                  <td style={{ padding: '8px' }}>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        if (cell.runId) setSelectedRunId(cell.runId);
                        setRoute('replay');
                      }}
                    >
                      Open Replay
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="surface-card">
        <div className="cue-label" style={{ marginBlockEnd: '8px' }}>
          Impact Graph Edges ({workspace.impactMap.edges.length})
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {workspace.impactMap.nodes.slice(0, 18).map((node) => (
            <SourceChip key={node.id} source={node} />
          ))}
        </div>
      </div>
    </div>
  );
};

export const ReplayScreen: React.FC = () => {
  const { workspace, loading, selectedRunId, setSelectedRunId, setRoute, runAction } =
    useAppStore();
  const [dryRunOutput, setDryRunOutput] = useState<{
    totalEstimatedCalls: number;
    totalEstimatedCostUnits: number;
    remainingHourlyCalls: number;
    plannedCalls: Array<{
      testId: string;
      task: string;
      candidateCount: number;
      cacheHit: boolean;
    }>;
  } | null>(null);

  if (loading && !workspace) return <SkeletonPanel lines={6} />;
  if (!workspace) {
    return (
      <EmptyStatePanel
        title="No rehearsal runs available"
        detail="Load a scenario and run rehearsals to inspect cue-sheet runs and verified quotes."
      />
    );
  }

  const selectedRun = workspace.runs.find((r) => r.id === selectedRunId) ?? workspace.runs[0];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div
        className="surface-card"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          alignItems: 'center',
        }}
      >
        <div>
          <div className="cue-label">Rehearsal Replay · Cue Sheet & Quote Verification</div>
          <div
            className="tabular-data"
            style={{ marginBlockStart: '4px', color: 'var(--text-300)' }}
          >
            Hourly LLM usage: {workspace.hourlyUsage.calls} /{' '}
            {workspace.budget.maxLlmCallsPerScenarioPerHour} calls ·{' '}
            {workspace.hourlyUsage.costUnits.toFixed(4)} cost units
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn"
            onClick={async () => {
              const plan = await callResolver<NonNullable<typeof dryRunOutput>>(
                'dryRunRehearsals',
                {
                  scenarioId: workspace.scenario.id,
                },
              );
              setDryRunOutput(plan);
            }}
          >
            Dry Run Budget
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() =>
              void runAction('Running rehearsals...', () =>
                callResolver('runRehearsals', { scenarioId: workspace.scenario.id }),
              )
            }
          >
            <Play size={14} aria-hidden="true" /> Run Rehearsals
          </button>
        </div>
      </div>

      {dryRunOutput && (
        <div className="surface-card">
          <div className="cue-label">Dry Run Estimate</div>
          <p style={{ margin: '6px 0', fontSize: '13px' }}>
            Planned LLM calls: {dryRunOutput.totalEstimatedCalls} · Estimated cost units:{' '}
            {dryRunOutput.totalEstimatedCostUnits} · Remaining hourly calls:{' '}
            {dryRunOutput.remainingHourlyCalls}
          </p>
        </div>
      )}

      <div className="grid-12">
        <div className="surface-card" style={{ gridColumn: 'span 5' }}>
          <div className="cue-label" style={{ marginBlockEnd: '8px' }}>
            Cue Sheet ({workspace.runs.length} runs)
          </div>
          {workspace.runs.length === 0 ? (
            <p style={{ color: 'var(--text-300)', margin: 0 }}>
              No runs executed yet. Click Run Rehearsals.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {workspace.runs.map((run) => {
                const active = selectedRun?.id === run.id;
                const color =
                  run.outcome === 'PASS'
                    ? 'var(--state-go)'
                    : run.outcome.startsWith('FAIL')
                      ? 'var(--state-hold)'
                      : 'var(--state-insufficient)';
                return (
                  <button
                    key={run.id}
                    type="button"
                    onClick={() => setSelectedRunId(run.id)}
                    style={{
                      textAlign: 'start',
                      padding: '10px',
                      borderRadius: '10px',
                      backgroundColor: active ? 'var(--ink-700)' : 'var(--ink-900)',
                      border: `1px solid ${active ? 'var(--accent-cyan)' : 'rgba(150,185,235,0.14)'}`,
                      color: 'var(--text-100)',
                      cursor: 'pointer',
                    }}
                  >
                    <div
                      style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}
                    >
                      <span className="mono-id" style={{ color }}>
                        {run.outcome}
                      </span>
                      <span style={{ color: 'var(--text-300)' }}>
                        {formatDateShort(run.finishedAt)}
                      </span>
                    </div>
                    <div style={{ fontSize: '13px', marginBlockStart: '4px' }}>
                      {run.summary ?? run.testId}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="surface-card" style={{ gridColumn: 'span 7' }}>
          {selectedRun ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '8px',
                }}
              >
                <span className="cue-label">Run {selectedRun.id}</span>
                {(selectedRun.outcome === 'FAIL_MISSING' ||
                  selectedRun.outcome === 'FAIL_CONFLICT') && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={async () => {
                      await runAction('Drafting repair proposal...', () =>
                        callResolver('proposeRepair', {
                          scenarioId: workspace.scenario.id,
                          runId: selectedRun.id,
                        }),
                      );
                      setRoute('repairs');
                    }}
                  >
                    <Wrench size={14} aria-hidden="true" /> Propose Repair
                  </button>
                )}
              </div>

              <div style={{ fontSize: '13px', color: 'var(--text-300)' }}>
                Model: {selectedRun.modelMetadata.model} · Cache hit:{' '}
                {selectedRun.cacheHit ? 'Yes' : 'No'} · Cost units: {selectedRun.costUnits}
              </div>

              <div>
                <div className="cue-label" style={{ marginBlockEnd: '6px' }}>
                  Fact Findings (Quote-Verified)
                </div>
                {selectedRun.factFindings.map((ff) => (
                  <div
                    key={ff.factId}
                    style={{
                      padding: '10px',
                      marginBlockEnd: '8px',
                      borderRadius: '10px',
                      backgroundColor: 'var(--ink-900)',
                      border: '1px solid rgba(150,185,235,0.12)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <strong>{ff.factLabel}</strong>
                      <span
                        className="mono-id"
                        style={{
                          color:
                            ff.status === 'SUPPORTED'
                              ? 'var(--state-go)'
                              : ff.status === 'CONFLICTED'
                                ? 'var(--state-review)'
                                : 'var(--state-hold)',
                        }}
                      >
                        {ff.status}
                      </span>
                    </div>
                    {ff.verifiedQuotes.map((q, i) => (
                      <blockquote
                        key={i}
                        style={{
                          margin: '6px 0 0 0',
                          paddingInlineStart: '10px',
                          borderInlineStart: '2px solid var(--state-go)',
                          fontSize: '12px',
                          color: 'var(--text-300)',
                        }}
                      >
                        "{q.quote}" (source: {q.sourceId}, chars {q.startOffset}–{q.endOffset})
                      </blockquote>
                    ))}
                    {ff.note && (
                      <div
                        style={{
                          fontSize: '12px',
                          color: 'var(--text-300)',
                          marginBlockStart: '4px',
                        }}
                      >
                        {ff.note}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div>
                <div className="cue-label" style={{ marginBlockEnd: '6px' }}>
                  Sources Consulted ({selectedRun.retrieved.length})
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {selectedRun.retrieved.map((ref) => (
                    <SourceChip key={ref.id} source={ref} />
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <p style={{ color: 'var(--text-300)', margin: 0 }}>
              Select a run from the cue sheet to inspect verified quotes.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
