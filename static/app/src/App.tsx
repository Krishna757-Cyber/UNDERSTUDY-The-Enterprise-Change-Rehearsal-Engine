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
  PlayCircle,
  PlaySquare,
  Server,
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
  UnderstudyBrandMark,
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
        className="cosmic-nav-rail"
        style={{
          inlineSize: railCollapsed ? '68px' : '226px',
          display: 'flex',
          flexDirection: 'column',
          padding: '14px 12px',
          gap: '5px',
          transition: 'inline-size var(--dur-200) var(--ease-out)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: railCollapsed ? 'center' : 'space-between',
            marginBlockEnd: '12px',
            gap: '8px',
          }}
        >
          {!railCollapsed && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <UnderstudyBrandMark />
              <div>
                <div
                  style={{ fontFamily: 'var(--font-display)', fontSize: '23px', lineHeight: 0.95 }}
                >
                  {STRINGS.appName}
                </div>
                <div
                  className="cue-label"
                  style={{ fontSize: '8.5px', color: '#A5B4FC', marginTop: '2px' }}
                >
                  Rehearsal Engine
                </div>
              </div>
            </div>
          )}
          <button
            type="button"
            className="cosmic-pill-btn"
            aria-label={railCollapsed ? 'Expand navigation' : 'Collapse navigation'}
            onClick={() => setRailCollapsed(!railCollapsed)}
            style={{ padding: '6px 8px' }}
          >
            <Menu size={14} aria-hidden="true" />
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
              className={`nav-rail-btn ${active ? 'is-active' : ''}`}
            >
              <Icon size={16} aria-hidden="true" />
              {!railCollapsed && <span>{item.label}</span>}
            </button>
          );
        })}

        {!railCollapsed && (
          <div className="nav-cosmic-silhouette" aria-hidden="true">
            <svg
              width="100%"
              height="104"
              viewBox="0 0 200 104"
              fill="none"
              preserveAspectRatio="none"
            >
              <defs>
                <radialGradient id="railGlowOrb" cx="44%" cy="54%" r="48%">
                  <stop offset="0%" stopColor="#F0ABFC" stopOpacity="0.85" />
                  <stop offset="45%" stopColor="#8B5CF6" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#05070C" stopOpacity="0" />
                </radialGradient>
                <linearGradient
                  id="railRidgeGrad"
                  x1="0"
                  y1="68"
                  x2="200"
                  y2="104"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset="0%" stopColor="#0F172A" />
                  <stop offset="100%" stopColor="#05070C" />
                </linearGradient>
              </defs>
              <circle cx="88" cy="54" r="46" fill="url(#railGlowOrb)" />
              <circle
                cx="88"
                cy="48"
                r="18"
                fill="rgba(216, 180, 254, 0.25)"
                stroke="rgba(167, 139, 250, 0.55)"
                strokeWidth="1"
              />
              <ellipse
                cx="88"
                cy="49"
                rx="34"
                ry="7"
                transform="rotate(-14 88 49)"
                stroke="rgba(56, 189, 248, 0.45)"
                strokeWidth="1"
              />
              <path
                d="M0 90 L28 72 L52 80 L84 62 L114 78 L148 66 L176 82 L200 74 V104 H0 Z"
                fill="url(#railRidgeGrad)"
              />
              <path
                d="M0 90 L28 72 L52 80 L84 62 L114 78 L148 66 L176 82 L200 74"
                stroke="rgba(139, 92, 246, 0.45)"
                strokeWidth="1"
              />
            </svg>
          </div>
        )}
      </nav>

      {/* Main Content Column */}
      <div className="app-main">
        <header className="cosmic-top-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <label htmlFor="scenario-select" className="sr-only">
              Active Scenario
            </label>
            <select
              id="scenario-select"
              className="cosmic-select"
              value={activeScenarioId ?? ''}
              onChange={(e) => e.target.value && void selectScenario(e.target.value)}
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
              className="cosmic-select"
              value={qualityTier}
              onChange={(e) => void setQualityTier(e.target.value as QualityTier)}
              style={{ fontSize: '12px', paddingBlock: '5px' }}
            >
              {STRINGS.qualityTiers.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            <button
              type="button"
              className="cosmic-pill-btn"
              onClick={() => setCommandPaletteOpen(true)}
              aria-label="Open Command Palette"
            >
              Cmd/Ctrl+K
            </button>

            <button
              type="button"
              className={`cosmic-pill-btn ${judgePathOpen ? 'is-active' : ''}`}
              onClick={() => setJudgePathOpen(!judgePathOpen)}
            >
              <Compass size={14} aria-hidden="true" /> {STRINGS.nav.judgePath}
            </button>
          </div>
        </header>

        {bootstrap?.capabilities.some((c) => c.detail.includes('Localhost Dev Sandbox')) && (
          <div role="status" className="cosmic-sandbox-banner">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
              <Server size={14} aria-hidden="true" style={{ color: '#60A5FA', flexShrink: 0 }} />
              <span>
                <strong style={{ color: '#F3F7FC' }}>Localhost Dev Sandbox:</strong> Running real
                Understudy engines against an isolated in-memory workspace (FALLBACK mode; not
                connected to Atlassian Cloud).
              </span>
            </span>
            <a href="/trailer" target="_blank" rel="noreferrer" className="cosmic-trailer-link">
              <PlayCircle size={13} aria-hidden="true" />
              <span>Open P16 Trailer Preview</span>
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
