import React from 'react';
import DOMPurify from 'dompurify';
import {
  Activity,
  AlertTriangle,
  Box,
  CheckCircle2,
  CircleDashed,
  Clock,
  Database,
  Layers,
  OctagonAlert,
  Rocket,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { CapabilityState, SourceRef, VerdictOverall, Waiver } from '../api/types';
import { STRINGS } from '../i18n/en';

export function stateColorVar(
  state: VerdictOverall | 'PASS' | 'REVIEW' | 'HOLD' | 'NOT_ASSESSED',
): string {
  switch (state) {
    case 'GO':
    case 'PASS':
      return 'var(--state-go)';
    case 'REVIEW':
      return 'var(--state-review)';
    case 'HOLD':
      return 'var(--state-hold)';
    default:
      return 'var(--state-insufficient)';
  }
}

export function VerdictIcon({
  state,
  size = 14,
}: {
  state: VerdictOverall | 'PASS' | 'REVIEW' | 'HOLD' | 'NOT_ASSESSED';
  size?: number;
}) {
  switch (state) {
    case 'GO':
    case 'PASS':
      return <CheckCircle2 size={size} aria-hidden="true" style={{ color: 'var(--state-go)' }} />;
    case 'REVIEW':
      return (
        <AlertTriangle size={size} aria-hidden="true" style={{ color: 'var(--state-review)' }} />
      );
    case 'HOLD':
      return <OctagonAlert size={size} aria-hidden="true" style={{ color: 'var(--state-hold)' }} />;
    default:
      return (
        <CircleDashed
          size={size}
          aria-hidden="true"
          style={{ color: 'var(--state-insufficient)' }}
        />
      );
  }
}

export function VerdictChip({
  overall,
  waiver,
  hypothetical,
}: {
  overall: VerdictOverall;
  waiver?: Waiver;
  hypothetical?: boolean;
}) {
  const label = STRINGS.verdictLabels[overall];
  const color = stateColorVar(overall);
  const className = hypothetical
    ? 'hypothetical-surface'
    : waiver
      ? 'waived-surface'
      : 'surface-card';

  return (
    <span
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '8px',
        paddingInline: '10px',
        paddingBlock: '4px',
        borderRadius: '10px',
        borderColor: hypothetical ? 'var(--accent-cyan)' : color,
      }}
    >
      <VerdictIcon state={overall} />
      <span className="mono-id" style={{ fontWeight: 600 }}>
        {overall}
      </span>
      <span style={{ fontSize: '12px', color: 'var(--text-300)' }}>
        {label}
        {waiver ? ` · waived until ${formatDateShort(waiver.expiresAt)}` : ''}
        {hypothetical ? ' · Hypothetical' : ''}
      </span>
    </span>
  );
}

export function CosmicShellBackdrop() {
  return (
    <div className="cosmic-shell-backdrop" aria-hidden="true">
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <radialGradient id="nebulaMagenta" cx="14%" cy="10%" r="48%">
            <stop offset="0%" stopColor="#C084FC" stopOpacity="0.88" />
            <stop offset="38%" stopColor="#6D28D9" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#05070C" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="nebulaPeachCore" cx="22%" cy="18%" r="32%">
            <stop offset="0%" stopColor="#FB923C" stopOpacity="0.58" />
            <stop offset="50%" stopColor="#EC4899" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#05070C" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="nebulaCyanRight" cx="84%" cy="14%" r="46%">
            <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.68" />
            <stop offset="45%" stopColor="#1D4ED8" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#05070C" stopOpacity="0" />
          </radialGradient>
          <radialGradient
            id="cliffMoonGlow"
            cx="115"
            cy="740"
            r="180"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#FEF3C7" stopOpacity="0.95" />
            <stop offset="22%" stopColor="#E9D5FF" stopOpacity="0.82" />
            <stop offset="52%" stopColor="#A855F7" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#05070C" stopOpacity="0" />
          </radialGradient>
          <radialGradient
            id="cliffMoonDisc"
            cx="104"
            cy="740"
            r="56"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#FFFBEB" />
            <stop offset="55%" stopColor="#DDD6FE" />
            <stop offset="100%" stopColor="#7C3AED" />
          </radialGradient>
          <linearGradient
            id="cliffFrontGrad"
            x1="0"
            y1="680"
            x2="210"
            y2="900"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#1E1B4B" />
            <stop offset="55%" stopColor="#0B1020" />
            <stop offset="100%" stopColor="#03050A" />
          </linearGradient>
          <linearGradient
            id="cliffBackGrad"
            x1="0"
            y1="710"
            x2="260"
            y2="900"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#312E81" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#05070E" />
          </linearGradient>
          <linearGradient
            id="rightPeakGrad"
            x1="1260"
            y1="720"
            x2="1440"
            y2="900"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#1E3A8A" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#04060C" />
          </linearGradient>
        </defs>

        <rect width="1440" height="900" fill="#04060D" />
        <ellipse cx="220" cy="110" rx="640" ry="410" fill="url(#nebulaMagenta)" />
        <ellipse cx="340" cy="150" rx="460" ry="260" fill="url(#nebulaPeachCore)" />
        <ellipse cx="1180" cy="140" rx="620" ry="380" fill="url(#nebulaCyanRight)" />

        {/* Atmospheric top cosmic cloud wisps */}
        <path
          d="M-60 95 C140 20, 320 120, 560 44 C780 -20, 1020 96, 1480 28 L1480 0 L-60 0 Z"
          fill="rgba(167, 139, 250, 0.14)"
        />
        <path
          d="M-40 165 C180 95, 380 185, 680 90 C960 5, 1180 140, 1480 75 L1480 0 L-40 0 Z"
          fill="rgba(56, 189, 248, 0.08)"
        />

        {/* Procedural starfield along outer shell */}
        <g fill="#E2E8F0">
          <circle cx="88" cy="48" r="1.2" opacity="0.85" />
          <circle cx="194" cy="22" r="1.5" opacity="0.9" />
          <circle cx="298" cy="64" r="1.1" opacity="0.7" />
          <circle cx="442" cy="30" r="1.4" opacity="0.8" />
          <circle cx="628" cy="52" r="1.0" opacity="0.65" />
          <circle cx="774" cy="26" r="1.6" opacity="0.9" />
          <circle cx="912" cy="58" r="1.1" opacity="0.75" />
          <circle cx="1044" cy="34" r="1.5" opacity="0.85" />
          <circle cx="1165" cy="70" r="1.2" opacity="0.8" />
          <circle cx="1298" cy="28" r="1.4" opacity="0.9" />
          <circle cx="1396" cy="54" r="1.2" opacity="0.85" />
          <circle cx="46" cy="290" r="1.1" opacity="0.6" />
          <circle cx="158" cy="410" r="1.0" opacity="0.55" />
          <circle cx="38" cy="560" r="1.3" opacity="0.7" />
          <circle cx="176" cy="645" r="1.4" opacity="0.85" />
          <circle cx="1410" cy="360" r="1.1" opacity="0.65" />
          <circle cx="1420" cy="620" r="1.2" opacity="0.7" />
        </g>

        {/* Bottom-left cosmic moon halo & ringed orb */}
        <circle cx="115" cy="740" r="180" fill="url(#cliffMoonGlow)" />
        <circle cx="104" cy="740" r="52" fill="url(#cliffMoonDisc)" opacity="0.88" />
        <ellipse
          cx="104"
          cy="742"
          rx="96"
          ry="18"
          transform="rotate(-14 104 742)"
          stroke="rgba(216, 180, 254, 0.45)"
          strokeWidth="1.2"
        />

        {/* Far jagged mountains behind explorer ledge */}
        <path
          d="M-10 830 L40 770 L78 796 L124 738 L168 795 L215 768 L270 845 L290 905 L-10 905 Z"
          fill="url(#cliffBackGrad)"
        />

        {/* Craggy foreground basalt promontory cliff */}
        <path
          d="M-10 905 L-10 818 L34 795 L74 806 L112 782 L148 796 L154 810 L132 828 L175 846 L232 882 L255 905 Z"
          fill="url(#cliffFrontGrad)"
        />
        <path
          d="M34 795 L74 806 L112 782 L148 796"
          stroke="rgba(232, 121, 249, 0.72)"
          strokeWidth="1.5"
        />

        {/* Lone caped explorer silhouette gazing from cliff ledge toward the Stage */}
        <g transform="translate(88, 728)">
          {/* Wind-swept cloak cape */}
          <path
            d="M4 22 C-8 25, -22 33, -34 40 C-21 43, -9 44, 0 42 L2 52 L11 52 L10 28 Z"
            fill="#090B1A"
            stroke="rgba(216, 180, 254, 0.65)"
            strokeWidth="0.9"
          />
          {/* Silhouette figure + head */}
          <circle
            cx="8"
            cy="14"
            r="4.2"
            fill="#090B1A"
            stroke="rgba(253, 230, 138, 0.75)"
            strokeWidth="0.8"
          />
          <path
            d="M5 19 L12 19 L13 38 L15 55 L11 55 L9 41 L6 55 L2 55 L4 36 Z"
            fill="#070916"
            stroke="rgba(232, 121, 249, 0.55)"
            strokeWidth="0.7"
          />
        </g>

        {/* Bottom-right cosmic ridge silhouette */}
        <path
          d="M1220 905 L1285 835 L1342 855 L1395 790 L1450 820 L1450 905 Z"
          fill="url(#rightPeakGrad)"
        />
        <path
          d="M1285 835 L1342 855 L1395 790 L1450 820"
          stroke="rgba(56, 189, 248, 0.42)"
          strokeWidth="1.2"
        />
      </svg>
    </div>
  );
}

export function NavCliffSilhouette() {
  return (
    <div className="nav-cliff-art" aria-hidden="true">
      <svg
        width="100%"
        height="210"
        viewBox="0 0 226 210"
        preserveAspectRatio="xMinYMax slice"
        fill="none"
      >
        <defs>
          <radialGradient id="navMoonHalo" cx="116" cy="96" r="102" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF3C7" stopOpacity="0.96" />
            <stop offset="28%" stopColor="#E9D5FF" stopOpacity="0.72" />
            <stop offset="62%" stopColor="#9333EA" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#05070C" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="navMoonBody" cx="116" cy="96" r="46" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFBEB" />
            <stop offset="60%" stopColor="#D8B4FE" />
            <stop offset="100%" stopColor="#6D28D9" />
          </radialGradient>
          <linearGradient
            id="navRockFront"
            x1="0"
            y1="138"
            x2="210"
            y2="210"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#1E1B4B" />
            <stop offset="50%" stopColor="#0B1022" />
            <stop offset="100%" stopColor="#04060D" />
          </linearGradient>
        </defs>
        <circle cx="116" cy="96" r="102" fill="url(#navMoonHalo)" />
        <circle cx="116" cy="96" r="42" fill="url(#navMoonBody)" opacity="0.92" />
        <path
          d="M-8 168 L34 128 L70 144 L108 118 L152 152 L192 138 L234 176 V210 H-8 Z"
          fill="rgba(49, 46, 129, 0.55)"
        />
        <path
          d="M-8 210 V156 L36 144 L82 152 L116 138 L142 146 L124 164 L164 178 L216 210 Z"
          fill="url(#navRockFront)"
        />
        <path
          d="M36 144 L82 152 L116 138 L142 146"
          stroke="rgba(240, 171, 252, 0.85)"
          strokeWidth="1.5"
        />
        <g transform="translate(88, 92)">
          <path
            d="M4 18 C-10 22, -24 29, -36 36 C-22 39, -9 39, 1 37 L2 46 L11 46 L10 24 Z"
            fill="#070918"
            stroke="rgba(232, 121, 249, 0.78)"
            strokeWidth="1"
          />
          <circle
            cx="8"
            cy="10"
            r="4"
            fill="#070918"
            stroke="rgba(253, 230, 138, 0.85)"
            strokeWidth="0.9"
          />
          <path
            d="M5 15 L12 15 L13 33 L15 47 L11 47 L9 36 L6 47 L2 47 L4 32 Z"
            fill="#050712"
            stroke="rgba(216, 180, 254, 0.65)"
            strokeWidth="0.8"
          />
        </g>
      </svg>
    </div>
  );
}

export function UnderstudyBrandMark() {
  return (
    <div className="cosmic-brand-mark" aria-hidden="true">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <defs>
          <linearGradient
            id="usPrismGrad"
            x1="2"
            y1="2"
            x2="22"
            y2="22"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#F0ABFC" />
            <stop offset="50%" stopColor="#A855F7" />
            <stop offset="100%" stopColor="#38BDF8" />
          </linearGradient>
        </defs>
        <path
          d="M12 2.5L21 19.5H3L12 2.5Z"
          stroke="url(#usPrismGrad)"
          strokeWidth="2"
          strokeLinejoin="round"
          fill="rgba(168, 85, 247, 0.22)"
        />
        <path
          d="M12 8.2L16.4 16.5H7.6L12 8.2Z"
          stroke="#F3F7FC"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export function CapabilityBadge({
  capability,
  state,
  detail,
}: {
  capability: string;
  state: CapabilityState;
  detail: string;
}) {
  const color =
    state === 'LIVE'
      ? 'var(--state-go)'
      : state === 'FALLBACK'
        ? 'var(--state-review)'
        : 'var(--state-insufficient)';
  const rimAccent =
    state === 'LIVE'
      ? 'rgba(72, 217, 160, 0.7)'
      : capability === 'TWG'
        ? 'rgba(54, 217, 255, 0.65)'
        : capability === 'LLM'
          ? 'rgba(167, 139, 250, 0.65)'
          : 'rgba(255, 181, 71, 0.68)';
  const glowTint =
    state === 'LIVE'
      ? 'rgba(72, 217, 160, 0.2)'
      : capability === 'TWG'
        ? 'rgba(54, 217, 255, 0.16)'
        : capability === 'LLM'
          ? 'rgba(167, 139, 250, 0.18)'
          : 'rgba(255, 181, 71, 0.18)';
  const Icon = state === 'LIVE' ? ShieldCheck : state === 'FALLBACK' ? ShieldAlert : Database;

  return (
    <span
      title={detail}
      className="cosmic-cap-pill"
      style={{
        borderColor: rimAccent,
        boxShadow: `0 0 14px ${glowTint}, inset 0 1px 0 rgba(255, 255, 255, 0.14)`,
      }}
    >
      <Icon size={12} aria-hidden="true" style={{ color }} />
      <span className="mono-id" style={{ fontWeight: 600 }}>
        {capability}
      </span>
      <span style={{ color, fontWeight: 700, letterSpacing: '0.03em' }}>{state}</span>
      <span
        aria-hidden="true"
        style={{
          inlineSize: '6px',
          blockSize: '6px',
          borderRadius: '50%',
          backgroundColor: color,
          boxShadow: `0 0 8px ${color}`,
        }}
      />
    </span>
  );
}

export function CosmicTelemetryDock({
  progressTitle,
  progressValue,
  progressRatio,
  scenariosCount,
  scenariosTag,
  risksCount,
  risksTag,
  risksState,
  axisState,
  axisLabel,
  lastRunText,
  ctaLabel,
  onCta,
  ctaDisabled,
}: {
  progressTitle: string;
  progressValue: string;
  progressRatio: number;
  scenariosCount: number;
  scenariosTag: string;
  risksCount: number;
  risksTag: string;
  risksState: VerdictOverall | 'NOT_ASSESSED';
  axisState: 'PASS' | 'REVIEW' | 'HOLD' | 'NOT_ASSESSED';
  axisLabel: string;
  lastRunText: string;
  ctaLabel: string;
  onCta: () => void;
  ctaDisabled?: boolean;
}) {
  const clampedPct = Math.round(Math.max(0, Math.min(1, progressRatio)) * 100);
  const riskColor = stateColorVar(risksState);
  const axisColor = stateColorVar(axisState);

  return (
    <div className="telemetry-dock" role="region" aria-label="Change Rehearsal Telemetry">
      <div className="telemetry-card">
        <span className="telemetry-icon telemetry-icon-cyan" aria-hidden="true">
          <Box size={15} />
        </span>
        <div style={{ minInlineSize: 0, flex: 1 }}>
          <div className="telemetry-label">{progressTitle}</div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
            }}
          >
            <span className="telemetry-val tabular-data">{progressValue}</span>
            <span className="mono-id" style={{ fontSize: '10px', color: '#93D5FF' }}>
              {clampedPct}%
            </span>
          </div>
          <div className="telemetry-progress-track" aria-hidden="true">
            <div className="telemetry-progress-fill" style={{ inlineSize: `${clampedPct}%` }} />
          </div>
        </div>
      </div>

      <div className="telemetry-card">
        <span className="telemetry-icon telemetry-icon-indigo" aria-hidden="true">
          <Layers size={15} />
        </span>
        <div style={{ minInlineSize: 0 }}>
          <div className="telemetry-label">Scenarios</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
            <span className="telemetry-val tabular-data">{scenariosCount}</span>
            <span className="telemetry-badge telemetry-badge-mint">{scenariosTag}</span>
          </div>
        </div>
      </div>

      <div className="telemetry-card">
        <span className="telemetry-icon telemetry-icon-rose" aria-hidden="true">
          <AlertTriangle size={15} />
        </span>
        <div style={{ minInlineSize: 0 }}>
          <div className="telemetry-label">Blockers</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
            <span className="telemetry-val tabular-data">{risksCount}</span>
            <span
              className="telemetry-badge"
              style={{ borderColor: riskColor, color: '#F3F7FC' }}
              title={risksTag}
            >
              {risksState === 'REVIEW' ? 'Review' : risksTag}
            </span>
          </div>
        </div>
      </div>

      <div className="telemetry-card">
        <span className="telemetry-icon telemetry-icon-mint" aria-hidden="true">
          <Activity size={15} />
        </span>
        <div style={{ minInlineSize: 0 }}>
          <div className="telemetry-label">Truth Axis</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <VerdictIcon state={axisState} size={13} />
            <span
              className="telemetry-val"
              style={{
                fontSize: '13px',
                color: axisColor === 'var(--state-insufficient)' ? '#CBD5E1' : '#F3F7FC',
              }}
            >
              {axisLabel}
            </span>
          </div>
        </div>
      </div>

      <div className="telemetry-card">
        <span className="telemetry-icon telemetry-icon-slate" aria-hidden="true">
          <Clock size={15} />
        </span>
        <div style={{ minInlineSize: 0 }}>
          <div className="telemetry-label">Last Checked</div>
          <div
            className="telemetry-val"
            style={{
              fontSize: '12.5px',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {lastRunText}
          </div>
        </div>
      </div>

      <button type="button" className="btn-aurora-primary" onClick={onCta} disabled={ctaDisabled}>
        <Rocket size={15} aria-hidden="true" />
        <span>{ctaLabel}</span>
      </button>
    </div>
  );
}

export function SourceChip({ source }: { source: SourceRef }) {
  const badgeColor =
    source.retrievedVia === 'TWG'
      ? 'var(--accent-violet)'
      : source.retrievedVia === 'REST'
        ? 'var(--accent-cyan)'
        : 'var(--text-300)';

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        paddingInline: '8px',
        paddingBlock: '3px',
        borderRadius: '10px',
        border: '1px solid rgba(150,185,235,0.18)',
        backgroundColor: 'var(--ink-800)',
        fontSize: '12px',
      }}
    >
      <span className="mono-id" style={{ color: badgeColor }}>
        {source.retrievedVia}
      </span>
      <span>{source.title}</span>
      <span className="mono-id" style={{ color: 'var(--text-300)' }}>
        v{source.version}
      </span>
    </span>
  );
}

export function SafeMarkdownBlock({ markdown }: { markdown: string }) {
  const escaped = markdown
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\n/g, '<br />');
  const sanitized = DOMPurify.sanitize(escaped);
  return (
    <div
      className="measure-readable"
      style={{ fontSize: '13px', lineHeight: '20px', color: 'var(--text-100)' }}
      dangerouslySetInnerHTML={{ __html: sanitized }}
    />
  );
}

export function SkeletonPanel({ lines = 4 }: { lines?: number }) {
  return (
    <div className="surface-card" aria-busy="true" aria-label="Loading panel">
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className="skeleton-bar"
          style={{
            blockSize: idx === 0 ? '20px' : '12px',
            inlineSize: idx === 0 ? '42%' : `${78 - idx * 8}%`,
            marginBlockEnd: '12px',
            borderRadius: '6px',
            backgroundColor: 'var(--ink-700)',
          }}
        />
      ))}
    </div>
  );
}

export function EmptyStatePanel({
  title,
  detail,
  actionLabel,
  onAction,
}: {
  title: string;
  detail: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="surface-card" style={{ paddingBlock: '28px' }}>
      <div className="cue-label" style={{ marginBlockEnd: '6px' }}>
        <Sparkles
          size={12}
          aria-hidden="true"
          style={{ marginInlineEnd: '6px', verticalAlign: 'middle' }}
        />
        Standby
      </div>
      <h2 style={{ margin: '0 0 8px 0', fontSize: '20px', lineHeight: '28px' }}>{title}</h2>
      <p className="measure-readable" style={{ margin: '0 0 16px 0', color: 'var(--text-300)' }}>
        {detail}
      </p>
      {actionLabel && onAction && (
        <button type="button" className="btn btn-primary" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function formatDateShort(iso?: string): string {
  if (!iso) return 'Unscheduled';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatCountdownDays(targetIso?: string): string {
  if (!targetIso) return 'No target date';
  const diff = Math.ceil((Date.parse(targetIso) - Date.now()) / (1000 * 60 * 60 * 24));
  if (Number.isNaN(diff)) return targetIso;
  if (diff === 0) return 'T-0 (today)';
  return diff > 0 ? `T-${diff}d` : `T+${Math.abs(diff)}d`;
}
