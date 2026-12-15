import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bell,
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
  User,
  Users,
  Wrench,
} from 'lucide-react';
import { STRINGS } from './i18n/en';
import { useAppStore, type ScreenRoute } from './state/useAppStore';
import {
  CapabilityBadge,
  CosmicShellBackdrop,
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
import { usePointerSheen } from './utils/motion';
import { IS_VERCEL_SANDBOX } from './api/bridgeClient';
import { VercelLandingScreen } from './screens/VercelLandingScreen';
import cosmicRailExplorerUrl from './assets/cosmic-rail-explorer.webp';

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

interface ScreenBoundaryProps {
  routeKey: string;
  onFallback2D: () => void;
  children: React.ReactNode;
}

interface ScreenBoundaryState {
  errorMessage: string | null;
}

class ScreenErrorBoundary extends React.Component<ScreenBoundaryProps, ScreenBoundaryState> {
  state: ScreenBoundaryState = { errorMessage: null };

  static getDerivedStateFromError(error: Error): ScreenBoundaryState {
    return { errorMessage: error.message || 'Unexpected render error' };
  }

  componentDidUpdate(prevProps: ScreenBoundaryProps): void {
    if (prevProps.routeKey !== this.props.routeKey && this.state.errorMessage) {
      this.setState({ errorMessage: null });
    }
  }

  render(): React.ReactNode {
    if (this.state.errorMessage) {
      return (
        <div
          className="surface-card"
          role="alert"
          style={{ maxInlineSize: '640px', margin: '24px auto' }}
        >
          <div className="cue-label" style={{ color: '#FF5364' }}>
            RENDER RECOVERY
          </div>
          <h2 style={{ margin: '8px 0 6px', fontSize: '18px' }}>Screen interrupted</h2>
          <p style={{ margin: '0 0 14px', fontSize: '13px', color: 'var(--text-300)' }}>
            {this.state.errorMessage}
          </p>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => this.setState({ errorMessage: null })}
            >
              Retry Screen
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                this.props.onFallback2D();
                this.setState({ errorMessage: null });
              }}
            >
              Switch to 2D Plot
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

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
    setPlotMode,
  } = useAppStore();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sandboxEntered, setSandboxEntered] = useState(() => {
    if (!IS_VERCEL_SANDBOX || typeof window === 'undefined') return true;
    return window.location.pathname.startsWith('/sandbox');
  });
  const shellRef = useRef<HTMLDivElement>(null);
  usePointerSheen(shellRef);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileNavOpen]);

  const activeWaiver = workspace?.waivers.find(
    (w) => w.status === 'ACTIVE' && Date.parse(w.expiresAt) > Date.now(),
  );
  const displayedVerdict = hypotheticalVerdict ?? workspace?.verdict;
  const qualityTier = bootstrap?.settings.qualityTier ?? 'Balanced';

  if (IS_VERCEL_SANDBOX && !sandboxEntered) {
    return (
      <VercelLandingScreen
        onEnterSandbox={() => {
          window.history.pushState({}, '', '/sandbox');
          setSandboxEntered(true);
        }}
      />
    );
  }

  return (
    <div ref={shellRef} className="app-shell">
      <CosmicShellBackdrop />
      <div aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </div>

      {mobileNavOpen && (
        <div
          className="mobile-nav-backdrop"
          aria-hidden="true"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Left Navigation Rail */}
      <nav
        aria-label="Primary Understudy Navigation"
        className={`cosmic-nav-rail ${mobileNavOpen ? 'is-mobile-open' : ''}`}
        style={{
          inlineSize: railCollapsed ? '68px' : '236px',
          blockSize: '100%',
          display: 'flex',
          flexDirection: 'column',
          padding: '12px 12px 0',
          gap: '3px',
          overflowY: 'auto',
          overflowX: 'hidden',
          transition: 'inline-size var(--dur-200) var(--ease-out)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: railCollapsed ? 'center' : 'space-between',
            marginBlockEnd: '8px',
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
            style={{
              borderRadius: '50%',
              inlineSize: '30px',
              blockSize: '30px',
              padding: 0,
              justifyContent: 'center',
              borderColor: 'rgba(167, 139, 250, 0.42)',
            }}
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
              onClick={() => {
                setRoute(item.route);
                setMobileNavOpen(false);
              }}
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
          <div className="nav-cliff-art" aria-hidden="true">
            <img
              src={cosmicRailExplorerUrl}
              alt=""
              style={{
                display: 'block',
                inlineSize: '100%',
                blockSize: '100%',
                objectFit: 'cover',
                objectPosition: 'center top',
              }}
            />
          </div>
        )}
      </nav>

      {/* Main Content Column */}
      <div className="app-main">
        <header className="cosmic-top-header" style={{ position: 'relative', overflow: 'hidden' }}>
          <svg
            aria-hidden="true"
            className="cosmic-wave-decor"
            viewBox="0 0 1200 100"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="hdrWave" x1="45%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="rgba(56,189,248,0)" />
                <stop offset="48%" stopColor="rgba(56,189,248,0.22)" />
                <stop offset="78%" stopColor="rgba(168,85,247,0.44)" />
                <stop offset="100%" stopColor="rgba(217,70,239,0.28)" />
              </linearGradient>
            </defs>
            <path d="M560 0 C740 52, 920 14, 1200 92 L1200 0 Z" fill="url(#hdrWave)" />
            <path
              d="M520 4 C720 60, 910 18, 1200 84"
              fill="none"
              stroke="rgba(56,189,248,0.52)"
              strokeWidth="1.5"
            />
            <path
              d="M640 0 C820 46, 980 28, 1200 72"
              fill="none"
              stroke="rgba(192,132,252,0.55)"
              strokeWidth="1.2"
            />
          </svg>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              inlineSize: '100%',
              gap: '10px',
              flexWrap: 'wrap',
              position: 'relative',
              zIndex: 2,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                flexWrap: 'wrap',
                minInlineSize: 0,
                flex: '1 1 auto',
              }}
            >
              <button
                type="button"
                className="cosmic-pill-btn mobile-menu-trigger"
                aria-label="Open navigation menu"
                aria-expanded={mobileNavOpen}
                onClick={() => setMobileNavOpen((prev) => !prev)}
                style={{ padding: '6px 9px' }}
              >
                <Menu size={16} aria-hidden="true" />
              </button>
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
                <span className="cue-label" style={{ color: '#C4B5FD', letterSpacing: '0.18em' }}>
                  Runway {formatCountdownDays(workspace.scenario.targetDate)}
                </span>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <button
                type="button"
                className="cosmic-bell-btn"
                onClick={() => setRoute('settings')}
                aria-label={`Notifications (${bootstrap?.notifications.length ?? 0})`}
                title={`${bootstrap?.notifications.length ?? 0} notifications`}
              >
                <Bell size={17} aria-hidden="true" />
                <span
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    insetBlockStart: '1px',
                    insetInlineEnd: '1px',
                    inlineSize: '6px',
                    blockSize: '6px',
                    borderRadius: '50%',
                    backgroundColor:
                      (bootstrap?.notifications.length ?? 0) > 0 ? '#E879F9' : '#A855F7',
                    boxShadow: '0 0 8px #E879F9',
                  }}
                />
              </button>

              <button
                type="button"
                className="cosmic-actor-avatar"
                onClick={() => setRoute('settings')}
                aria-label={`Acting user: ${bootstrap?.actorAccountId ?? 'local'}`}
                title={`Acting user: ${bootstrap?.actorAccountId ?? 'local'}`}
              >
                <User size={15} aria-hidden="true" />
                <span aria-hidden="true" className="cosmic-actor-dot" />
              </button>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              flexWrap: 'wrap',
              inlineSize: '100%',
              position: 'relative',
              zIndex: 2,
            }}
          >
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
              style={{ fontSize: '12px', paddingBlock: '5px', borderRadius: '999px' }}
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
              className={`cosmic-pill-btn cosmic-pill-violet ${judgePathOpen ? 'is-active' : ''}`}
              onClick={() => setJudgePathOpen(!judgePathOpen)}
            >
              <Compass size={14} aria-hidden="true" /> {STRINGS.nav.judgePath}
            </button>
          </div>
        </header>

        {(IS_VERCEL_SANDBOX || import.meta.env.DEV) && (
          <div role="status" className="cosmic-sandbox-banner cosmic-card-wave">
            <svg
              aria-hidden="true"
              className="cosmic-wave-decor"
              viewBox="0 0 900 44"
              preserveAspectRatio="none"
            >
              <defs>
                <radialGradient id="sbPlanet" cx="94%" cy="135%" r="30%">
                  <stop offset="0%" stopColor="rgba(56,189,248,0.52)" />
                  <stop offset="55%" stopColor="rgba(37,99,235,0.22)" />
                  <stop offset="100%" stopColor="rgba(10,18,42,0)" />
                </radialGradient>
              </defs>
              <rect width="900" height="44" fill="url(#sbPlanet)" />
              <path
                d="M780 44 A 95 44 0 0 1 900 18"
                fill="none"
                stroke="rgba(103,232,249,0.58)"
                strokeWidth="1.5"
              />
            </svg>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                minInlineSize: 0,
                flex: 1,
              }}
            >
              <Server size={14} aria-hidden="true" style={{ color: '#60A5FA', flexShrink: 0 }} />
              <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                <strong style={{ color: '#F3F7FC' }}>{STRINGS.sandboxBanner.label}</strong>{' '}
                {STRINGS.sandboxBanner.detail}
              </span>
            </span>
            <a
              href="/trailer"
              target="_blank"
              rel="noreferrer"
              className="cosmic-trailer-link"
              style={{ flexShrink: 0 }}
            >
              <PlayCircle size={13} aria-hidden="true" />
              <span>{STRINGS.sandboxBanner.trailerCta}</span>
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
          <ScreenErrorBoundary routeKey={route} onFallback2D={() => setPlotMode('2d')}>
            <div key={route} className="route-stage-enter">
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
            </div>
          </ScreenErrorBoundary>
        </main>
      </div>

      <JudgePathOverlay />
      <CommandPalette />
    </div>
  );
};

export default App;
