import React, { useRef, useState } from 'react';
import { useStaggerEntrance } from '../utils/motion';
import { ArrowRight, CheckSquare, FileText, RefreshCw, ShieldAlert } from 'lucide-react';
import { callResolver } from '../api/bridgeClient';
import { useAppStore } from '../state/useAppStore';
import {
  EmptyStatePanel,
  SkeletonPanel,
  SourceChip,
  VerdictChip,
  VerdictIcon,
  formatDateShort,
  stateColorVar,
} from '../components/BackstagePrimitives';
import { STRINGS } from '../i18n/en';

export const VerdictScreen: React.FC = () => {
  const {
    workspace,
    loading,
    whatIfFixes,
    hypotheticalVerdict,
    toggleWhatIfFix,
    clearWhatIf,
    setRoute,
    runAction,
  } = useAppStore();

  const [reportNotice, setReportNotice] = useState<string | null>(null);
  const verdictRootRef = useRef<HTMLDivElement>(null);
  const verdictWordRef = useRef<HTMLHeadingElement>(null);
  useStaggerEntrance(
    verdictRootRef,
    '.verdict-stagger',
    `${workspace?.scenario.id ?? 'none'}-${workspace?.verdict.overall ?? 'none'}`,
  );

  if (loading && !workspace) return <SkeletonPanel lines={6} />;
  if (!workspace) {
    return (
      <EmptyStatePanel
        title={STRINGS.empty.noScenarios}
        detail={STRINGS.empty.loadDemoHint}
        actionLabel="Open Settings"
        onAction={() => setRoute('settings')}
      />
    );
  }

  const displayed = hypotheticalVerdict ?? workspace.verdict;
  const wordWithPeriod = STRINGS.verdictWords[displayed.overall];
  const wordBody = wordWithPeriod.slice(0, -1);
  const periodColor = stateColorVar(displayed.overall);
  const activeWaiver = workspace.waivers.find(
    (w) => w.status === 'ACTIVE' && Date.parse(w.expiresAt) > Date.now(),
  );

  const isChecked = (entityId: string) => whatIfFixes.some((f) => f.entityId === entityId);

  const axisProgress = (axis: 'truth' | 'reach' | 'continuity'): number => {
    const counts = workspace.verdict.counts;
    if (axis === 'truth')
      return counts.claimsTotal > 0 ? counts.claimsHolding / counts.claimsTotal : 0;
    if (axis === 'reach')
      return counts.criticalRehearsalsTotal > 0
        ? counts.criticalRehearsalsPassed / counts.criticalRehearsalsTotal
        : 0;
    return counts.singlePointsTotal > 0 ? counts.singlePointsCovered / counts.singlePointsTotal : 0;
  };

  return (
    <div ref={verdictRootRef} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <section
        className={`surface-card ${hypotheticalVerdict ? 'hypothetical-surface' : activeWaiver ? 'waived-surface' : ''}`}
        aria-label="Scenario Verdict"
        style={{ padding: '24px' }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '16px',
            alignItems: 'flex-start',
          }}
        >
          <div>
            <div className="cue-label">
              {workspace.scenario.kind} · {workspace.scenario.title}
              {hypotheticalVerdict ? ' · Hypothetical preview (not persisted)' : ''}
            </div>
            <h1
              ref={verdictWordRef}
              className="display-verdict"
              style={{ marginBlockStart: '8px' }}
            >
              {wordBody}
              <span style={{ color: periodColor }}>.</span>
            </h1>
            <div className="cue-label" style={{ marginBlockStart: '8px', color: periodColor }}>
              {displayed.plainLabel}
            </div>
            {activeWaiver && (
              <div
                style={{ marginBlockStart: '10px', fontSize: '13px', color: 'var(--state-review)' }}
              >
                <ShieldAlert
                  size={14}
                  aria-hidden="true"
                  style={{ verticalAlign: 'middle', marginInlineEnd: '6px' }}
                />
                Not ready — waived by{' '}
                {activeWaiver.approverDisplayName ?? activeWaiver.approverAccountId} until{' '}
                {formatDateShort(activeWaiver.expiresAt)} ({activeWaiver.reason})
              </div>
            )}
          </div>

          <div
            style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'flex-end' }}
          >
            <VerdictChip
              overall={displayed.overall}
              waiver={activeWaiver}
              hypothetical={Boolean(hypotheticalVerdict)}
            />
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  void runAction('Re-evaluating scenario...', () =>
                    callResolver('recheckTruth', { scenarioId: workspace.scenario.id }),
                  )
                }
              >
                <RefreshCw size={14} aria-hidden="true" /> Re-evaluate
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={async () => {
                  const res = await runAction('Generating Readiness Report...', () =>
                    callResolver<{ report: { id: string; fingerprint: string }; diff?: string }>(
                      'generateReadinessReport',
                      { scenarioId: workspace.scenario.id },
                    ),
                  );
                  if (res) {
                    setReportNotice(
                      `Readiness Report ${res.report.id} generated (${res.report.fingerprint.slice(0, 12)}). View & publish in Scenarios -> Readiness Reports.`,
                    );
                  }
                }}
              >
                <FileText size={14} aria-hidden="true" /> Generate Readiness Report
              </button>
            </div>
          </div>
        </div>
        {reportNotice && (
          <p
            style={{
              marginBlockStart: '12px',
              marginBlockEnd: 0,
              color: 'var(--accent-cyan)',
              fontSize: '13px',
            }}
          >
            {reportNotice}
          </p>
        )}
      </section>

      <section className="grid-12" aria-label="Verdict Axes">
        {workspace.explainTree.axes.map((ax) => {
          const displayedAxis = displayed.axes[ax.axis];
          const pct = Math.round(axisProgress(ax.axis) * 100);
          return (
            <div
              key={ax.axis}
              className="surface-card verdict-stagger"
              style={{ gridColumn: 'span 4' }}
            >
              <div
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <span className="cue-label">{ax.axis}</span>
                <VerdictIcon state={displayedAxis.state} size={16} />
              </div>
              <div
                style={{
                  fontSize: '20px',
                  fontWeight: 600,
                  marginBlockStart: '8px',
                  color: stateColorVar(displayedAxis.state),
                }}
              >
                {displayedAxis.state}
              </div>
              <div
                style={{
                  marginBlockStart: '10px',
                  blockSize: '5px',
                  borderRadius: '999px',
                  backgroundColor: 'rgba(150, 185, 235, 0.12)',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    inlineSize: `${pct}%`,
                    blockSize: '100%',
                    borderRadius: '999px',
                    backgroundColor: stateColorVar(displayedAxis.state),
                    transition: 'inline-size 420ms var(--ease-out)',
                  }}
                />
              </div>
              <div
                className="tabular-data"
                style={{ color: 'var(--text-300)', marginBlockStart: '8px' }}
              >
                {displayedAxis.summaryCount}
              </div>
            </div>
          );
        })}
      </section>

      <section className="grid-12">
        <div className="surface-card" style={{ gridColumn: 'span 6' }}>
          <div className="cue-label" style={{ marginBlockEnd: '8px' }}>
            Consequence Map · Derived from stored evidence (never predicted)
          </div>
          {workspace.consequences.length === 0 ? (
            <p style={{ color: 'var(--text-300)', margin: 0 }}>
              No unprepared audiences or blocking assumptions derived from current stored results.
            </p>
          ) : (
            <ul
              style={{
                listStyle: 'none',
                padding: 0,
                margin: 0,
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              {workspace.consequences.map((item) => (
                <li
                  key={item.id}
                  style={{
                    padding: '10px',
                    borderRadius: '10px',
                    backgroundColor: 'var(--ink-900)',
                    border: '1px solid rgba(150,185,235,0.12)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                    <span className="mono-id" style={{ color: 'var(--state-hold)' }}>
                      {item.blockerKind}
                    </span>
                    <span style={{ fontSize: '12px', color: 'var(--text-300)' }}>
                      Audiences: {item.audiences.join(', ')}
                    </span>
                  </div>
                  <div style={{ marginBlockStart: '4px', fontWeight: 500 }}>{item.summary}</div>
                  {item.evidenceRefs.length > 0 && (
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '6px',
                        marginBlockStart: '8px',
                      }}
                    >
                      {item.evidenceRefs.slice(0, 2).map((ref) => (
                        <SourceChip key={ref.id} source={ref} />
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="surface-card" style={{ gridColumn: 'span 6' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBlockEnd: '8px',
            }}
          >
            <span className="cue-label">Path to Go · Deterministic plan + What-if</span>
            {whatIfFixes.length > 0 && (
              <button type="button" className="btn" onClick={clearWhatIf}>
                Reset Hypothetical
              </button>
            )}
          </div>
          {workspace.pathToGo.length === 0 ? (
            <p style={{ color: 'var(--state-go)', margin: 0 }}>
              All required blockers are resolved.
            </p>
          ) : (
            <ol
              style={{
                paddingInlineStart: '18px',
                margin: 0,
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              {workspace.pathToGo.map((step) => {
                const targetId = step.wouldResolve[0] ?? step.blockerId;
                const fixKind = workspace.claims.some((c) => c.id === targetId)
                  ? 'RESOLVE_CLAIM'
                  : workspace.tests.some((t) => t.id === targetId)
                    ? 'PASS_TEST'
                    : 'COVER_FOOTPRINT';
                const checked = isChecked(targetId);
                return (
                  <li key={step.id} style={{ fontSize: '13px' }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: '8px',
                      }}
                    >
                      <span>
                        <strong>{step.action}</strong>{' '}
                        <span style={{ color: 'var(--text-300)' }}>
                          (Owner: {step.owner} ·{' '}
                          {step.requiresHuman ? 'Human required' : 'Automated'})
                        </span>
                      </span>
                      {step.wouldResolve.length > 0 && (
                        <button
                          type="button"
                          className={`btn ${checked ? 'btn-primary' : ''}`}
                          onClick={() =>
                            void toggleWhatIfFix({ kind: fixKind, entityId: targetId })
                          }
                          aria-pressed={checked}
                        >
                          <CheckSquare size={12} aria-hidden="true" />
                          {checked ? 'Hypothetical ON' : 'What-if'}
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </section>

      <section className="surface-card" aria-label="Why Reason Tree">
        <div className="cue-label" style={{ marginBlockEnd: '8px' }}>
          Why? · Evidence-backed reason tree
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {workspace.explainTree.axes.map((ax) => (
            <div key={ax.axis}>
              <div style={{ fontWeight: 600, fontSize: '14px', textTransform: 'capitalize' }}>
                {ax.axis} ({ax.state})
              </div>
              <ul
                style={{
                  margin: '6px 0 0 0',
                  paddingInlineStart: '18px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                {ax.reasons.map((r, i) => (
                  <li key={`${r.code}-${i}`} style={{ fontSize: '13px', color: 'var(--text-300)' }}>
                    <span className="mono-id" style={{ color: 'var(--text-100)' }}>
                      {r.code}
                    </span>
                    : {r.message}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p
          style={{
            marginBlockStart: '12px',
            marginBlockEnd: 0,
            fontSize: '12px',
            color: 'var(--text-300)',
          }}
        >
          Formula: {workspace.verdict.formulaNote}
        </p>
        <div style={{ display: 'flex', gap: '8px', marginBlockStart: '12px' }}>
          <button type="button" className="btn" onClick={() => setRoute('repairs')}>
            Review Repairs <ArrowRight size={14} aria-hidden="true" />
          </button>
          <button type="button" className="btn" onClick={() => setRoute('truth')}>
            Inspect Truth & Approvals <ArrowRight size={14} aria-hidden="true" />
          </button>
        </div>
      </section>
    </div>
  );
};
