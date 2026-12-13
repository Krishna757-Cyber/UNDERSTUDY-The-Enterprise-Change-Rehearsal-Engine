import React, { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

import { AlertTriangle, CheckCircle2, CircleDashed, OctagonAlert, Play } from 'lucide-react';
import '@fontsource/instrument-serif/latin-400.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/jetbrains-mono/latin-400.css';

interface VerdictSummary {
  overall: 'GO' | 'REVIEW' | 'HOLD' | 'INSUFFICIENT_EVIDENCE';
  plainLabel: string;
  counts: {
    claimsHolding: number;
    claimsTotal: number;
    criticalRehearsalsPassed: number;
    criticalRehearsalsTotal: number;
  };
}

interface ScenarioItem {
  scenario: {
    id: string;
    title: string;
    kind: string;
    anchors: { issueKeys: string[]; confluencePageIds: string[] };
  };
  verdict?: VerdictSummary;
}

type EnvResponse<T> = { ok: true; data: T } | { ok: false; error: { message: string } };

function isLocalhostDev(): boolean {
  return (
    import.meta.env.DEV &&
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
    window.self === window.top
  );
}

async function call<T>(fn: string, payload?: Record<string, unknown>): Promise<T> {
  let raw: unknown;
  if (isLocalhostDev()) {
    const r = await fetch('/__local_resolver', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ functionKey: fn, payload: payload ?? {} }),
    });
    raw = await r.json();
  } else {
    const { invoke } = await import('@forge/bridge');
    raw = await invoke<EnvResponse<T>>(fn, payload);
  }
  const res = raw as EnvResponse<T>;
  if (!res.ok) throw new Error(res.error.message);
  return res.data;
}

const IssuePanelApp: React.FC = () => {
  const [anchorKey, setAnchorKey] = useState<string>('');
  const [anchorType, setAnchorType] = useState<'issue' | 'page'>('issue');
  const [matched, setMatched] = useState<ScenarioItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      let issueKey = '';
      let pageId = '';
      if (isLocalhostDev()) {
        const params = new URLSearchParams(window.location.search);
        issueKey = params.get('issueKey') ?? '';
        pageId = params.get('pageId') ?? '';
        if (!issueKey && !pageId) {
          const bootCtx = await call<{ seedManifest?: { changeRequestIssueKey?: string } }>(
            'getBootstrap',
          );
          issueKey = bootCtx.seedManifest?.changeRequestIssueKey ?? 'PAYDEMO-8';
        }
      } else {
        const { view } = await import('@forge/bridge');
        const ctx = await view.getContext();
        const ext = ctx.extension as
          { issue?: { key?: string }; content?: { id?: string } } | undefined;
        issueKey = ext?.issue?.key ?? '';
        pageId = ext?.content?.id ?? '';
      }
      const key = issueKey || pageId;
      setAnchorKey(key);
      setAnchorType(issueKey ? 'issue' : 'page');

      const boot = await call<{ scenarios: ScenarioItem[] }>('getBootstrap');
      const found =
        boot.scenarios.find((s) =>
          issueKey
            ? s.scenario.anchors.issueKeys.includes(issueKey)
            : pageId
              ? s.scenario.anchors.confluencePageIds.includes(pageId)
              : false,
        ) ?? null;
      setMatched(found);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRehearseChange = async () => {
    if (!anchorKey || anchorType !== 'issue') return;
    setBusy(true);
    setError(null);
    try {
      const scn = await call<{ id: string }>('createPreCommitFromIssue', { issueKey: anchorKey });
      await call('runRehearsals', { scenarioId: scn.id });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const overall = matched?.verdict?.overall ?? 'INSUFFICIENT_EVIDENCE';
  const color =
    overall === 'GO'
      ? '#48D9A0'
      : overall === 'HOLD'
        ? '#FF5364'
        : overall === 'REVIEW'
          ? '#FFB547'
          : '#7C8AA5';

  const Icon =
    overall === 'GO'
      ? CheckCircle2
      : overall === 'HOLD'
        ? OctagonAlert
        : overall === 'REVIEW'
          ? AlertTriangle
          : CircleDashed;

  return (
    <div
      style={{
        fontFamily: 'Inter, system-ui, sans-serif',
        backgroundColor: '#080B12',
        color: '#F3F7FC',
        padding: '14px',
        borderRadius: '12px',
        border: '1px solid rgba(150,185,235,0.16)',
        minBlockSize: '180px',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '10px',
        }}
      >
        <span
          style={{
            fontFamily: '"JetBrains Mono", monospace',
            fontSize: '11px',
            letterSpacing: '0.12em',
            color: '#A8B4C6',
            textTransform: 'uppercase',
          }}
        >
          Understudy · {anchorKey || 'No anchor'}
        </span>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            color,
            fontWeight: 600,
            fontSize: '12px',
          }}
        >
          <Icon size={14} aria-hidden="true" />
          {matched?.verdict ? `${overall} (${matched.verdict.plainLabel})` : 'Unrehearsed'}
        </span>
      </div>

      {error && (
        <div role="alert" style={{ color: '#FF5364', fontSize: '12px', marginBottom: '10px' }}>
          {error}
        </div>
      )}

      {matched ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ fontSize: '14px', fontWeight: 600 }}>{matched.scenario.title}</div>
          {matched.verdict && (
            <div style={{ fontSize: '12px', color: '#A8B4C6', fontVariantNumeric: 'tabular-nums' }}>
              Claims: {matched.verdict.counts.claimsHolding}/{matched.verdict.counts.claimsTotal}{' '}
              holding · Critical rehearsals: {matched.verdict.counts.criticalRehearsalsPassed}/
              {matched.verdict.counts.criticalRehearsalsTotal} passed
            </div>
          )}
        </div>
      ) : (
        <p style={{ margin: '0 0 10px 0', fontSize: '13px', color: '#A8B4C6' }}>
          This {anchorType} is not yet governed by a change rehearsal scenario.
        </p>
      )}

      {anchorType === 'issue' && anchorKey && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleRehearseChange()}
          style={{
            marginTop: '12px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '7px 12px',
            borderRadius: '10px',
            border: '1px solid rgba(54,217,255,0.55)',
            backgroundColor: 'rgba(54,217,255,0.14)',
            color: '#F3F7FC',
            cursor: busy ? 'not-allowed' : 'pointer',
            fontSize: '12px',
            fontWeight: 600,
          }}
        >
          <Play size={12} aria-hidden="true" />
          {busy ? 'Rehearsing...' : 'Rehearse this change'}
        </button>
      )}
    </div>
  );
};

const el = document.getElementById('root');
if (el) {
  createRoot(el).render(<IssuePanelApp />);
}
