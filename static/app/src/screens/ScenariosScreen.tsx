import React, { useState } from 'react';
import { FileText, Plus, ShieldAlert } from 'lucide-react';
import { callResolver } from '../api/bridgeClient';
import { useAppStore } from '../state/useAppStore';
import {
  EmptyStatePanel,
  SafeMarkdownBlock,
  SkeletonPanel,
  VerdictChip,
  formatCountdownDays,
  formatDateShort,
} from '../components/BackstagePrimitives';
import { STRINGS } from '../i18n/en';

export const ScenariosScreen: React.FC = () => {
  const { bootstrap, workspace, loading, selectScenario, runAction } = useAppStore();
  const [tab, setTab] = useState<'overview' | 'reports' | 'runway' | 'waivers' | 'outcomes'>(
    'overview',
  );
  const [wizardOpen, setWizardOpen] = useState(false);

  const [kind, setKind] = useState<
    'RELEASE' | 'DECISION_CHANGE' | 'TRANSITION' | 'PROPOSED_CHANGE'
  >('PROPOSED_CHANGE');
  const [title, setTitle] = useState('');
  const [projectKey, setProjectKey] = useState('');
  const [spaceKey, setSpaceKey] = useState('');
  const [issueKeysRaw, setIssueKeysRaw] = useState('');
  const [pageIdsRaw, setPageIdsRaw] = useState('');
  const [targetDate, setTargetDate] = useState('');

  const [reportDiff, setReportDiff] = useState<string | null>(null);
  const [publishLoc, setPublishLoc] = useState('');
  const [waiverReason, setWaiverReason] = useState('');
  const [waiverDays, setWaiverDays] = useState(7);

  const [outcomeIssueKey, setOutcomeIssueKey] = useState('');
  const [outcomeKind, setOutcomeKind] = useState<'INCIDENT' | 'ROLLBACK' | 'HOTFIX'>('INCIDENT');
  const [outcomeSummary, setOutcomeSummary] = useState('');

  if (loading && !bootstrap) return <SkeletonPanel lines={6} />;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const created = await runAction('Creating rehearsal scenario...', () =>
      callResolver<{ id: string }>('createScenario', {
        kind,
        title: title.trim(),
        jiraProjectKey: projectKey.trim() || undefined,
        confluenceSpaceKey: spaceKey.trim() || undefined,
        issueKeys: issueKeysRaw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        confluencePageIds: pageIdsRaw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        targetDate: targetDate.trim() || undefined,
      }),
    );
    if (created) {
      await selectScenario(created.id);
      setWizardOpen(false);
      setTitle('');
    }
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
          <div className="cue-label">Scenarios · Four Triggers & Lifecycle</div>
          <h1 style={{ margin: '4px 0 0 0', fontSize: '20px' }}>
            {bootstrap?.scenarios.length ?? 0} Active Scenario(s)
          </h1>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {bootstrap?.seedManifest?.changeRequestIssueKey && (
            <button
              type="button"
              className="btn"
              onClick={async () => {
                const scn = await runAction('Launching pre-commit rehearsal...', () =>
                  callResolver<{ id: string }>('createPreCommitFromIssue', {
                    issueKey: bootstrap.seedManifest!.changeRequestIssueKey,
                  }),
                );
                if (scn) await selectScenario(scn.id);
              }}
            >
              Rehearse Change Request ({bootstrap.seedManifest.changeRequestIssueKey})
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setWizardOpen(!wizardOpen)}
          >
            <Plus size={14} aria-hidden="true" /> New Rehearsal
          </button>
        </div>
      </div>

      {wizardOpen && (
        <form
          className="surface-card"
          onSubmit={handleCreate}
          style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
        >
          <div className="cue-label">New Rehearsal Wizard</div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '10px',
            }}
          >
            <select
              aria-label="Trigger kind"
              value={kind}
              onChange={(e) => setKind(e.target.value as typeof kind)}
              style={{
                padding: '8px',
                borderRadius: '10px',
                border: '1px solid rgba(150,185,235,0.2)',
                background: 'var(--ink-900)',
                color: 'var(--text-100)',
              }}
            >
              <option value="RELEASE">RELEASE</option>
              <option value="DECISION_CHANGE">DECISION_CHANGE</option>
              <option value="TRANSITION">TRANSITION</option>
              <option value="PROPOSED_CHANGE">PROPOSED_CHANGE (Pre-commit)</option>
            </select>
            <input
              placeholder="Scenario title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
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
              placeholder="Jira project key"
              value={projectKey}
              onChange={(e) => setProjectKey(e.target.value)}
              style={{
                padding: '8px',
                borderRadius: '10px',
                border: '1px solid rgba(150,185,235,0.2)',
                background: 'var(--ink-900)',
                color: 'var(--text-100)',
              }}
            />
            <input
              placeholder="Confluence space key"
              value={spaceKey}
              onChange={(e) => setSpaceKey(e.target.value)}
              style={{
                padding: '8px',
                borderRadius: '10px',
                border: '1px solid rgba(150,185,235,0.2)',
                background: 'var(--ink-900)',
                color: 'var(--text-100)',
              }}
            />
            <input
              placeholder="Issue keys (comma-separated)"
              value={issueKeysRaw}
              onChange={(e) => setIssueKeysRaw(e.target.value)}
              style={{
                padding: '8px',
                borderRadius: '10px',
                border: '1px solid rgba(150,185,235,0.2)',
                background: 'var(--ink-900)',
                color: 'var(--text-100)',
              }}
            />
            <input
              placeholder="Page IDs (comma-separated)"
              value={pageIdsRaw}
              onChange={(e) => setPageIdsRaw(e.target.value)}
              style={{
                padding: '8px',
                borderRadius: '10px',
                border: '1px solid rgba(150,185,235,0.2)',
                background: 'var(--ink-900)',
                color: 'var(--text-100)',
              }}
            />
            <input
              type="date"
              aria-label="Target date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              style={{
                padding: '8px',
                borderRadius: '10px',
                border: '1px solid rgba(150,185,235,0.2)',
                background: 'var(--ink-900)',
                color: 'var(--text-100)',
              }}
            />
          </div>
          <div>
            <button type="submit" className="btn btn-primary">
              Create Scenario
            </button>
          </div>
        </form>
      )}

      {/* Scenario Switcher Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: '12px',
        }}
      >
        {(bootstrap?.scenarios ?? []).map(({ scenario, verdict }) => {
          const active = workspace?.scenario.id === scenario.id;
          return (
            <button
              key={scenario.id}
              type="button"
              onClick={() => void selectScenario(scenario.id)}
              className="surface-card"
              style={{
                textAlign: 'start',
                cursor: 'pointer',
                borderColor: active ? 'var(--accent-cyan)' : 'rgba(150,185,235,0.14)',
              }}
            >
              <div className="cue-label">
                {scenario.kind} · {formatCountdownDays(scenario.targetDate)}
              </div>
              <div style={{ fontWeight: 600, marginBlock: '6px', color: 'var(--text-100)' }}>
                {scenario.title}
              </div>
              {verdict && <VerdictChip overall={verdict.overall} />}
            </button>
          );
        })}
      </div>

      {/* Per-Scenario Detail Tabs */}
      {workspace && (
        <div
          className="surface-card"
          style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}
        >
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {(['overview', 'reports', 'runway', 'waivers', 'outcomes'] as const).map((t) => (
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

          {tab === 'overview' && (
            <div style={{ fontSize: '13px', color: 'var(--text-300)' }}>
              <p>
                <strong>ID:</strong> <span className="mono-id">{workspace.scenario.id}</span>
              </p>
              <p>
                <strong>Required axes:</strong> {workspace.scenario.requiredAxes.join(', ')}
              </p>
              <p>
                <strong>Audiences:</strong>{' '}
                {workspace.scenario.audiences.map((a) => a.label).join(', ')}
              </p>
              <p>
                <strong>Anchored issues:</strong>{' '}
                {workspace.scenario.anchors.issueKeys.slice(0, 10).join(', ') || 'None'}
              </p>
            </div>
          )}

          {tab === 'reports' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={async () => {
                    const res = await runAction('Generating Readiness Report...', () =>
                      callResolver<{ diff?: string }>('generateReadinessReport', {
                        scenarioId: workspace.scenario.id,
                      }),
                    );
                    if (res?.diff) setReportDiff(res.diff);
                  }}
                >
                  <FileText size={14} aria-hidden="true" /> Generate / Regenerate Report
                </button>
                <input
                  aria-label="Target space key or issue key"
                  placeholder={
                    workspace.scenario.anchors.confluenceSpaceKey ?? 'Space key or Issue key'
                  }
                  value={publishLoc}
                  onChange={(e) => setPublishLoc(e.target.value)}
                  style={{
                    padding: '7px 10px',
                    borderRadius: '10px',
                    border: '1px solid rgba(150,185,235,0.2)',
                    background: 'var(--ink-900)',
                    color: 'var(--text-100)',
                    fontSize: '12px',
                  }}
                />
              </div>
              {reportDiff && (
                <pre
                  style={{
                    padding: '10px',
                    borderRadius: '10px',
                    background: 'var(--ink-900)',
                    fontSize: '12px',
                    overflowX: 'auto',
                  }}
                >
                  {reportDiff}
                </pre>
              )}
              {workspace.reports.length === 0 ? (
                <EmptyStatePanel
                  title="No Readiness Reports generated"
                  detail="Click Generate to render a deterministic evidence report."
                />
              ) : (
                workspace.reports.map((rep) => (
                  <div
                    key={rep.id}
                    style={{
                      padding: '12px',
                      borderRadius: '10px',
                      backgroundColor: 'var(--ink-900)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '8px',
                        marginBlockEnd: '8px',
                      }}
                    >
                      <span className="mono-id">
                        {rep.id} · fp:{rep.fingerprint.slice(0, 12)}
                      </span>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button
                          type="button"
                          className="btn"
                          onClick={() =>
                            void runAction('Publishing Readiness Report to Confluence...', () =>
                              callResolver('publishReadinessReport', {
                                scenarioId: workspace.scenario.id,
                                reportId: rep.id,
                                targetKind: 'CONFLUENCE_PAGE',
                                targetLocation:
                                  publishLoc.trim() ||
                                  workspace.scenario.anchors.confluenceSpaceKey ||
                                  'UDEMO',
                              }),
                            )
                          }
                        >
                          Publish to Confluence
                        </button>
                        <button
                          type="button"
                          className="btn"
                          onClick={() =>
                            void runAction('Posting Readiness Report comment to Jira...', () =>
                              callResolver('publishReadinessReport', {
                                scenarioId: workspace.scenario.id,
                                reportId: rep.id,
                                targetKind: 'JIRA_COMMENT',
                                targetLocation:
                                  publishLoc.trim() ||
                                  workspace.scenario.anchors.issueKeys[0] ||
                                  '',
                              }),
                            )
                          }
                        >
                          Post to Jira Comment
                        </button>
                      </div>
                    </div>
                    <SafeMarkdownBlock markdown={rep.markdown} />
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'runway' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() =>
                    void runAction('Checking due runway checkpoints...', () =>
                      callResolver('runRunwayCheck', { scenarioId: workspace.scenario.id }),
                    )
                  }
                >
                  Run Due Checkpoints
                </button>
                <label
                  style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <input
                    type="checkbox"
                    checked={workspace.scenario.escalationCommentsEnabled}
                    onChange={(e) =>
                      void runAction('Updating escalation setting...', () =>
                        callResolver('toggleEscalationComments', {
                          scenarioId: workspace.scenario.id,
                          enabled: e.target.checked,
                        }),
                      )
                    }
                  />
                  Post Jira escalation comments at T-3 when Not ready (off by default)
                </label>
              </div>
              {workspace.runwayCheckpoints.length === 0 ? (
                <p style={{ color: 'var(--text-300)', margin: 0 }}>{STRINGS.empty.noRunway}</p>
              ) : (
                workspace.runwayCheckpoints.map((cp) => (
                  <div
                    key={cp.id}
                    style={{
                      padding: '10px',
                      borderRadius: '10px',
                      backgroundColor: 'var(--ink-900)',
                    }}
                  >
                    <strong>T-{cp.tMinusDays}</strong> · Ran {formatDateShort(cp.ranAt)} ·{' '}
                    {cp.verdictSnapshot
                      ? `${cp.verdictSnapshot.overall} (${cp.verdictSnapshot.plainLabel})`
                      : 'No snapshot'}
                    <div style={{ fontSize: '12px', color: 'var(--text-300)' }}>
                      {cp.changedSinceLast.join(' | ')}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'waivers' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction('Granting audited waiver...', () =>
                    callResolver('createWaiver', {
                      scenarioId: workspace.scenario.id,
                      waivedStates: ['HOLD'],
                      reason: waiverReason,
                      expiryDays: waiverDays,
                    }),
                  );
                  setWaiverReason('');
                }}
                style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}
              >
                <input
                  aria-label="Waiver justification"
                  placeholder="Waiver justification (>= 20 chars)"
                  value={waiverReason}
                  onChange={(e) => setWaiverReason(e.target.value)}
                  minLength={20}
                  required
                  style={{
                    flex: 1,
                    minInlineSize: '240px',
                    padding: '8px',
                    borderRadius: '10px',
                    border: '1px solid rgba(150,185,235,0.2)',
                    background: 'var(--ink-900)',
                    color: 'var(--text-100)',
                  }}
                />
                <input
                  type="number"
                  min={1}
                  max={14}
                  aria-label="Expiry days"
                  value={waiverDays}
                  onChange={(e) => setWaiverDays(Number(e.target.value))}
                  style={{
                    inlineSize: '70px',
                    padding: '8px',
                    borderRadius: '10px',
                    border: '1px solid rgba(150,185,235,0.2)',
                    background: 'var(--ink-900)',
                    color: 'var(--text-100)',
                  }}
                />
                <button type="submit" className="btn btn-primary">
                  <ShieldAlert size={14} aria-hidden="true" /> Grant Expiring Waiver
                </button>
              </form>
              {workspace.waivers.map((w) => (
                <div
                  key={w.id}
                  className={w.status === 'ACTIVE' ? 'waived-surface' : 'surface-card'}
                  style={{ padding: '10px', borderRadius: '10px' }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span>
                      <strong>{w.status}</strong> · States: {w.waivedStates.join(', ')} · Expires{' '}
                      {formatDateShort(w.expiresAt)}
                    </span>
                    {w.status === 'ACTIVE' && (
                      <button
                        type="button"
                        className="btn btn-danger"
                        onClick={() =>
                          void runAction('Revoking waiver...', () =>
                            callResolver('revokeWaiver', {
                              scenarioId: workspace.scenario.id,
                              waiverId: w.id,
                            }),
                          )
                        }
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                  <div
                    style={{ fontSize: '12px', color: 'var(--text-300)', marginBlockStart: '4px' }}
                  >
                    {w.reason}
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'outcomes' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ fontSize: '13px', color: 'var(--text-300)' }}>
                {workspace.outcomeSummary.message}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction('Linking post-release outcome...', () =>
                    callResolver('linkOutcome', {
                      scenarioId: workspace.scenario.id,
                      issueKey: outcomeIssueKey,
                      kind: outcomeKind,
                      summary: outcomeSummary,
                    }),
                  );
                  setOutcomeIssueKey('');
                  setOutcomeSummary('');
                }}
                style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}
              >
                <input
                  placeholder="Incident/Hotfix key"
                  value={outcomeIssueKey}
                  onChange={(e) => setOutcomeIssueKey(e.target.value)}
                  required
                  style={{
                    padding: '8px',
                    borderRadius: '10px',
                    border: '1px solid rgba(150,185,235,0.2)',
                    background: 'var(--ink-900)',
                    color: 'var(--text-100)',
                  }}
                />
                <select
                  aria-label="Outcome kind"
                  value={outcomeKind}
                  onChange={(e) => setOutcomeKind(e.target.value as typeof outcomeKind)}
                  style={{
                    padding: '8px',
                    borderRadius: '10px',
                    border: '1px solid rgba(150,185,235,0.2)',
                    background: 'var(--ink-900)',
                    color: 'var(--text-100)',
                  }}
                >
                  <option value="INCIDENT">INCIDENT</option>
                  <option value="ROLLBACK">ROLLBACK</option>
                  <option value="HOTFIX">HOTFIX</option>
                </select>
                <input
                  placeholder="Outcome summary"
                  value={outcomeSummary}
                  onChange={(e) => setOutcomeSummary(e.target.value)}
                  required
                  style={{
                    flex: 1,
                    padding: '8px',
                    borderRadius: '10px',
                    border: '1px solid rgba(150,185,235,0.2)',
                    background: 'var(--ink-900)',
                    color: 'var(--text-100)',
                  }}
                />
                <button type="submit" className="btn btn-primary">
                  Link Outcome
                </button>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
