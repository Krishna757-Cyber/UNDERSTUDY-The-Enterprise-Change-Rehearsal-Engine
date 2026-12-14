import React, { Suspense, lazy, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  Circle,
  CheckCircle2,
  CircleDot,
  RefreshCw,
  Diamond,
  Eye,
  FileText,
  Home,
  Layers,
  Play,
  Rocket,
  LayoutGrid,
  RotateCw,
  Route as RouteIcon,
  Search,
  Sparkles,
} from 'lucide-react';
import { callResolver } from '../api/bridgeClient';
import { useAppStore } from '../state/useAppStore';
import {
  CosmicTelemetryDock,
  EmptyStatePanel,
  SkeletonPanel,
  VerdictChip,
  formatCountdownDays,
  formatDateShort,
} from '../components/BackstagePrimitives';
import { STRINGS } from '../i18n/en';
import { Plot2D } from '../three/Plot2D';
import { buildStageGraph, type StageNode } from '../three/layout';
import type { CameraPreset, SignatureTransitionKind } from '../three/StageCanvas';
import { useCountUpMetric, useStaggerEntrance } from '../utils/motion';

const StageCanvas = lazy(() => import('../three/StageCanvas'));

export const StageScreen: React.FC = () => {
  const {
    workspace,
    bootstrap,
    loading,
    plotMode,
    setPlotMode,
    selectedNodeId,
    setSelectedNodeId,
    highlightPathToGo,
    setHighlightPathToGo,
    whatIfFixes,
    hypotheticalVerdict,
    setRoute,
    runAction,
  } = useAppStore();

  const [filterKind, setFilterKind] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [transitionCue, setTransitionCue] = useState<SignatureTransitionKind>('NONE');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('THREE_QUARTER');
  const [cameraPresetNonce, setCameraPresetNonce] = useState(0);
  const [autoOrbit, setAutoOrbit] = useState(false);
  const stageRootRef = useRef<HTMLDivElement>(null);

  const countClaims = useCountUpMetric(
    workspace?.verdict.counts.claimsHolding ?? 0,
    workspace?.scenario.id ?? '',
  );
  const countReach = useCountUpMetric(
    workspace?.verdict.counts.criticalRehearsalsPassed ?? 0,
    workspace?.scenario.id ?? '',
  );
  const countCont = useCountUpMetric(
    workspace?.verdict.counts.singlePointsCovered ?? 0,
    workspace?.scenario.id ?? '',
  );
  useStaggerEntrance(
    stageRootRef,
    '.stage-stagger',
    `${workspace?.scenario.id ?? 'none'}-${selectedNodeId ?? 'none'}`,
  );

  const hypIds = useMemo(() => new Set(whatIfFixes.map((f) => f.entityId)), [whatIfFixes]);

  const graph = useMemo(() => {
    if (!workspace) return { nodes: [], edges: [] };
    const full = buildStageGraph(workspace, hypIds);
    if (filterKind === 'ALL' && !searchQuery.trim()) return full;
    const q = searchQuery.trim().toLowerCase();
    const kept = full.nodes.filter((n) => {
      if (n.kind === 'CORE') return true;
      const kindMatch = filterKind === 'ALL' || n.kind === filterKind;
      const textMatch =
        !q || n.label.toLowerCase().includes(q) || n.detail.toLowerCase().includes(q);
      return kindMatch && textMatch;
    });
    const keptIds = new Set(kept.map((n) => n.id));
    return {
      nodes: kept,
      edges: full.edges.filter((e) => keptIds.has(e.fromId) && keptIds.has(e.toId)),
    };
  }, [workspace, hypIds, filterKind, searchQuery]);

  if (loading && !workspace) return <SkeletonPanel lines={6} />;
  if (!workspace) {
    return (
      <EmptyStatePanel
        title="No change scenario on stage yet"
        detail="Load the [Understudy Demo] workspace in Settings or open Scenarios to create a rehearsal."
        actionLabel="Open Judge Path"
        onAction={() => useAppStore.getState().setJudgePathOpen(true)}
      />
    );
  }

  const effectiveOverall = hypotheticalVerdict?.overall ?? workspace.verdict.overall;
  const selectedNode: StageNode | undefined = graph.nodes.find((n) => n.id === selectedNodeId);
  const qualityTier = bootstrap?.settings.qualityTier ?? 'Balanced';

  const selectPreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    setCameraPresetNonce((n) => n + 1);
  };

  return (
    <div ref={stageRootRef} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div
        className="surface-card cosmic-card-wave"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          borderColor: 'rgba(139, 92, 246, 0.44)',
        }}
      >
        <svg
          aria-hidden="true"
          className="cosmic-wave-decor"
          viewBox="0 0 900 120"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="stageWaveA" x1="35%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="rgba(54,217,255,0)" />
              <stop offset="45%" stopColor="rgba(168,85,247,0.48)" />
              <stop offset="75%" stopColor="rgba(217,70,239,0.52)" />
              <stop offset="100%" stopColor="rgba(56,189,248,0.44)" />
            </linearGradient>
            <linearGradient id="stageWaveB" x1="40%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="rgba(56,189,248,0)" />
              <stop offset="55%" stopColor="rgba(56,189,248,0.82)" />
              <stop offset="85%" stopColor="rgba(232,121,249,0.85)" />
              <stop offset="100%" stopColor="rgba(192,132,252,0.75)" />
            </linearGradient>
            <filter id="waveGlow" x="-10%" y="-30%" width="120%" height="160%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <path
            d="M410 112 C515 72, 605 114, 700 54 C775 8, 835 92, 900 56 L900 120 L410 120 Z"
            fill="url(#stageWaveA)"
            opacity="0.72"
          />
          <path
            d="M430 108 C535 68, 625 110, 715 48 C788 4, 845 86, 900 48"
            fill="none"
            stroke="url(#stageWaveB)"
            strokeWidth="2.4"
            filter="url(#waveGlow)"
          />
          <path
            d="M475 114 C585 84, 665 116, 755 62 C820 26, 862 82, 900 66"
            fill="none"
            stroke="rgba(232,121,249,0.72)"
            strokeWidth="1.5"
          />
          <circle cx="678" cy="48" r="1.4" fill="#E0F2FE" opacity="0.85" />
          <circle cx="742" cy="36" r="1.2" fill="#F0ABFC" opacity="0.9" />
          <circle cx="812" cy="58" r="1.5" fill="#67E8F9" opacity="0.85" />
          <circle cx="854" cy="42" r="1.1" fill="#F8FAFC" opacity="0.75" />
        </svg>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <span className="cue-label">Stage Plot</span>
          <span className="cosmic-slash-ticks" aria-hidden="true">
            ///
          </span>
          <VerdictChip overall={effectiveOverall} hypothetical={Boolean(hypotheticalVerdict)} />
          <button
            type="button"
            className={`btn btn-teal-pill ${plotMode === '3d' ? 'btn-primary' : ''}`}
            onClick={() => setPlotMode(plotMode === '3d' ? '2d' : '3d')}
            aria-pressed={plotMode === '2d'}
          >
            <Layers size={14} aria-hidden="true" />
            {plotMode === '3d' ? 'Switch to 2D Plot' : 'Switch to 3D Stage'}
          </button>
          <button
            type="button"
            className={`btn btn-violet-pill ${highlightPathToGo ? 'btn-primary' : ''}`}
            onClick={() => setHighlightPathToGo(!highlightPathToGo)}
            aria-pressed={highlightPathToGo}
          >
            <RouteIcon size={14} aria-hidden="true" />
            Highlight Path to Go ({workspace.pathToGo.length})
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <label className="sr-only" htmlFor="stage-search">
            Search stage nodes
          </label>
          <div style={{ position: 'relative' }}>
            <Search
              size={14}
              aria-hidden="true"
              style={{ position: 'absolute', left: 10, top: 9, color: 'var(--text-300)' }}
            />
            <input
              id="stage-search"
              type="search"
              placeholder="Filter nodes..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                paddingInlineStart: '30px',
                paddingInlineEnd: '10px',
                paddingBlock: '6px',
                borderRadius: '10px',
                border: '1px solid rgba(150,185,235,0.2)',
                backgroundColor: 'var(--ink-900)',
                color: 'var(--text-100)',
                fontSize: '13px',
              }}
            />
          </div>

          <select
            aria-label="Filter node type"
            value={filterKind}
            onChange={(e) => setFilterKind(e.target.value)}
            style={{
              padding: '6px 10px',
              borderRadius: '10px',
              border: '1px solid rgba(150,185,235,0.2)',
              backgroundColor: 'var(--ink-900)',
              color: 'var(--text-100)',
              fontSize: '13px',
            }}
          >
            <option value="ALL">All layers</option>
            <option value="CLAIM">Claims</option>
            <option value="AUDIENCE_SEAT">Audience seats</option>
            <option value="GHOST">Ghost gaps</option>
            <option value="WORK_ITEM">Work items</option>
            <option value="PAGE">Pages</option>
            <option value="PERSON">People</option>
          </select>

          <button
            type="button"
            className="btn-aurora-pill"
            style={{ paddingBlock: '6.5px', paddingInline: '18px', fontSize: '12.5px' }}
            onClick={() => {
              setTransitionCue('SWEEP');
              void runAction('Running rehearsals...', () =>
                callResolver('runRehearsals', { scenarioId: workspace.scenario.id }),
              ).then(() => setTransitionCue('NONE'));
            }}
          >
            <Play size={13} aria-hidden="true" /> Run Rehearsals
          </button>
        </div>
      </div>

      <div className="grid-12" style={{ alignItems: 'stretch' }}>
        <div
          style={{
            gridColumn: 'span 8',
            minBlockSize: '460px',
            position: 'relative',
            overflow: 'hidden',
            padding: 0,
            borderColor: 'rgba(112, 168, 255, 0.54)',
            boxShadow:
              '0 0 30px rgba(56, 189, 248, 0.14), 0 0 46px rgba(139, 92, 246, 0.14), inset 0 1px 0 rgba(255, 255, 255, 0.14)',
          }}
          className="surface-card stage-canvas-card"
        >
          {plotMode === '3d' ? (
            <div style={{ position: 'relative', inlineSize: '100%', blockSize: '100%' }}>
              <Suspense fallback={<SkeletonPanel lines={5} />}>
                <StageCanvas
                  graph={graph}
                  verdictOverall={effectiveOverall}
                  qualityTier={qualityTier}
                  selectedNodeId={selectedNodeId}
                  highlightPathToGo={highlightPathToGo}
                  transitionCue={transitionCue}
                  cameraPreset={cameraPreset}
                  cameraPresetNonce={cameraPresetNonce}
                  autoOrbit={autoOrbit}
                  onSelectNode={(n) => setSelectedNodeId(n?.id ?? null)}
                />
              </Suspense>

              {/* Bottom-left Camera & Auto-Orbit HUD */}
              <div
                className="stage-hud-bar"
                role="toolbar"
                aria-label="3D Stage Camera Controls"
                style={{
                  position: 'absolute',
                  insetBlockEnd: '12px',
                  insetInlineStart: '12px',
                  zIndex: 8,
                  flexWrap: 'wrap',
                }}
              >
                {(
                  [
                    ['THREE_QUARTER', '3/4 Stage', Briefcase],
                    ['FRONT_HOUSE', 'House', Home],
                    ['TOP_PLOT', 'Top', Layers],
                    ['DAIS_CLOSE', 'Dais', LayoutGrid],
                  ] as const
                ).map(([preset, label, Icon], idx) => (
                  <React.Fragment key={preset}>
                    <button
                      type="button"
                      className={`stage-hud-btn ${cameraPreset === preset ? 'is-active' : ''}`}
                      onClick={() => selectPreset(preset)}
                      aria-pressed={cameraPreset === preset}
                    >
                      <Icon size={12} aria-hidden="true" />
                      {label}
                    </button>
                    {idx === 0 && <span className="stage-hud-sep" aria-hidden="true" />}
                  </React.Fragment>
                ))}
                <button
                  type="button"
                  className={`stage-hud-btn ${autoOrbit ? 'is-active' : ''}`}
                  onClick={() => setAutoOrbit(!autoOrbit)}
                  aria-pressed={autoOrbit}
                >
                  <RotateCw size={12} aria-hidden="true" />
                  Orbit
                </button>
                <button
                  type="button"
                  className={`stage-hud-btn ${transitionCue === 'SWEEP' ? 'is-active' : ''}`}
                  onClick={() => setTransitionCue(transitionCue === 'SWEEP' ? 'NONE' : 'SWEEP')}
                  aria-pressed={transitionCue === 'SWEEP'}
                >
                  <Sparkles size={12} aria-hidden="true" />
                  Sweep
                </button>
              </div>

              {/* Top-right Interactive Layer Legend Capsule */}
              <div
                role="group"
                aria-label="Filter stage by node kind"
                className="stage-legend-bar"
                style={{
                  position: 'absolute',
                  insetBlockStart: '12px',
                  insetInlineEnd: '12px',
                  zIndex: 8,
                }}
              >
                {(
                  [
                    ['ALL', 'Core', CircleDot],
                    ['CLAIM', 'Claim', Diamond],
                    ['WORK_ITEM', 'Work', Layers],
                    ['PAGE', 'Page', FileText],
                    ['AUDIENCE_SEAT', 'Seat', Circle],
                    ['GHOST', 'Gap', AlertTriangle],
                  ] as const
                ).map(([kind, label, Icon], idx) => {
                  const isActive = filterKind === kind;
                  return (
                    <React.Fragment key={kind}>
                      <button
                        type="button"
                        className={`stage-legend-btn ${isActive ? 'is-active' : ''}`}
                        onClick={() =>
                          setFilterKind(kind === 'ALL' ? 'ALL' : isActive ? 'ALL' : kind)
                        }
                        aria-pressed={isActive}
                      >
                        <Icon size={11} aria-hidden="true" />
                        <span>{label}</span>
                      </button>
                      {idx < 5 && (
                        <span
                          aria-hidden="true"
                          style={{ color: 'var(--text-500)', fontSize: '9px' }}
                        >
                          ·
                        </span>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          ) : (
            <Plot2D
              graph={graph}
              selectedNodeId={selectedNodeId}
              highlightPathToGo={highlightPathToGo}
              onSelectNode={(n) => setSelectedNodeId(n.id)}
            />
          )}
        </div>

        <aside
          className="surface-card cosmic-card-wave"
          style={{
            gridColumn: 'span 4',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            borderColor: 'rgba(139, 92, 246, 0.44)',
          }}
          aria-label="Stage Inspector"
        >
          <svg
            aria-hidden="true"
            className="cosmic-wave-decor"
            viewBox="0 0 360 420"
            preserveAspectRatio="none"
          >
            <defs>
              <radialGradient id="inspGlow" cx="85%" cy="18%" r="48%">
                <stop offset="0%" stopColor="rgba(168,85,247,0.34)" />
                <stop offset="55%" stopColor="rgba(54,217,255,0.14)" />
                <stop offset="100%" stopColor="rgba(8,11,24,0)" />
              </radialGradient>
            </defs>
            <rect width="360" height="420" fill="url(#inspGlow)" />
            <path
              d="M170 420 C235 375, 295 398, 360 335"
              fill="none"
              stroke="rgba(167,139,250,0.42)"
              strokeWidth="1.5"
            />
          </svg>
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              insetBlockStart: '18px',
              insetInlineEnd: '18px',
              pointerEvents: 'none',
              zIndex: 1,
              color: '#C084FC',
              opacity: 0.72,
              filter: 'drop-shadow(0 0 12px rgba(192, 132, 252, 0.75))',
            }}
          >
            <Rocket size={28} strokeWidth={1.6} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div className="cue-label">Inspector</div>
            <span className="cosmic-slash-ticks" aria-hidden="true">
              ///
            </span>
          </div>
          {selectedNode ? (
            <>
              <div
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <span className="mono-id" style={{ color: 'var(--accent-cyan)' }}>
                  {selectedNode.kind}
                </span>
                <button type="button" className="btn" onClick={() => setSelectedNodeId(null)}>
                  Reset
                </button>
              </div>
              <h3 style={{ margin: 0, fontSize: '18px' }}>{selectedNode.label}</h3>
              <p style={{ margin: 0, color: 'var(--text-300)', fontSize: '13px' }}>
                {selectedNode.detail}
              </p>
              <div className="mono-id" style={{ fontSize: '12px', color: 'var(--text-300)' }}>
                Provenance: {selectedNode.provenance ?? 'APP'}
                {selectedNode.pathStepNumber
                  ? ` · Path to Go step #${selectedNode.pathStepNumber}`
                  : ''}
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
                {selectedNode.kind === 'CLAIM' && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setRoute('truth')}
                  >
                    Inspect Claim
                  </button>
                )}
                {(selectedNode.kind === 'AUDIENCE_SEAT' || selectedNode.kind === 'GHOST') && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setRoute('replay')}
                  >
                    Open Rehearsal Replay
                  </button>
                )}
                {selectedNode.kind === 'PERSON' && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setRoute('continuity')}
                  >
                    Open Continuity
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <h3 style={{ margin: 0, fontSize: '18px' }}>{workspace.scenario.title}</h3>
              <p style={{ margin: 0, color: 'var(--text-300)', fontSize: '13px' }}>
                Select any node on the Stage or in the 2D Plot to inspect verified evidence,
                provenance, and missing context.
              </p>
              <div
                style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '8px' }}
              >
                <div
                  className="tabular-data stage-stagger"
                  style={{ display: 'flex', alignItems: 'center', gap: '9px' }}
                >
                  <CheckCircle2
                    size={15}
                    aria-hidden="true"
                    style={{ color: '#48D9A0', flexShrink: 0 }}
                  />
                  <span>
                    Truth: {countClaims} of {workspace.verdict.counts.claimsTotal} claims holding
                  </span>
                </div>
                <div
                  className="tabular-data stage-stagger"
                  style={{ display: 'flex', alignItems: 'center', gap: '9px' }}
                >
                  <AlertTriangle
                    size={15}
                    aria-hidden="true"
                    style={{ color: '#FFB547', flexShrink: 0 }}
                  />
                  <span>
                    Reach: {countReach} of {workspace.verdict.counts.criticalRehearsalsTotal}{' '}
                    critical rehearsals passed
                  </span>
                </div>
                <div
                  className="tabular-data stage-stagger"
                  style={{ display: 'flex', alignItems: 'center', gap: '9px' }}
                >
                  <RefreshCw
                    size={15}
                    aria-hidden="true"
                    style={{ color: '#FFB547', flexShrink: 0 }}
                  />
                  <span>
                    Continuity: {countCont} of {workspace.verdict.counts.singlePointsTotal}{' '}
                    footprint covered
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="btn-aurora-pill"
                style={{ marginTop: 'auto', inlineSize: '100%' }}
                onClick={() => setRoute('verdict')}
              >
                <Eye size={14} aria-hidden="true" /> Open Verdict & Path to Go »
              </button>
            </>
          )}
        </aside>
      </div>

      <div
        className="surface-card"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
        }}
      >
        <div>
          <div className="cue-label">
            Readiness Runway · {formatCountdownDays(workspace.scenario.targetDate)}
          </div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '6px' }}>
            {workspace.runwaySchedule.length === 0 ? (
              <span style={{ fontSize: '13px', color: 'var(--text-300)' }}>
                No target date configured
              </span>
            ) : (
              workspace.runwaySchedule.map((cp) => {
                const snap = workspace.runwayCheckpoints.find(
                  (r) => r.tMinusDays === cp.tMinusDays,
                );
                return (
                  <div
                    key={cp.tMinusDays}
                    title={
                      snap?.changedSinceLast.join(' | ') ??
                      `Scheduled for ${formatDateShort(cp.scheduledFor)}`
                    }
                    style={{
                      padding: '6px 10px',
                      borderRadius: '10px',
                      border: '1px solid rgba(150,185,235,0.16)',
                      backgroundColor: 'var(--ink-900)',
                      fontSize: '12px',
                    }}
                  >
                    <span className="mono-id">T-{cp.tMinusDays}</span>{' '}
                    <span style={{ color: 'var(--text-300)' }}>
                      {snap?.verdictSnapshot
                        ? `${snap.verdictSnapshot.overall} (${snap.verdictSnapshot.plainLabel})`
                        : `Scheduled ${formatDateShort(cp.scheduledFor)}`}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
        <button
          type="button"
          className="btn"
          onClick={() =>
            void runAction('Checking runway...', () =>
              callResolver('runRunwayCheck', { scenarioId: workspace.scenario.id }),
            )
          }
        >
          Run Due Checkpoints
        </button>
      </div>

      <CosmicTelemetryDock
        progressTitle="Critical Rehearsals"
        progressValue={`${workspace.verdict.counts.criticalRehearsalsPassed} / ${workspace.verdict.counts.criticalRehearsalsTotal}`}
        progressRatio={
          workspace.verdict.counts.criticalRehearsalsTotal > 0
            ? workspace.verdict.counts.criticalRehearsalsPassed /
              workspace.verdict.counts.criticalRehearsalsTotal
            : 0
        }
        scenariosCount={bootstrap?.scenarios.length ?? 0}
        scenariosTag={workspace.scenario.kind}
        risksCount={workspace.consequences.length}
        risksTag={STRINGS.verdictLabels[effectiveOverall]}
        risksState={effectiveOverall}
        axisState={workspace.verdict.axes.truth.state}
        axisLabel={workspace.verdict.axes.truth.state}
        lastRunText={formatDateShort(workspace.verdict.computedAt)}
        ctaLabel="Run Rehearsals"
        onCta={() => {
          setTransitionCue('SWEEP');
          void runAction('Running rehearsals...', () =>
            callResolver('runRehearsals', { scenarioId: workspace.scenario.id }),
          ).then(() => setTransitionCue('NONE'));
        }}
      />
    </div>
  );
};
