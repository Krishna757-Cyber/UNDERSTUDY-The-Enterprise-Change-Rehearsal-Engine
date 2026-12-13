import React, { useState } from 'react';
import { ShieldCheck, UserCheck, Users } from 'lucide-react';
import { callResolver } from '../api/bridgeClient';
import { useAppStore } from '../state/useAppStore';
import { EmptyStatePanel, SkeletonPanel, SourceChip } from '../components/BackstagePrimitives';

export const ContinuityScreen: React.FC = () => {
  const { workspace, bootstrap, loading, runAction } = useAppStore();
  const [selectedItemId, setSelectedItemId] = useState<string>('');
  const [whatIOwn, setWhatIOwn] = useState('');
  const [howToDoIt, setHowToDoIt] = useState('');
  const [whoToAsk, setWhoToAsk] = useState('');
  const [knownTraps, setKnownTraps] = useState('');
  const [whereThingsLive, setWhereThingsLive] = useState('');

  if (loading && !workspace) return <SkeletonPanel lines={6} />;
  if (!workspace) {
    return (
      <EmptyStatePanel
        title="No scenario loaded"
        detail="Select a scenario to inspect role continuity footprint, opt-in consent, and stand-in drills."
      />
    );
  }

  const subjectId = workspace.scenario.anchors.subjectAccountId ?? bootstrap?.actorAccountId ?? '';
  const consent = workspace.consent;
  const singlePoints = workspace.footprintItems.filter((f) => f.coverage === 'SINGLE_POINT');
  const activeItemId =
    selectedItemId || singlePoints[0]?.id || workspace.footprintItems[0]?.id || '';

  const handleSubmitHandover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItemId) return;
    await runAction('Recording guided handover & generating card proposal...', () =>
      callResolver('submitHandoverAnswer', {
        scenarioId: workspace.scenario.id,
        subjectAccountId: subjectId,
        footprintItemId: activeItemId,
        whatIOwn,
        howToDoIt,
        whoToAsk,
        knownTraps,
        whereThingsLive,
      }),
    );
    setWhatIOwn('');
    setHowToDoIt('');
    setWhoToAsk('');
    setKnownTraps('');
    setWhereThingsLive('');
  };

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
          <div className="cue-label">Continuity Engine · Footprint, Consent & Stand-in Drills</div>
          <h1 style={{ margin: '4px 0 0 0', fontSize: '20px' }}>
            {workspace.verdict.axes.continuity.summaryCount}
          </h1>
          <div style={{ fontSize: '12px', color: 'var(--text-300)', marginBlockStart: '4px' }}>
            Single points: {singlePoints.length} · Total mapped items:{' '}
            {workspace.footprintItems.length} (counts only, no individual scoring)
          </div>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() =>
            void runAction('Mapping continuity footprint...', () =>
              callResolver('mapFootprint', {
                scenarioId: workspace.scenario.id,
                subjectAccountId: subjectId,
              }),
            )
          }
        >
          <Users size={14} aria-hidden="true" /> Map Footprint
        </button>
      </div>

      {/* Consent Banner */}
      <div className="surface-card">
        <div className="cue-label">Continuity Consent</div>
        <p style={{ margin: '6px 0 12px 0', fontSize: '13px', color: 'var(--text-300)' }}>
          {consent?.scopeSummary ??
            'Handover answers are never stored until the subject explicitly opts in. Viewers only see Jira/Confluence objects they already have permission to read.'}
        </p>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <span
            className="mono-id"
            style={{ color: consent?.optedIn ? 'var(--state-go)' : 'var(--state-review)' }}
          >
            Status:{' '}
            {consent?.optedIn ? 'OPTED IN' : consent?.requestedAt ? 'REQUESTED' : 'NOT REQUESTED'}
          </span>
          {!consent?.optedIn && (
            <>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  void runAction('Requesting continuity session...', () =>
                    callResolver('requestContinuity', {
                      scenarioId: workspace.scenario.id,
                      subjectAccountId: subjectId,
                    }),
                  )
                }
              >
                Request Session
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() =>
                  void runAction('Recording continuity opt-in...', () =>
                    callResolver('optInContinuity', {
                      scenarioId: workspace.scenario.id,
                      subjectAccountId: subjectId,
                    }),
                  )
                }
              >
                <ShieldCheck size={14} aria-hidden="true" /> Opt In as Subject
              </button>
            </>
          )}
        </div>
      </div>

      {/* Footprint Items */}
      <div className="surface-card" style={{ overflowX: 'auto' }}>
        <div className="cue-label" style={{ marginBlockEnd: '8px' }}>
          Mapped Footprint Items
        </div>
        {workspace.footprintItems.length === 0 ? (
          <p style={{ color: 'var(--text-300)', margin: 0 }}>
            Click Map Footprint to scan visible assigned work and sole-contributed pages.
          </p>
        ) : (
          <table style={{ inlineSize: '100%', borderCollapse: 'collapse', textAlign: 'start' }}>
            <thead>
              <tr
                style={{
                  borderBottom: '1px solid rgba(150,185,235,0.14)',
                  color: 'var(--text-300)',
                  fontSize: '12px',
                }}
              >
                <th style={{ padding: '8px' }}>Source</th>
                <th style={{ padding: '8px' }}>Role</th>
                <th style={{ padding: '8px' }}>Coverage</th>
                <th style={{ padding: '8px' }}>Reason</th>
              </tr>
            </thead>
            <tbody className="tabular-data">
              {workspace.footprintItems.map((fp) => (
                <tr key={fp.id} style={{ borderBottom: '1px solid rgba(150,185,235,0.08)' }}>
                  <td style={{ padding: '8px' }}>
                    <SourceChip source={fp.source} />
                  </td>
                  <td style={{ padding: '8px' }} className="mono-id">
                    {fp.role}
                  </td>
                  <td
                    style={{
                      padding: '8px',
                      fontWeight: 600,
                      color:
                        fp.coverage === 'COVERED'
                          ? 'var(--state-go)'
                          : fp.coverage === 'SINGLE_POINT'
                            ? 'var(--state-hold)'
                            : 'var(--state-review)',
                    }}
                  >
                    {fp.coverage} {fp.hasHandoverCard ? '· Card applied' : ''}
                  </td>
                  <td style={{ padding: '8px', color: 'var(--text-300)' }}>{fp.coverageReason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Guided Handover Form (enabled only after opt-in!) */}
      <form
        className="surface-card"
        onSubmit={handleSubmitHandover}
        style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
      >
        <div className="cue-label">Guided Handover &rarr; Draft Handover Card + Stand-in Drill</div>
        <select
          aria-label="Select footprint item for handover"
          disabled={workspace.footprintItems.length === 0}
          value={activeItemId}
          onChange={(e) => setSelectedItemId(e.target.value)}
          style={{
            padding: '8px',
            borderRadius: '10px',
            border: '1px solid rgba(150,185,235,0.2)',
            background: 'var(--ink-900)',
            color: 'var(--text-100)',
          }}
        >
          {workspace.footprintItems.length === 0 ? (
            <option value="">Map footprint first to select an item</option>
          ) : (
            workspace.footprintItems.map((fp) => (
              <option key={fp.id} value={fp.id}>
                {fp.source.title} ({fp.coverage})
              </option>
            ))
          )}
        </select>
        <input
          placeholder="What I own"
          value={whatIOwn}
          onChange={(e) => setWhatIOwn(e.target.value)}
          required
          style={{
            padding: '8px',
            borderRadius: '10px',
            border: '1px solid rgba(150,185,235,0.2)',
            background: 'var(--ink-900)',
            color: 'var(--text-100)',
          }}
        />
        <input
          placeholder="How to do it (exact steps)"
          value={howToDoIt}
          onChange={(e) => setHowToDoIt(e.target.value)}
          required
          style={{
            padding: '8px',
            borderRadius: '10px',
            border: '1px solid rgba(150,185,235,0.2)',
            background: 'var(--ink-900)',
            color: 'var(--text-100)',
          }}
        />
        <input
          placeholder="Who to ask"
          value={whoToAsk}
          onChange={(e) => setWhoToAsk(e.target.value)}
          required
          style={{
            padding: '8px',
            borderRadius: '10px',
            border: '1px solid rgba(150,185,235,0.2)',
            background: 'var(--ink-900)',
            color: 'var(--text-100)',
          }}
        />
        <input
          placeholder="Known traps"
          value={knownTraps}
          onChange={(e) => setKnownTraps(e.target.value)}
          required
          style={{
            padding: '8px',
            borderRadius: '10px',
            border: '1px solid rgba(150,185,235,0.2)',
            background: 'var(--ink-900)',
            color: 'var(--text-100)',
          }}
        />
        <input
          placeholder="Where things live"
          value={whereThingsLive}
          onChange={(e) => setWhereThingsLive(e.target.value)}
          required
          style={{
            padding: '8px',
            borderRadius: '10px',
            border: '1px solid rgba(150,185,235,0.2)',
            background: 'var(--ink-900)',
            color: 'var(--text-100)',
          }}
        />
        <div>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={!consent?.optedIn || !activeItemId}
          >
            <UserCheck size={14} aria-hidden="true" /> Create Handover Card Proposal & Drill
          </button>
        </div>
      </form>
    </div>
  );
};
