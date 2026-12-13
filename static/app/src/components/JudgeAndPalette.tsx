import React, { useEffect, useState } from 'react';
import { CheckCircle2, Circle, Compass, Search, X } from 'lucide-react';
import { callResolver } from '../api/bridgeClient';
import { useAppStore, type ScreenRoute } from '../state/useAppStore';

export const JudgePathOverlay: React.FC = () => {
  const {
    judgePathOpen,
    setJudgePathOpen,
    bootstrap,
    workspace,
    setRoute,
    selectScenario,
    runAction,
  } = useAppStore();

  if (!judgePathOpen) return null;

  const seeded = Boolean(bootstrap?.seedManifest);
  const driftApplied = Boolean(bootstrap?.seedManifest?.driftApplied);
  const hasRuns = (workspace?.runs.length ?? 0) > 0;
  const hasFailed = workspace?.runs.some((r) => r.outcome.startsWith('FAIL')) ?? false;
  const hasAppliedRepair = workspace?.repairs.some((r) => r.status === 'APPLIED') ?? false;
  const approvalGranted =
    workspace?.claims.some(
      (c) => c.rules.some((r) => r.type === 'APPROVAL_GRANTED') && c.status === 'HOLDS',
    ) ?? false;
  const isGo = workspace?.verdict.overall === 'GO';
  const hasReport = (workspace?.reports.length ?? 0) > 0;

  const steps = [
    {
      label: '1. Load [Understudy Demo] workspace',
      done: seeded,
      actionLabel: seeded ? 'Loaded' : 'Load Demo',
      onClick: () =>
        void runAction('Seeding [Understudy Demo]...', () => callResolver('loadDemoWorkspace')),
    },
    {
      label: '2. Apply real Confluence drift change & check Truth',
      done: driftApplied,
      actionLabel: 'Apply Demo Change',
      onClick: () =>
        void runAction('Applying demo change...', () => callResolver('applyDemoDrift')),
    },
    {
      label: '3. Run audience rehearsals (reveals real gaps -> HOLD)',
      done: hasRuns,
      actionLabel: 'Run Rehearsals',
      onClick: () => {
        if (!workspace) return;
        void runAction('Running rehearsals...', () =>
          callResolver('runRehearsals', { scenarioId: workspace.scenario.id }),
        );
      },
    },
    {
      label: '4. Inspect Consequences & Path to Go on Verdict / Stage',
      done: hasFailed || isGo,
      actionLabel: 'Open Verdict',
      onClick: () => setRoute('verdict'),
    },
    {
      label: '5. Draft, approve & apply Repairs (re-runs automatically)',
      done: hasAppliedRepair,
      actionLabel: 'Open Repairs',
      onClick: () => setRoute('repairs'),
    },
    {
      label: '6. Grant human release approval (verdict flips to GO)',
      done: approvalGranted && isGo,
      actionLabel: 'Open Truth & Approvals',
      onClick: () => setRoute('truth'),
    },
    {
      label: '7. Generate deterministic Readiness Report',
      done: hasReport,
      actionLabel: 'Generate Report',
      onClick: () => {
        if (!workspace) return;
        void runAction('Generating Readiness Report...', () =>
          callResolver('generateReadinessReport', { scenarioId: workspace.scenario.id }),
        );
      },
    },
    {
      label: '8. Optional: Rehearse Pre-Commit Change Request (PROPOSED_CHANGE)',
      done: bootstrap?.scenarios.some((s) => s.scenario.kind === 'PROPOSED_CHANGE') ?? false,
      actionLabel: 'Rehearse Change Request',
      onClick: async () => {
        const key = bootstrap?.seedManifest?.changeRequestIssueKey;
        if (!key) return;
        const created = await runAction('Creating pre-commit scenario...', () =>
          callResolver<{ id: string }>('createPreCommitFromIssue', { issueKey: key }),
        );
        if (created) await selectScenario(created.id);
      },
    },
    {
      label: '9. Optional: Test Gate DRY RUN & Offline Benchmark in Settings',
      done: false,
      actionLabel: 'Open Settings',
      onClick: () => setRoute('settings'),
    },
  ];

  return (
    <aside
      role="dialog"
      aria-label="Judge Verification Path"
      className="overlay-glass"
      style={{
        position: 'fixed',
        insetInlineEnd: '20px',
        insetBlockStart: '68px',
        inlineSize: 'min(420px, calc(100vw - 32px))',
        maxBlockSize: 'calc(100vh - 96px)',
        overflowY: 'auto',
        padding: '18px',
        zIndex: 50,
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBlockEnd: '12px',
        }}
      >
        <div className="cue-label" style={{ color: 'var(--accent-cyan)' }}>
          <Compass
            size={13}
            aria-hidden="true"
            style={{ marginInlineEnd: '6px', verticalAlign: 'middle' }}
          />
          Judge Path (Live State Ticks)
        </div>
        <button
          type="button"
          className="btn"
          aria-label="Close Judge Path"
          onClick={() => setJudgePathOpen(false)}
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {steps.map((s) => (
          <div
            key={s.label}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '8px',
              padding: '8px',
              borderRadius: '10px',
              backgroundColor: 'rgba(8,11,18,0.72)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px' }}>
              {s.done ? (
                <CheckCircle2
                  size={14}
                  style={{ color: 'var(--state-go)', flexShrink: 0 }}
                  aria-hidden="true"
                />
              ) : (
                <Circle
                  size={14}
                  style={{ color: 'var(--text-300)', flexShrink: 0 }}
                  aria-hidden="true"
                />
              )}
              <span>{s.label}</span>
            </div>
            <button
              type="button"
              className="btn"
              onClick={s.onClick}
              style={{ fontSize: '11px', padding: '4px 8px' }}
            >
              {s.actionLabel}
            </button>
          </div>
        ))}
      </div>
    </aside>
  );
};

export const CommandPalette: React.FC = () => {
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    setRoute,
    setJudgePathOpen,
    setPlotMode,
    plotMode,
  } = useAppStore();
  const [query, setQuery] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(!commandPaletteOpen);
      }
      if (e.key === 'Escape' && commandPaletteOpen) {
        setCommandPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [commandPaletteOpen, setCommandPaletteOpen]);

  if (!commandPaletteOpen) return null;

  const commands: Array<{ label: string; run: () => void }> = [
    ...(
      [
        ['Go to Stage', 'stage'],
        ['Go to Verdict & Path to Go', 'verdict'],
        ['Go to Scenarios', 'scenarios'],
        ['Go to Truth & Drift', 'truth'],
        ['Go to Reach Matrix', 'reach'],
        ['Go to Rehearsal Replay', 'replay'],
        ['Go to Continuity', 'continuity'],
        ['Go to Repairs Queue', 'repairs'],
        ['Go to Stage Manager Console', 'stage-manager'],
        ['Go to Settings, Gate & Benchmark', 'settings'],
        ['Go to Story Mode', 'story'],
      ] as Array<[string, ScreenRoute]>
    ).map(([label, route]) => ({
      label,
      run: () => {
        setRoute(route);
        setCommandPaletteOpen(false);
      },
    })),
    {
      label: 'Toggle Judge Path Overlay',
      run: () => {
        setJudgePathOpen(true);
        setCommandPaletteOpen(false);
      },
    },
    {
      label: `Switch Stage to ${plotMode === '3d' ? '2D Plot' : '3D Stage'}`,
      run: () => {
        setPlotMode(plotMode === '3d' ? '2d' : '3d');
        setCommandPaletteOpen(false);
      },
    },
  ].filter((c) => c.label.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <div
      role="dialog"
      aria-label="Command Palette"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(5,7,12,0.72)',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'flex-start',
        paddingBlockStart: '12vh',
        zIndex: 60,
      }}
      onClick={() => setCommandPaletteOpen(false)}
    >
      <div
        className="overlay-glass"
        style={{ inlineSize: 'min(520px, 92vw)', padding: '16px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBlockEnd: '12px' }}>
          <Search size={16} aria-hidden="true" style={{ color: 'var(--accent-cyan)' }} />
          <input
            autoFocus
            aria-label="Command search"
            placeholder="Jump to screen or action..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{
              flex: 1,
              background: 'transparent',
              border: 'none',
              color: 'var(--text-100)',
              fontSize: '15px',
              outline: 'none',
            }}
          />
          <button type="button" className="btn" onClick={() => setCommandPaletteOpen(false)}>
            Esc
          </button>
        </div>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
            maxBlockSize: '300px',
            overflowY: 'auto',
          }}
        >
          {commands.map((c) => (
            <button
              key={c.label}
              type="button"
              onClick={c.run}
              className="btn"
              style={{ justifyContent: 'flex-start', border: 'none', background: 'transparent' }}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
