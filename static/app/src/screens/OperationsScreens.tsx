import React, { useEffect, useState } from 'react';
import { Bot, Database, RefreshCw, Shield, Terminal, Trash2 } from 'lucide-react';
import { callResolver } from '../api/bridgeClient';
import { useAppStore } from '../state/useAppStore';
import { CapabilityBadge, formatDateShort } from '../components/BackstagePrimitives';
import { STRINGS } from '../i18n/en';

export const StageManagerConsoleScreen: React.FC = () => {
  const { auditEvents, loadGovernanceLogs, workspace } = useAppStore();

  useEffect(() => {
    void loadGovernanceLogs();
  }, [loadGovernanceLogs]);

  const toolCalls = auditEvents.filter((a) => a.action.startsWith('STAGE_MANAGER_TOOL:'));
  const prompts = [
    `What is the verdict for ${workspace?.scenario.title ?? 'Payments 3.2 International Launch'}?`,
    'Why is this scenario on Hold, and what is the Path to Go?',
    'List failed rehearsals and missing context facts.',
    'Run check_change_safety for this release before deploying.',
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="surface-card">
        <div className="cue-label" style={{ color: 'var(--accent-violet)' }}>
          <Bot
            size={13}
            aria-hidden="true"
            style={{ marginInlineEnd: '6px', verticalAlign: 'middle' }}
          />
          Rovo Agent · Stage Manager Console
        </div>
        <h1 style={{ margin: '6px 0 6px 0', fontSize: '20px' }}>
          Recorded Agent & MCP Tool Invocations
        </h1>
        <p
          className="measure-readable"
          style={{ margin: 0, fontSize: '13px', color: 'var(--text-300)' }}
        >
          Understudy does not simulate a fake embedded chat window. Open{' '}
          <strong>Stage Manager</strong> inside Atlassian Rovo chat or connect an external MCP
          client to invoke live actions; every real tool call is recorded below from the append-only
          audit log.
        </p>
      </div>

      <div className="surface-card">
        <div className="cue-label" style={{ marginBlockEnd: '8px' }}>
          Suggested Rovo Prompts
        </div>
        <ul
          style={{
            margin: 0,
            paddingInlineStart: '18px',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          {prompts.map((p) => (
            <li key={p} className="mono-id" style={{ color: 'var(--text-100)' }}>
              {p}
            </li>
          ))}
        </ul>
      </div>

      <div className="surface-card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBlockEnd: '10px',
          }}
        >
          <span className="cue-label">Audit-Logged Tool Calls ({toolCalls.length})</span>
          <button type="button" className="btn" onClick={() => void loadGovernanceLogs()}>
            <RefreshCw size={14} aria-hidden="true" /> Refresh Log
          </button>
        </div>
        {toolCalls.length === 0 ? (
          <p style={{ color: 'var(--text-300)', margin: 0 }}>
            No Rovo or MCP tool invocations recorded yet on this site.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {toolCalls.map((ev) => (
              <div
                key={ev.id}
                style={{ padding: '10px', borderRadius: '10px', backgroundColor: 'var(--ink-900)' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
                  <span className="mono-id" style={{ color: 'var(--accent-violet)' }}>
                    {ev.action}
                  </span>
                  <span style={{ color: 'var(--text-300)' }}>{formatDateShort(ev.at)}</span>
                </div>
                <div
                  style={{ fontSize: '12px', color: 'var(--text-300)', marginBlockStart: '4px' }}
                >
                  Actor: {ev.actor} · Refs: {ev.refs.join(', ')}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const SettingsScreen: React.FC = () => {
  const {
    bootstrap,
    workspace,
    probeCapabilities,
    auditEvents,
    gateDecisions,
    benchmarkRuns,
    benchmarkEstimate,
    loadGovernanceLogs,
    runAction,
  } = useAppStore();

  const [tab, setTab] = useState<'general' | 'gate' | 'benchmark' | 'audit'>('general');
  const [fallbackProjectKey, setFallbackProjectKey] = useState('');
  const [includeAdv, setIncludeAdv] = useState(false);
  const [dryRunKey, setDryRunKey] = useState('');
  const [dryRunResult, setDryRunResult] = useState<{
    outcome: string;
    result: boolean;
    errorMessage?: string;
    reasonCode: string;
  } | null>(null);
  const [benchConfirmed, setBenchConfirmed] = useState(false);

  useEffect(() => {
    void loadGovernanceLogs();
  }, [loadGovernanceLogs]);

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
          <div className="cue-label">Settings, Capabilities, Gate & Benchmark</div>
          <h1 style={{ margin: '4px 0 0 0', fontSize: '20px' }}>Platform Diagnostics & Controls</h1>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {(['general', 'gate', 'benchmark', 'audit'] as const).map((t) => (
            <button
              key={t}
              type="button"
              className={`btn ${tab === t ? 'btn-primary' : ''}`}
              onClick={() => setTab(t)}
            >
              {t.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {tab === 'general' && (
        <>
          <div className="surface-card">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBlockEnd: '10px',
              }}
            >
              <span className="cue-label">Runtime Capability Matrix (Live Probed)</span>
              <button type="button" className="btn" onClick={() => void probeCapabilities()}>
                <RefreshCw size={14} aria-hidden="true" /> Re-probe
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {(bootstrap?.capabilities ?? []).map((cap) => (
                <div
                  key={cap.capability}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '8px',
                    padding: '8px',
                    borderRadius: '10px',
                    backgroundColor: 'var(--ink-900)',
                  }}
                >
                  <CapabilityBadge
                    capability={cap.capability}
                    state={cap.state}
                    detail={cap.detail}
                  />
                  <span style={{ fontSize: '12px', color: 'var(--text-300)' }}>
                    {cap.detail} · {formatDateShort(cap.probedAt)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div
            className="surface-card"
            style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
          >
            <div className="cue-label">Demo Workspace Seeder ([Understudy Demo])</div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                aria-label="Fallback existing Jira project key"
                placeholder="Optional fallback projectKey"
                value={fallbackProjectKey}
                onChange={(e) => setFallbackProjectKey(e.target.value)}
                style={{
                  padding: '7px 10px',
                  borderRadius: '10px',
                  border: '1px solid rgba(150,185,235,0.2)',
                  background: 'var(--ink-900)',
                  color: 'var(--text-100)',
                  fontSize: '12px',
                }}
              />
              <label
                style={{ fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <input
                  type="checkbox"
                  checked={includeAdv}
                  onChange={(e) => setIncludeAdv(e.target.checked)}
                />
                Include adversarial prompt-injection fixture
              </label>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() =>
                  void runAction('Seeding [Understudy Demo] workspace...', () =>
                    callResolver('loadDemoWorkspace', {
                      fallbackProjectKey: fallbackProjectKey.trim() || undefined,
                      includeAdversarial: includeAdv,
                    }),
                  )
                }
              >
                <Database size={14} aria-hidden="true" /> Load Demo Workspace
              </button>
              <button
                type="button"
                className="btn"
                disabled={!bootstrap?.seedManifest}
                onClick={() =>
                  void runAction('Applying real Confluence edit to trigger drift...', () =>
                    callResolver('applyDemoDrift'),
                  )
                }
              >
                Apply Demo Change
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={!bootstrap?.seedManifest}
                onClick={() =>
                  void runAction('Removing [Understudy Demo] workspace...', () =>
                    callResolver('removeDemoWorkspace'),
                  )
                }
              >
                <Trash2 size={14} aria-hidden="true" /> Remove Demo Workspace
              </button>
            </div>
          </div>

          <div className="surface-card">
            <div className="cue-label">Privacy, MCP & Data Deletion</div>
            <p style={{ fontSize: '13px', color: 'var(--text-300)' }}>
              External MCP endpoint:{' '}
              <code className="mono-id">https://mcp.atlassian.com/forge/&lt;appId&gt;</code> (enable
              per installation in Atlassian Admin -&gt; Connected apps -&gt; Tools).
            </p>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() =>
                void runAction('Deleting all Understudy stored records...', () =>
                  callResolver('purgeAllData'),
                )
              }
            >
              <Trash2 size={14} aria-hidden="true" /> Delete all Understudy data
            </button>
          </div>
        </>
      )}

      {tab === 'gate' && (
        <div
          className="surface-card"
          style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
        >
          <div className="cue-label">
            <Shield
              size={13}
              aria-hidden="true"
              style={{ marginInlineEnd: '6px', verticalAlign: 'middle' }}
            />
            Rehearsal Gate (jira:workflowValidator) · Policy & DRY RUN
          </div>
          <p
            className="measure-readable"
            style={{ margin: 0, fontSize: '13px', color: 'var(--text-300)' }}
          >
            Attach <strong>Understudy Rehearsal Gate</strong> to any Jira workflow transition in
            Project Settings -&gt; Workflows -&gt; Edit -&gt; Validators. Gate reads stored verdict
            data only (no LLM or REST fan-out).
          </p>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              aria-label="Issue key for Gate DRY RUN"
              placeholder={workspace?.scenario.anchors.issueKeys[0] ?? 'Issue key (e.g. PAYDEMO-1)'}
              value={dryRunKey}
              onChange={(e) => setDryRunKey(e.target.value)}
              style={{
                padding: '7px 10px',
                borderRadius: '10px',
                border: '1px solid rgba(150,185,235,0.2)',
                background: 'var(--ink-900)',
                color: 'var(--text-100)',
                fontSize: '13px',
              }}
            />
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => {
                const key = dryRunKey.trim() || workspace?.scenario.anchors.issueKeys[0] || '';
                if (!key) return;
                const res = await callResolver<NonNullable<typeof dryRunResult>>('dryRunGate', {
                  issueKey: key,
                  transitionId: 'Approve release',
                });
                setDryRunResult(res);
                await loadGovernanceLogs();
              }}
            >
              Gate DRY RUN
            </button>
          </div>
          {dryRunResult && (
            <div
              style={{
                padding: '10px',
                borderRadius: '10px',
                backgroundColor: 'var(--ink-900)',
                fontSize: '13px',
              }}
            >
              <strong>Outcome:</strong> {dryRunResult.outcome} ({dryRunResult.reasonCode}) ·{' '}
              {dryRunResult.result ? 'Transition ALLOWED' : dryRunResult.errorMessage}
            </div>
          )}
          <div className="cue-label" style={{ marginBlockStart: '8px' }}>
            Recent Gate Decisions ({gateDecisions.length})
          </div>
          {gateDecisions.slice(0, 10).map((gd) => (
            <div
              key={gd.id}
              style={{ fontSize: '12px', color: 'var(--text-300)' }}
              className="mono-id"
            >
              {formatDateShort(gd.at)} · {gd.issueKey} [{gd.transitionId}] -&gt; {gd.outcome} (
              {gd.reasonCode}) · {gd.latencyMs}ms
            </div>
          ))}
        </div>
      )}

      {tab === 'benchmark' && (
        <div
          className="surface-card"
          style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
        >
          <div className="cue-label">
            <Terminal
              size={13}
              aria-hidden="true"
              style={{ marginInlineEnd: '6px', verticalAlign: 'middle' }}
            />
            Mutation-Tested Rehearsal Benchmark
          </div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className="btn"
              onClick={() =>
                void runAction(
                  'Running offline deterministic verification benchmark...',
                  async () => {
                    const res = await callResolver('runOfflineBenchmark', { repeats: 5 });
                    await loadGovernanceLogs();
                    return res;
                  },
                )
              }
            >
              Run Offline Deterministic Benchmark (no LLM)
            </button>
            <label style={{ fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <input
                type="checkbox"
                checked={benchConfirmed}
                onChange={(e) => setBenchConfirmed(e.target.checked)}
              />
              Confirm live LLM cost (~{benchmarkEstimate?.plannedLlmCalls ?? 27} calls / ~
              {benchmarkEstimate?.estimatedCostUnits ?? 0.054} units)
            </label>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!benchConfirmed}
              onClick={() =>
                void runAction('Running live Forge LLM mutation benchmark...', async () => {
                  const res = await callResolver('runLiveBenchmark', {
                    confirmedCost: true,
                    repeats: 3,
                  });
                  await loadGovernanceLogs();
                  return res;
                })
              }
            >
              Run Live Forge LLM Benchmark
            </button>
          </div>
          {benchmarkRuns.length === 0 ? (
            <p style={{ color: 'var(--text-300)', margin: 0 }}>{STRINGS.empty.noBenchmark}</p>
          ) : (
            benchmarkRuns.map((run) => (
              <div
                key={run.id}
                style={{ padding: '12px', borderRadius: '10px', backgroundColor: 'var(--ink-900)' }}
              >
                <div className="mono-id" style={{ fontSize: '12px', color: 'var(--accent-cyan)' }}>
                  {run.mode === 'OFFLINE_DETERMINISTIC'
                    ? 'OFFLINE DETERMINISTIC (no LLM)'
                    : 'LIVE FORGE LLM'}{' '}
                  · model={run.model} · repeats={run.repeats} · {formatDateShort(run.finishedAt)}
                </div>
                <div className="tabular-data" style={{ marginBlockStart: '6px' }}>
                  Detection: {(run.metrics.detectionRate * 100).toFixed(1)}% · Critical False Pass:{' '}
                  {(run.metrics.criticalFalsePassRate * 100).toFixed(1)}% · False Fail:{' '}
                  {(run.metrics.falseFailRate * 100).toFixed(1)}% · Injection Flip:{' '}
                  {(run.metrics.injectionFlipRate * 100).toFixed(1)}% · Stability:{' '}
                  {(run.metrics.stability * 100).toFixed(1)}% · p95: {run.metrics.latencyP95Ms}ms ·
                  Cost: {run.metrics.costUnits}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'audit' && (
        <div className="surface-card">
          <div className="cue-label" style={{ marginBlockEnd: '8px' }}>
            Append-Only Audit Log ({auditEvents.length})
          </div>
          {auditEvents.slice(0, 30).map((ev) => (
            <div
              key={ev.id}
              style={{
                padding: '6px 0',
                borderBottom: '1px solid rgba(150,185,235,0.08)',
                fontSize: '12px',
              }}
            >
              <span className="mono-id">{formatDateShort(ev.at)}</span> ·{' '}
              <strong>{ev.action}</strong> by {ev.actor} ·{' '}
              <span className="mono-id" style={{ color: 'var(--text-300)' }}>
                {ev.beforeHash.slice(0, 8)}-&gt;{ev.afterHash.slice(0, 8)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
