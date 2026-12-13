import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Code2 } from 'lucide-react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { callResolver } from '../api/bridgeClient';
import { STRINGS } from '../i18n/en';
import { useAppStore } from '../state/useAppStore';
import { SkeletonPanel } from '../components/BackstagePrimitives';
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
      position: [-2.2, 1.3, -2.2],
      detail: 'Illustrative drift',
      onPathToGo: true,
    },
    {
      id: 'c2',
      label: 'Release approval',
      kind: 'CLAIM',
      state: 'HOLD',
      position: [2.2, 1.3, -2.2],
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
      position: [0, 0.35, 8.8],
      detail: 'Illustrative gap',
      onPathToGo: true,
    },
    {
      id: 's3',
      label: 'Sales Ops',
      kind: 'AUDIENCE_SEAT',
      state: 'PASS',
      position: [3.5, 0.35, 7.6],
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
  const { setRoute, bootstrap, plotMode, workspace } = useAppStore();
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
          const idx = Math.min(5, Math.floor(self.progress * 6));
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
        backgroundColor: 'var(--ink-950)',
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
          padding: '12px 16px',
          background: 'rgba(5,7,12,0.8)',
          backdropFilter: 'blur(12px)',
          borderBottom: '1px solid rgba(150,185,235,0.12)',
        }}
      >
        <span className="cue-label">
          {workspace ? 'Live scenario metric available' : STRINGS.story.illustrativeLabel}
        </span>
        <button type="button" className="btn" onClick={() => void finishStory()}>
          {STRINGS.story.skipToStage}
        </button>
      </div>

      {/* Pinned Background Stage or SVG Fallback */}
      <div
        style={{
          position: 'sticky',
          top: '56px',
          blockSize: 'min(480px, calc(100vh - 200px))',
          minBlockSize: '340px',
          marginInline: '16px',
          marginBlockStart: '12px',
          borderRadius: '14px',
          overflow: 'hidden',
          border: '1px solid rgba(150,185,235,0.14)',
          backgroundColor: '#05070C',
        }}
      >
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
          marginBlockStart: reducedMotion ? '12px' : '-205px',
          padding: '0 24px 64px 24px',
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
                maxInlineSize: '435px',
                padding: '18px 22px',
                pointerEvents: 'auto',
              }}
            >
              <div className="cue-label" style={{ color: '#CBD5E1' }}>
                {ch.cue} &nbsp;/&nbsp; {STRINGS.story.illustrativeLabel}
              </div>
              <h2
                className="display-l"
                style={{ marginBlockStart: '6px', fontSize: 'clamp(28px, 3.3vw, 48px)' }}
              >
                {ch.prefix}
                <em className="story-cue-em">{ch.italic}</em>
                {ch.suffix}
              </h2>
              <p
                className="measure-readable"
                style={{
                  marginBlockStart: '12px',
                  color: '#D5E0F0',
                  lineHeight: 1.55,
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
            className="overlay-glass"
            style={{ maxInlineSize: '600px', padding: '28px', pointerEvents: 'auto' }}
          >
            <div className="cue-label">Curtain Up</div>
            <h2 className="display-xl" style={{ marginBlockStart: '8px' }}>
              {STRINGS.story.finalCard.prefix}
              <em>{STRINGS.story.finalCard.italic}</em>
            </h2>
            <div style={{ marginBlockStart: '20px' }}>
              <button type="button" className="btn btn-primary" onClick={() => void finishStory()}>
                {STRINGS.story.openStage}
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
