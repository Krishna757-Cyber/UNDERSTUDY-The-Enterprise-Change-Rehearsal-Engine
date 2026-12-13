import React, { useState } from 'react';
import { Check, Plus, RefreshCw } from 'lucide-react';
import { callResolver } from '../api/bridgeClient';
import { useAppStore } from '../state/useAppStore';
import {
  EmptyStatePanel,
  SkeletonPanel,
  SourceChip,
  formatDateShort,
  stateColorVar,
} from '../components/BackstagePrimitives';

export const TruthScreen: React.FC = () => {
  const { workspace, loading, runAction } = useAppStore();
  const [claimText, setClaimText] = useState('');
  const [criticality, setCriticality] = useState<'CRITICAL' | 'IMPORTANT' | 'ROUTINE'>('CRITICAL');
  const [ruleType, setRuleType] = useState<
    'ISSUE_STATUS_IN' | 'APPROVAL_GRANTED' | 'OWNER_ASSIGNED' | 'PAGE_SECTION_CONTAINS'
  >('ISSUE_STATUS_IN');
  const [target, setTarget] = useState('');
  const [expected, setExpected] = useState('Done');

  if (loading && !workspace) return <SkeletonPanel lines={6} />;
  if (!workspace) {
    return (
      <EmptyStatePanel
        title="No scenario selected"
        detail="Select or seed a scenario to inspect claims, deterministic rules, and drift events."
      />
    );
  }

  const handleAddClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!claimText.trim() || !target.trim()) return;
    const id = `rule-${Date.now()}`;
    const rule =
      ruleType === 'ISSUE_STATUS_IN'
        ? {
            id,
            type: 'ISSUE_STATUS_IN',
            issueKey: target.trim(),
            allowedStatuses: expected
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
          }
        : ruleType === 'APPROVAL_GRANTED'
          ? {
              id,
              type: 'APPROVAL_GRANTED',
              issueKey: target.trim(),
              approvedStatuses: ['Done', 'Approved'],
              approvedLabels: ['approved'],
              requiredApproverAccountIds: [],
              approvalWindowDays: 2,
            }
          : ruleType === 'OWNER_ASSIGNED'
            ? { id, type: 'OWNER_ASSIGNED', issueKey: target.trim() }
            : {
                id,
                type: 'PAGE_SECTION_CONTAINS',
                pageId: target.trim(),
                sectionHeading: 'Assumptions',
                requiredSubstring: expected.trim(),
              };

    await runAction('Adding claim rule...', () =>
      callResolver('addClaimRule', {
        scenarioId: workspace.scenario.id,
        text: claimText.trim(),
        criticality,
        rule,
      }),
    );
    setClaimText('');
    setTarget('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div
        className="surface-card"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div>
          <div className="cue-label">Truth Engine · Claims, Approvals & Drift</div>
          <h1 style={{ margin: '4px 0 0 0', fontSize: '20px' }}>
            {workspace.verdict.axes.truth.summaryCount}
          </h1>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() =>
            void runAction('Checking all claims...', () =>
              callResolver('recheckTruth', { scenarioId: workspace.scenario.id }),
            )
          }
        >
          <RefreshCw size={14} aria-hidden="true" /> Re-check now
        </button>
      </div>

      <div className="surface-card" style={{ overflowX: 'auto' }}>
        <h2 style={{ margin: '0 0 12px 0', fontSize: '16px' }}>Tracked Claims & Approvals</h2>
        <table style={{ inlineSize: '100%', borderCollapse: 'collapse', textAlign: 'start' }}>
          <thead>
            <tr
              style={{
                borderBottom: '1px solid rgba(150,185,235,0.14)',
                color: 'var(--text-300)',
                fontSize: '12px',
              }}
            >
              <th style={{ padding: '8px' }}>Claim</th>
              <th style={{ padding: '8px' }}>Criticality</th>
              <th style={{ padding: '8px' }}>Rule</th>
              <th style={{ padding: '8px' }}>Status</th>
              <th style={{ padding: '8px' }}>Last Check</th>
              <th style={{ padding: '8px' }}>Action</th>
            </tr>
          </thead>
          <tbody className="tabular-data">
            {workspace.claims.map((c) => {
              const approvalRule = c.rules.find((r) => r.type === 'APPROVAL_GRANTED');
              const pageRevRule = c.rules.find((r) => r.type === 'PAGE_UNCHANGED_SINCE_REVISION');
              const issueKey =
                typeof approvalRule?.issueKey === 'string' ? approvalRule.issueKey : undefined;
              const statusColor =
                c.status === 'HOLDS'
                  ? 'var(--state-go)'
                  : c.status === 'BROKEN'
                    ? 'var(--state-hold)'
                    : c.status === 'AT_RISK'
                      ? 'var(--state-review)'
                      : 'var(--state-insufficient)';
              return (
                <tr key={c.id} style={{ borderBottom: '1px solid rgba(150,185,235,0.08)' }}>
                  <td style={{ padding: '8px' }}>
                    <div style={{ fontWeight: 500 }}>{c.text}</div>
                    {c.lastDetail && (
                      <div style={{ fontSize: '12px', color: 'var(--text-300)' }}>
                        {c.lastDetail}
                      </div>
                    )}
                  </td>
                  <td style={{ padding: '8px' }} className="mono-id">
                    {c.criticality}
                  </td>
                  <td style={{ padding: '8px' }} className="mono-id">
                    {c.rules.map((r) => r.type).join(', ')}
                  </td>
                  <td style={{ padding: '8px', color: statusColor, fontWeight: 600 }}>
                    {c.status}
                  </td>
                  <td style={{ padding: '8px', color: 'var(--text-300)' }}>
                    {formatDateShort(c.lastCheckedAt)}
                  </td>
                  <td style={{ padding: '8px' }}>
                    {approvalRule && issueKey && c.status !== 'HOLDS' && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() =>
                          void runAction(`Granting release approval on ${issueKey}...`, () =>
                            callResolver('grantIssueApproval', {
                              scenarioId: workspace.scenario.id,
                              issueKey,
                            }),
                          )
                        }
                      >
                        <Check size={14} aria-hidden="true" /> Grant Approval
                      </button>
                    )}
                    {pageRevRule && c.status !== 'HOLDS' && (
                      <button
                        type="button"
                        className="btn"
                        onClick={() =>
                          void runAction('Re-confirming reviewed page revision baseline...', () =>
                            callResolver('reconfirmClaimBaseline', {
                              scenarioId: workspace.scenario.id,
                              claimId: c.id,
                            }),
                          )
                        }
                      >
                        <Check size={14} aria-hidden="true" /> Re-confirm Revision
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <form
        className="surface-card"
        onSubmit={handleAddClaim}
        style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
      >
        <div className="cue-label">Add Deterministic Claim Rule</div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '10px',
          }}
        >
          <input
            aria-label="Claim statement"
            placeholder="Claim (e.g., Security sign-off Done)"
            value={claimText}
            onChange={(e) => setClaimText(e.target.value)}
            style={{
              padding: '8px',
              borderRadius: '10px',
              border: '1px solid rgba(150,185,235,0.2)',
              background: 'var(--ink-900)',
              color: 'var(--text-100)',
            }}
          />
          <select
            aria-label="Criticality"
            value={criticality}
            onChange={(e) => setCriticality(e.target.value as 'CRITICAL' | 'IMPORTANT' | 'ROUTINE')}
            style={{
              padding: '8px',
              borderRadius: '10px',
              border: '1px solid rgba(150,185,235,0.2)',
              background: 'var(--ink-900)',
              color: 'var(--text-100)',
            }}
          >
            <option value="CRITICAL">CRITICAL</option>
            <option value="IMPORTANT">IMPORTANT</option>
            <option value="ROUTINE">ROUTINE</option>
          </select>
          <select
            aria-label="Rule type"
            value={ruleType}
            onChange={(e) => setRuleType(e.target.value as typeof ruleType)}
            style={{
              padding: '8px',
              borderRadius: '10px',
              border: '1px solid rgba(150,185,235,0.2)',
              background: 'var(--ink-900)',
              color: 'var(--text-100)',
            }}
          >
            <option value="ISSUE_STATUS_IN">ISSUE_STATUS_IN</option>
            <option value="APPROVAL_GRANTED">APPROVAL_GRANTED</option>
            <option value="OWNER_ASSIGNED">OWNER_ASSIGNED</option>
            <option value="PAGE_SECTION_CONTAINS">PAGE_SECTION_CONTAINS</option>
          </select>
          <input
            aria-label="Target issue key or Confluence page ID"
            placeholder="Target (e.g. PAY-2 or 123456)"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            style={{
              padding: '8px',
              borderRadius: '10px',
              border: '1px solid rgba(150,185,235,0.2)',
              background: 'var(--ink-900)',
              color: 'var(--text-100)',
            }}
          />
          <input
            aria-label="Expected status or substring"
            placeholder="Expected (e.g. Done,Approved)"
            value={expected}
            onChange={(e) => setExpected(e.target.value)}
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
            <Plus size={14} aria-hidden="true" /> Add Claim Rule
          </button>
        </div>
      </form>

      <div className="surface-card">
        <div className="cue-label" style={{ marginBlockEnd: '10px' }}>
          De-duplicated Drift Timeline ({workspace.driftEvents.length})
        </div>
        {workspace.driftEvents.length === 0 ? (
          <p style={{ color: 'var(--text-300)', margin: 0 }}>No drift events recorded yet.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {workspace.driftEvents.map((d) => (
              <article
                key={d.id}
                style={{
                  padding: '12px',
                  borderRadius: '10px',
                  backgroundColor: 'var(--ink-900)',
                  border: `1px solid ${stateColorVar(d.classification === 'CONFIRMED_INVALIDATION' ? 'HOLD' : d.classification === 'POTENTIAL_DRIFT' ? 'REVIEW' : 'NOT_ASSESSED')}`,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '8px',
                  }}
                >
                  <span className="mono-id">{d.classification}</span>
                  <span style={{ fontSize: '12px', color: 'var(--text-300)' }}>
                    {formatDateShort(d.time)}
                  </span>
                </div>
                <div style={{ fontWeight: 600, marginBlockStart: '4px' }}>{d.whatChanged}</div>
                <p style={{ margin: '4px 0', fontSize: '13px', color: 'var(--text-300)' }}>
                  {d.whyItMatters}
                </p>
                <div style={{ fontSize: '12px', color: 'var(--text-300)' }}>
                  Confidence: {d.confidence} · Limits: {d.limits}
                </div>
                <div style={{ fontSize: '12px', marginBlockStart: '4px' }}>
                  Next step: {d.nextStep}
                </div>
                <div
                  style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBlockStart: '8px' }}
                >
                  <SourceChip source={d.source} />
                  <span className="mono-id" style={{ color: 'var(--text-300)' }}>
                    fp:{d.fingerprint.slice(0, 10)}
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
