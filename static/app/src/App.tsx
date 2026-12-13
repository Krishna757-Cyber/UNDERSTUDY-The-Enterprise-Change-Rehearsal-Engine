import React, { useEffect } from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  Compass,
  Film,
  FolderKanban,
  Grid,
  Menu,
  PlaySquare,
  Scale,
  Settings,
  Sparkles,
  Users,
  Wrench,
} from 'lucide-react';
import { STRINGS } from './i18n/en';
import { useAppStore, type ScreenRoute } from './state/useAppStore';
import {
  CapabilityBadge,
  VerdictChip,
  formatCountdownDays,
} from './components/BackstagePrimitives';
import { CommandPalette, JudgePathOverlay } from './components/JudgeAndPalette';
import { StageScreen } from './screens/StageScreen';
import { VerdictScreen } from './screens/VerdictScreen';
import { TruthScreen } from './screens/TruthScreen';
import { ReachScreen, ReplayScreen } from './screens/ReachScreens';
import { ContinuityScreen } from './screens/ContinuityScreen';
import { RepairsScreen } from './screens/RepairsScreen';
import { ScenariosScreen } from './screens/ScenariosScreen';
import { SettingsScreen, StageManagerConsoleScreen } from './screens/OperationsScreens';
import { StoryModeScreen } from './screens/StoryModeScreen';
import type { QualityTier } from './api/types';

const NAV_ITEMS: Array<{
  route: ScreenRoute;
  label: string;
  icon: React.ComponentType<{ size?: number }>;
}> = [
  { route: 'stage', label: STRINGS.nav.stage, icon: Sparkles },
  { route: 'verdict', label: STRINGS.nav.verdict, icon: Scale },
  { route: 'scenarios', label: STRINGS.nav.scenarios, icon: FolderKanban },
  { route: 'truth', label: STRINGS.nav.truth, icon: Activity },
  { route: 'reach', label: STRINGS.nav.reach, icon: Grid },
  { route: 'replay', label: STRINGS.nav.replay, icon: PlaySquare },
  { route: 'continuity', label: STRINGS.nav.continuity, icon: Users },
  { route: 'repairs', label: STRINGS.nav.repairs, icon: Wrench },
  { route: 'stage-manager', label: STRINGS.nav.stageManager, icon: Bot },
  { route: 'settings', label: STRINGS.nav.settings, icon: Settings },
  { route: 'story', label: STRINGS.nav.story, icon: Film },
];

export const App: React.FC = () => {
  const {
    route,
    setRoute,
    bootstrap,
    workspace,
    activeScenarioId,
    selectScenario,
    loadBootstrap,
    setQualityTier,
    railCollapsed,
    setRailCollapsed,
    setCommandPaletteOpen,
    judgePathOpen,
    setJudgePathOpen,
    busyLabel,
    error,
    clearError,
    liveAnnouncement,
    hypotheticalVerdict,
  } = useAppStore();

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  const activeWaiver = workspace?.waivers.find(
    (w) => w.status === 'ACTIVE' && Date.parse(w.expiresAt) > Date.now(),
  );
  const displayedVerdict = hypotheticalVerdict ?? workspace?.verdict;
  const qualityTier = bootstrap?.settings.qualityTier ?? 'Balanced';

  return (
    <div className="app-shell">
      <div aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </div>

      {/* Left Navigation Rail */}
      <nav
        aria-label="Primary Understudy Navigation"
        style={{
          inlineSize: railCollapsed ? '64px' : '220px',
          backgroundColor: 'var(--ink-950)',
          borderInlineEnd: '1px solid rgba(150,185,235,0.12)',
          display: 'flex',
          flexDirection: 'column',
          padding: '12px',
          gap: '6px',
          transition: 'inline-size var(--dur-200) var(--ease-out)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBlockEnd: '10px',
          }}
        >
          {!railCollapsed && (
            <div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '24px', lineHeight: 1 }}>
                {STRINGS.appName}
              </div>
              <div className="cue-label" style={{ fontSize: '9px' }}>
                Rehearsal Engine
              </div>
            </div>
          )}
          <button
            type="button"
            className="btn"
            aria-label={railCollapsed ? 'Expand navigation' : 'Collapse navigation'}
            onClick={() => setRailCollapsed(!railCollapsed)}
            style={{ padding: '6px 8px' }}
          >
            <Menu size={15} aria-hidden="true" />
          </button>
        </div>

        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = route === item.route;
          return (
            <button
              key={item.route}
              type="button"
              onClick={() => setRoute(item.route)}
              aria-current={active ? 'page' : undefined}
              title={item.label}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                paddingInline: '10px',
                paddingBlock: '8px',
                borderRadius: '10px',
                border: active ? '1px solid rgba(54,217,255,0.45)' : '1px solid transparent',
                backgroundColor: active ? 'rgba(54,217,255,0.12)' : 'transparent',
                color: active ? 'var(--text-100)' : 'var(--text-300)',
                cursor: 'pointer',
                fontSize: '13px',
                fontWeight: active ? 600 : 500,
                textAlign: 'start',
              }}
            >
              <Icon size={16} aria-hidden="true" />
              {!railCollapsed && <span>{item.label}</span>}
            </button>
          );
        })}
      </nav>

      {/* Main Content Column */}
      <div className="app-main">
        <header
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            paddingInline: '20px',
            paddingBlock: '10px',
            backgroundColor: 'var(--ink-950)',
            borderBottom: '1px solid rgba(150,185,235,0.12)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <label htmlFor="scenario-select" className="sr-only">
              Active Scenario
            </label>
            <select
              id="scenario-select"
              value={activeScenarioId ?? ''}
              onChange={(e) => e.target.value && void selectScenario(e.target.value)}
              style={{
                padding: '6px 10px',
                borderRadius: '10px',
                border: '1px solid rgba(150,185,235,0.2)',
                backgroundColor: 'var(--ink-850)',
                color: 'var(--text-100)',
                fontSize: '13px',
              }}
            >
              {bootstrap?.scenarios.length ? (
                bootstrap.scenarios.map((s) => (
                  <option key={s.scenario.id} value={s.scenario.id}>
                    {s.scenario.title} ({s.scenario.kind})
                  </option>
                ))
              ) : (
                <option value="">No scenarios yet</option>
              )}
            </select>

            {displayedVerdict && (
              <VerdictChip
                overall={displayedVerdict.overall}
                waiver={activeWaiver}
                hypothetical={Boolean(hypotheticalVerdict)}
              />
            )}

            {workspace?.scenario.targetDate && (
              <span className="cue-label">
                Runway {formatCountdownDays(workspace.scenario.targetDate)}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {(bootstrap?.capabilities ?? [])
              .filter((c) => ['JIRA_REST', 'TEAMWORK_GRAPH', 'FORGE_LLM'].includes(c.capability))
              .map((c) => (
                <CapabilityBadge
                  key={c.capability}
                  capability={
                    c.capability === 'JIRA_REST'
                      ? 'JIRA'
                      : c.capability === 'TEAMWORK_GRAPH'
                        ? 'TWG'
                        : 'LLM'
                  }
                  state={c.state}
                  detail={c.detail}
                />
              ))}

            <label htmlFor="quality-select" className="sr-only">
              Visual Quality
            </label>
            <select
              id="quality-select"
              value={qualityTier}
              onChange={(e) => void setQualityTier(e.target.value as QualityTier)}
              style={{
                padding: '5px 8px',
                borderRadius: '10px',
                border: '1px solid rgba(150,185,235,0.2)',
                backgroundColor: 'var(--ink-850)',
                color: 'var(--text-100)',
                fontSize: '12px',
              }}
            >
              {STRINGS.qualityTiers.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            <button
              type="button"
              className="btn"
              onClick={() => setCommandPaletteOpen(true)}
              aria-label="Open Command Palette"
            >
              Cmd/Ctrl+K
            </button>

            <button
              type="button"
              className={`btn ${judgePathOpen ? 'btn-primary' : ''}`}
              onClick={() => setJudgePathOpen(!judgePathOpen)}
            >
              <Compass size={14} aria-hidden="true" /> {STRINGS.nav.judgePath}
            </button>
          </div>
        </header>

        {bootstrap?.capabilities.some((c) => c.detail.includes('Localhost Dev Sandbox')) && (
          <div
            role="status"
            style={{
              paddingInline: '20px',
              paddingBlock: '6px',
              backgroundColor: 'rgba(102,140,255,0.12)',
              borderBottom: '1px solid rgba(102,140,255,0.28)',
              fontSize: '12px',
              color: 'var(--text-300)',
              display: 'flex',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '8px',
            }}
          >
            <span>
              <strong>Localhost Dev Sandbox:</strong> Running real Understudy engines against an
              isolated in-memory workspace (FALLBACK mode; not connected to Atlassian Cloud).
            </span>
            <a
              href="/trailer"
              target="_blank"
              rel="noreferrer"
              style={{ color: 'var(--accent-cyan)', textDecoration: 'underline' }}
            >
              Open P16 Trailer Preview
            </a>
          </div>
        )}

        {busyLabel && (
          <div
            role="status"
            style={{
              paddingInline: '20px',
              paddingBlock: '8px',
              backgroundColor: 'rgba(54,217,255,0.12)',
              borderBottom: '1px solid rgba(54,217,255,0.3)',
              fontSize: '13px',
            }}
          >
            <CheckCircle2
              size={14}
              aria-hidden="true"
              style={{ marginInlineEnd: '8px', verticalAlign: 'middle' }}
            />
            {busyLabel}
          </div>
        )}

        {error && (
          <div
            role="alert"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              paddingInline: '20px',
              paddingBlock: '8px',
              backgroundColor: 'rgba(255,83,100,0.14)',
              borderBottom: '1px solid rgba(255,83,100,0.45)',
              fontSize: '13px',
            }}
          >
            <span>{error}</span>
            <button type="button" className="btn" onClick={clearError}>
              Dismiss
            </button>
          </div>
        )}

        <main className="app-scroll-container">
          {route === 'stage' && <StageScreen />}
          {route === 'verdict' && <VerdictScreen />}
          {route === 'scenarios' && <ScenariosScreen />}
          {route === 'truth' && <TruthScreen />}
          {route === 'reach' && <ReachScreen />}
          {route === 'replay' && <ReplayScreen />}
          {route === 'continuity' && <ContinuityScreen />}
          {route === 'repairs' && <RepairsScreen />}
          {route === 'stage-manager' && <StageManagerConsoleScreen />}
          {route === 'settings' && <SettingsScreen />}
          {route === 'story' && <StoryModeScreen />}
        </main>
      </div>

      <JudgePathOverlay />
      <CommandPalette />
    </div>
  );
};

export default App;
