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
import cosmicShellBgUrl from '../assets/cosmic-shell-bg.webp';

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
      <img
        src={cosmicShellBgUrl}
        alt=""
        style={{
          inlineSize: '100%',
          blockSize: '100%',
          objectFit: 'cover',
          objectPosition: 'left bottom',
          display: 'block',
        }}
      />
    </div>
  );
}

export function UnderstudyBrandMark() {
  return (
    <div className="cosmic-brand-mark" aria-hidden="true">
      <svg width="32" height="32" viewBox="0 0 28 28" fill="none">
        <defs>
          <linearGradient
            id="usPrismGrad"
            x1="2"
            y1="3"
            x2="26"
            y2="24"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#F0ABFC" />
            <stop offset="48%" stopColor="#A855F7" />
            <stop offset="100%" stopColor="#38BDF8" />
          </linearGradient>
        </defs>
        <path
          d="M14 2.5L25.5 23H2.5L14 2.5Z"
          stroke="url(#usPrismGrad)"
          strokeWidth="2.1"
          strokeLinejoin="round"
          fill="rgba(139, 92, 246, 0.14)"
        />
        <path
          d="M14 7.5L21 20H7L14 7.5Z"
          stroke="#E9D5FF"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M14 12.2L17 17.5H11L14 12.2Z"
          stroke="#67E8F9"
          strokeWidth="1.4"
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
            className="telemetry-val tabular-data"
            style={{
              fontSize: '11.5px',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {lastRunText}
          </div>
        </div>
      </div>

      <button
        type="button"
        className="btn-aurora-pill"
        style={{ borderRadius: '14px', paddingInline: '22px' }}
        onClick={onCta}
        disabled={ctaDisabled}
      >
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
