import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Code2, FastForward, Layers, RotateCcw, Sparkles } from 'lucide-react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { callResolver } from '../api/bridgeClient';
import { STRINGS } from '../i18n/en';
import { useAppStore } from '../state/useAppStore';
import {
  CosmicTelemetryDock,
  SkeletonPanel,
  formatDateShort,
} from '../components/BackstagePrimitives';
import type { StageGraph } from '../three/layout';
import type { SignatureTransitionKind } from '../three/StageCanvas';

if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
  gsap.registerPlugin(ScrollTrigger);
}

const StageCanvas = lazy(() => import('../three/StageCanvas'));

const ILLUSTRATIVE_GRAPH: StageGraph = {
  nodes: [
    {
      id: 'core',
      label: 'Illustrative Launch',
      kind: 'CORE',
      state: 'HOLD',
      position: [0, 0.85, 0],
      detail: 'Illustrative sample',
      onPathToGo: false,
    },
    {
      id: 'c1',
      label: 'API v3 assumption',
      kind: 'CLAIM',
      state: 'REVIEW',
      position: [-2.6, 1.2, -1.0],
      detail: 'Illustrative drift',
      onPathToGo: true,
    },
    {
      id: 'c2',
      label: 'Release approval',
      kind: 'CLAIM',
      state: 'HOLD',
      position: [3.2, 1.75, -2.6],
      detail: 'Illustrative approval',
      onPathToGo: true,
    },
    {
      id: 's1',
      label: 'Support FAQ',
      kind: 'AUDIENCE_SEAT',
      state: 'HOLD',
      position: [-3.5, 0.35, 7.6],
      detail: 'Illustrative gap',
      onPathToGo: true,
    },
    {
      id: 's2',
      label: 'On-call Runbook',
      kind: 'AUDIENCE_SEAT',
      state: 'HOLD',
      position: [1.9, 0.35, 8.6],
      detail: 'Illustrative gap',
      onPathToGo: true,
    },
    {
      id: 's3',
      label: 'Sales Ops',
      kind: 'AUDIENCE_SEAT',
      state: 'PASS',
      position: [5.1, 0.35, 7.1],
      detail: 'Illustrative pass',
      onPathToGo: false,
    },
    {
      id: 'g1',
      label: 'Missing: Countries',
      kind: 'GHOST',
      state: 'GHOST',
      position: [-2.8, 1.4, 6.2],
      detail: 'Ghost gap',
      onPathToGo: true,
    },
  ],
  edges: [
    {
      id: 'e1',
      fromId: 'core',
      toId: 'c1',
      provenance: 'APP',
      label: 'claim',
      brokenAdjacent: false,
      dashed: false,
    },
    {
      id: 'e2',
      fromId: 'core',
      toId: 'c2',
      provenance: 'APP',
      label: 'claim',
      brokenAdjacent: true,
      dashed: false,
    },
    {
      id: 'e3',
      fromId: 'core',
      toId: 's1',
      provenance: 'APP',
      label: 'audience',
      brokenAdjacent: true,
      dashed: false,
    },
    {
      id: 'e4',
      fromId: 'core',
      toId: 's2',
      provenance: 'APP',
      label: 'audience',
      brokenAdjacent: true,
      dashed: false,
    },
    {
      id: 'e5',
      fromId: 'core',
      toId: 's3',
      provenance: 'APP',
      label: 'audience',
      brokenAdjacent: false,
      dashed: false,
    },
    {
      id: 'e6',
      fromId: 's1',
      toId: 'g1',
      provenance: 'APP',
      label: 'missing',
      brokenAdjacent: true,
      dashed: true,
    },
  ],
};

export const StoryModeScreen: React.FC = () => {
  const { setRoute, bootstrap, plotMode, setPlotMode, workspace } = useAppStore();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [chapterIdx, setChapterIdx] = useState(0);
  const [scrollProgress, setScrollProgress] = useState(0);

  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const webglReady =
    plotMode === '3d' && !reducedMotion && bootstrap?.settings.qualityTier !== 'Static';

  useEffect(() => {
    const scroller = scrollContainerRef.current;
    if (!scroller || reducedMotion) return;

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        scroller,
        trigger: '.story-track',
        start: 'top top',
        end: 'bottom bottom',
        scrub: true,
        onUpdate: (self) => {
          setScrollProgress(self.progress);
          const idx = Math.min(5, Math.round(self.progress * 5));
          setChapterIdx(idx);
        },
      });
    }, scroller);

    return () => ctx.revert();
  }, [reducedMotion]);

  const finishStory = async () => {
    setRoute('stage');
    if (bootstrap) {
      try {
        await callResolver('saveSettings', {
          ...bootstrap.settings,
          storyModeCompleted: true,
        });
      } catch {
        // Optional outside host
      }
    }
  };

  const chapterStates: Array<{
    overall: 'INSUFFICIENT_EVIDENCE' | 'REVIEW' | 'HOLD' | 'GO';
    cue: SignatureTransitionKind;
  }> = useMemo(
    () => [
      { overall: 'INSUFFICIENT_EVIDENCE', cue: 'NONE' },
      { overall: 'REVIEW', cue: 'CRACK' },
      { overall: 'HOLD', cue: 'NONE' },
      { overall: 'HOLD', cue: 'SWEEP' },
      { overall: 'REVIEW', cue: 'MATERIALISE' },
      { overall: 'GO', cue: 'LIGHTS_UP' },
    ],
    [],
  );

  const currentVisual = chapterStates[chapterIdx] ?? chapterStates[0]!;
  const realMetric = workspace
    ? `${workspace.verdict.counts.claimsHolding} of ${workspace.verdict.counts.claimsTotal} claims holding · ${workspace.verdict.counts.criticalRehearsalsPassed} of ${workspace.verdict.counts.criticalRehearsalsTotal} critical rehearsals passed`
    : null;

  return (
    <div
      ref={scrollContainerRef}
      style={{
        blockSize: '100%',
        overflowY: 'auto',
        position: 'relative',
        backgroundColor: 'rgba(5, 7, 16, 0.42)',
        borderRadius: '14px',
      }}
      aria-label="Story Mode Narrative"
    >
      {/* Top Pinned Controls */}
      <div
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 10,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '10px 16px',
          background: 'rgba(5, 8, 20, 0.48)',
          backdropFilter: 'blur(14px)',
          borderBottom: '1px solid rgba(130, 175, 240, 0.14)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <span className="cue-label" style={{ color: '#CBD5E1' }}>
            {workspace ? 'Live scenario metric available' : STRINGS.story.illustrativeLabel}
          </span>
          <span className="cosmic-slash-ticks" aria-hidden="true">
            /////
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            className="cosmic-pill-btn cosmic-pill-violet"
            onClick={() => void finishStory()}
          >
            <FastForward size={13} aria-hidden="true" />
            <span>{STRINGS.story.skipToStage}</span>
          </button>
          <button
            type="button"
            className="cosmic-icon-btn"
            aria-label={
              plotMode === '3d' ? 'Switch Story Stage to 2D Plot' : 'Switch Story Stage to 3D View'
            }
            aria-pressed={plotMode === '2d'}
            onClick={() => setPlotMode(plotMode === '3d' ? '2d' : '3d')}
          >
            <Layers size={13} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="cosmic-icon-btn"
            aria-label="Advance to next story chapter"
            onClick={() => {
              const next = (chapterIdx + 1) % STRINGS.story.chapters.length;
              setChapterIdx(next);
              const sections = scrollContainerRef.current?.querySelectorAll('.story-track section');
              sections?.[next]?.scrollIntoView({
                behavior: reducedMotion ? 'auto' : 'smooth',
                block: 'center',
              });
            }}
          >
            <Sparkles size={13} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="cosmic-icon-btn"
            aria-label="Reset story to Cue 01"
            onClick={() => {
              setChapterIdx(0);
              scrollContainerRef.current?.scrollTo({
                top: 0,
                behavior: reducedMotion ? 'auto' : 'smooth',
              });
            }}
          >
            <RotateCcw size={13} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Pinned Background Stage or SVG Fallback */}
      <div className="cosmic-viewport-frame">
        <div className="story-progress-rail" aria-hidden="true">
          <div
            className="story-progress-fill"
            style={{ transform: `scaleX(${Math.max(0.06, scrollProgress)})` }}
          />
        </div>
        {webglReady ? (
          <Suspense fallback={<SkeletonPanel lines={5} />}>
            <StageCanvas
              graph={ILLUSTRATIVE_GRAPH}
              verdictOverall={currentVisual.overall}
              qualityTier={bootstrap?.settings.qualityTier ?? 'Balanced'}
              selectedNodeId={null}
              highlightPathToGo={chapterIdx >= 3}
              transitionCue={currentVisual.cue}
              storyProgress={scrollProgress}
              onSelectNode={() => undefined}
            />
          </Suspense>
        ) : (
          <svg
            viewBox="0 0 800 320"
            role="img"
            aria-label="Story Mode illustrative timeline diagram"
            style={{ inlineSize: '100%', blockSize: '100%', backgroundColor: '#05070C' }}
          >
            {STRINGS.story.chapters.map((ch, idx) => {
              const active = idx === chapterIdx;
              const cx = 80 + idx * 128;
              return (
                <g key={ch.cue} transform={`translate(${cx}, 160)`}>
                  <circle
                    r={active ? 28 : 16}
                    fill={idx === 5 ? '#48D9A0' : idx >= 2 && idx <= 3 ? '#FF5364' : '#36D9FF'}
                    fillOpacity={active ? 0.85 : 0.25}
                  />
                  <text
                    y={48}
                    textAnchor="middle"
                    fill="#A8B4C6"
                    fontSize="11"
                    fontFamily="monospace"
                  >
                    {ch.cue}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
      </div>

      {/* Scroll Chapters */}
      <div
        className="story-track"
        style={{
          position: 'relative',
          zIndex: 6,
          marginBlockStart: reducedMotion ? '12px' : '-236px',
          padding: '0 24px 42px 24px',
          pointerEvents: 'none',
        }}
      >
        {STRINGS.story.chapters.map((ch, idx) => (
          <section
            key={ch.cue}
            style={{
              minBlockSize: reducedMotion ? 'auto' : '54vh',
              paddingBlockStart: idx === 0 ? '0px' : '24px',
              paddingBlockEnd: '28px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'flex-start',
              opacity: reducedMotion || idx === chapterIdx ? 1 : 0.72,
              transition: 'opacity var(--dur-320) var(--ease-out)',
            }}
            onMouseEnter={() => {
              if (reducedMotion) setChapterIdx(idx);
            }}
          >
            <div
              className="story-cue-card"
              style={{
                maxInlineSize: '430px',
                padding: '14px 18px',
                pointerEvents: 'auto',
              }}
            >
              <div className="cue-label" style={{ color: '#CBD5E1' }}>
                {ch.cue} &nbsp;/&nbsp; {STRINGS.story.illustrativeLabel}
              </div>
              <h2
                className="display-l"
                style={{ marginBlockStart: '4px', fontSize: 'clamp(22px, 2.5vw, 40px)' }}
              >
                {ch.prefix}
                <em className="story-cue-em">{ch.italic}</em>
                {ch.suffix}
              </h2>
              <p
                className="measure-readable"
                style={{
                  marginBlockStart: '7px',
                  color: '#D5E0F0',
                  fontSize: '13.5px',
                  lineHeight: 1.45,
                }}
              >
                {ch.body}{' '}
                <span className="story-cue-tag">
                  <Code2 size={11} aria-hidden="true" />
                  {ch.tag}
                </span>
              </p>
              {realMetric && idx === 3 && (
                <div
                  className="mono-id"
                  style={{ color: 'var(--accent-cyan)', marginBlockStart: '8px' }}
                >
                  Live site snapshot: {realMetric}
                </div>
              )}
              {reducedMotion && (
                <button
                  type="button"
                  className="btn"
                  style={{ marginBlockStart: '10px' }}
                  onClick={() => setChapterIdx(idx)}
                >
                  Focus {ch.cue}
                </button>
              )}
            </div>
          </section>
        ))}

        {/* Final Card */}
        <section style={{ paddingBlock: '40px' }}>
          <div
            className="story-cue-card"
            style={{ maxInlineSize: '600px', padding: '28px', pointerEvents: 'auto' }}
          >
            <div className="cue-label">Curtain Up</div>
            <h2 className="display-xl" style={{ marginBlockStart: '8px' }}>
              {STRINGS.story.finalCard.prefix}
              <em className="story-cue-em">{STRINGS.story.finalCard.italic}</em>
            </h2>
            <div style={{ marginBlockStart: '20px' }}>
              <button
                type="button"
                className="btn-aurora-primary"
                onClick={() => void finishStory()}
              >
                {STRINGS.story.openStage}
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Bottom Sticky Real-Telemetry Dock */}
      <div
        style={{
          position: 'sticky',
          bottom: 0,
          zIndex: 12,
          padding: '8px 16px 12px',
          background: 'linear-gradient(180deg, transparent, rgba(5, 7, 14, 0.94) 24%)',
        }}
      >
        <CosmicTelemetryDock
          progressTitle="Story Cue"
          progressValue={`${chapterIdx + 1} / ${STRINGS.story.chapters.length}`}
          progressRatio={(chapterIdx + 1) / STRINGS.story.chapters.length}
          scenariosCount={bootstrap?.scenarios.length ?? 0}
          scenariosTag={
            workspace?.scenario.kind === 'DECISION_CHANGE'
              ? 'DECISION'
              : (workspace?.scenario.kind ?? 'Empty')
          }
          risksCount={workspace?.consequences.length ?? 0}
          risksTag={workspace ? STRINGS.verdictLabels[workspace.verdict.overall] : 'Unset'}
          risksState={workspace?.verdict.overall ?? 'NOT_ASSESSED'}
          axisState={workspace?.verdict.axes.truth.state ?? 'NOT_ASSESSED'}
          axisLabel={workspace ? workspace.verdict.axes.truth.state : 'Unset'}
          lastRunText={workspace ? formatDateShort(workspace.verdict.computedAt) : 'Not run yet'}
          ctaLabel={STRINGS.story.openStage}
          onCta={() => void finishStory()}
        />
      </div>
    </div>
  );
};
