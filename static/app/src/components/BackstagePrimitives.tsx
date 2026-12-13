import React from 'react';
import DOMPurify from 'dompurify';
import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  Database,
  OctagonAlert,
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
  const Icon = state === 'LIVE' ? ShieldCheck : state === 'FALLBACK' ? ShieldAlert : Database;

  return (
    <span
      title={detail}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        paddingInline: '8px',
        paddingBlock: '3px',
        borderRadius: '10px',
        border: `1px solid ${color}`,
        backgroundColor: 'var(--ink-850)',
        fontSize: '11px',
      }}
    >
      <Icon size={12} aria-hidden="true" style={{ color }} />
      <span className="mono-id">{capability}</span>
      <span style={{ color, fontWeight: 600 }}>{state}</span>
    </span>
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
