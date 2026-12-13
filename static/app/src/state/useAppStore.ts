import { create } from 'zustand';
import { callResolver } from '../api/bridgeClient';
import type {
  AppSettings,
  AuditEvent,
  BenchmarkRun,
  BootstrapPayload,
  CapabilityStatus,
  GateDecision,
  QualityTier,
  ScenarioWorkspace,
  Verdict,
} from '../api/types';

export type ScreenRoute =
  | 'stage'
  | 'verdict'
  | 'scenarios'
  | 'truth'
  | 'reach'
  | 'replay'
  | 'continuity'
  | 'repairs'
  | 'stage-manager'
  | 'settings'
  | 'story';

export interface HypotheticalFix {
  kind: 'RESOLVE_CLAIM' | 'PASS_TEST' | 'COVER_FOOTPRINT';
  entityId: string;
}

interface AppState {
  route: ScreenRoute;
  activeScenarioId: string | null;
  bootstrap: BootstrapPayload | null;
  workspace: ScenarioWorkspace | null;
  auditEvents: AuditEvent[];
  gateDecisions: GateDecision[];
  benchmarkRuns: BenchmarkRun[];
  benchmarkEstimate: {
    caseCount: number;
    plannedLlmCalls: number;
    estimatedCostUnits: number;
  } | null;
  whatIfFixes: HypotheticalFix[];
  hypotheticalVerdict: Verdict | null;
  selectedNodeId: string | null;
  selectedRunId: string | null;
  plotMode: '3d' | '2d';
  highlightPathToGo: boolean;
  commandPaletteOpen: boolean;
  judgePathOpen: boolean;
  railCollapsed: boolean;
  loading: boolean;
  busyLabel: string | null;
  error: string | null;
  liveAnnouncement: string;
  setRoute: (route: ScreenRoute) => void;
  setSelectedNodeId: (id: string | null) => void;
  setSelectedRunId: (id: string | null) => void;
  setPlotMode: (mode: '3d' | '2d') => void;
  setHighlightPathToGo: (on: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setJudgePathOpen: (open: boolean) => void;
  setRailCollapsed: (collapsed: boolean) => void;
  announce: (msg: string) => void;
  clearError: () => void;
  loadBootstrap: () => Promise<void>;
  selectScenario: (scenarioId: string) => Promise<void>;
  refreshWorkspace: () => Promise<void>;
  probeCapabilities: () => Promise<void>;
  setQualityTier: (tier: QualityTier) => Promise<void>;
  toggleWhatIfFix: (fix: HypotheticalFix) => Promise<void>;
  clearWhatIf: () => void;
  loadGovernanceLogs: () => Promise<void>;
  runAction: <T>(label: string, fn: () => Promise<T>) => Promise<T | undefined>;
}

function defaultPlotMode(): '3d' | '2d' {
  if (typeof window === 'undefined') return '2d';
  if (window.innerWidth < 920) return '2d';
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return '2d';
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    return gl ? '3d' : '2d';
  } catch {
    return '2d';
  }
}

export const useAppStore = create<AppState>((set, get) => ({
  route: 'stage',
  activeScenarioId: null,
  bootstrap: null,
  workspace: null,
  auditEvents: [],
  gateDecisions: [],
  benchmarkRuns: [],
  benchmarkEstimate: null,
  whatIfFixes: [],
  hypotheticalVerdict: null,
  selectedNodeId: null,
  selectedRunId: null,
  plotMode: defaultPlotMode(),
  highlightPathToGo: false,
  commandPaletteOpen: false,
  judgePathOpen: false,
  railCollapsed: false,
  loading: false,
  busyLabel: null,
  error: null,
  liveAnnouncement: '',

  setRoute: (route) => set({ route }),
  setSelectedNodeId: (selectedNodeId) => set({ selectedNodeId }),
  setSelectedRunId: (selectedRunId) => set({ selectedRunId }),
  setPlotMode: (plotMode) => set({ plotMode }),
  setHighlightPathToGo: (highlightPathToGo) => set({ highlightPathToGo }),
  setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
  setJudgePathOpen: (judgePathOpen) => set({ judgePathOpen }),
  setRailCollapsed: (railCollapsed) => set({ railCollapsed }),
  announce: (liveAnnouncement) => set({ liveAnnouncement }),
  clearError: () => set({ error: null }),

  loadBootstrap: async () => {
    set({ loading: true, error: null });
    try {
      const boot = await callResolver<BootstrapPayload>('getBootstrap');
      const firstId =
        get().activeScenarioId &&
        boot.scenarios.some((s) => s.scenario.id === get().activeScenarioId)
          ? get().activeScenarioId
          : (boot.scenarios[0]?.scenario.id ?? null);

      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const tier = boot.settings.qualityTier;
      const auto2d =
        tier === 'Static' ||
        Boolean(reduced) ||
        (typeof window !== 'undefined' && window.innerWidth < 920);

      set({
        bootstrap: boot,
        activeScenarioId: firstId,
        plotMode: auto2d ? '2d' : get().plotMode,
        route:
          !boot.settings.storyModeCompleted && boot.scenarios.length === 0 ? 'story' : get().route,
      });

      if (firstId) {
        await get().selectScenario(firstId);
      } else {
        set({ workspace: null });
      }
      if (boot.capabilities.length === 0) {
        await get().probeCapabilities();
      }
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) });
    } finally {
      set({ loading: false });
    }
  },

  selectScenario: async (scenarioId: string) => {
    set({
      activeScenarioId: scenarioId,
      loading: true,
      error: null,
      whatIfFixes: [],
      hypotheticalVerdict: null,
    });
    try {
      const ws = await callResolver<ScenarioWorkspace>('getScenarioWorkspace', { scenarioId });
      set({
        workspace: ws,
        selectedRunId: ws.runs[0]?.id ?? null,
        liveAnnouncement: `Loaded scenario ${ws.scenario.title}. Verdict is ${ws.verdict.overall} (${ws.verdict.plainLabel}).`,
      });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) });
    } finally {
      set({ loading: false });
    }
  },

  refreshWorkspace: async () => {
    const id = get().activeScenarioId;
    await get().loadBootstrap();
    if (id && get().activeScenarioId === id) {
      await get().selectScenario(id);
    }
  },

  probeCapabilities: async () => {
    try {
      const statuses = await callResolver<CapabilityStatus[]>('probeCapabilities');
      const boot = get().bootstrap;
      if (boot) {
        set({ bootstrap: { ...boot, capabilities: statuses } });
      }
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) });
    }
  },

  setQualityTier: async (qualityTier: QualityTier) => {
    const boot = get().bootstrap;
    const nextPlot = qualityTier === 'Static' ? '2d' : get().plotMode;
    set({ plotMode: nextPlot });
    if (!boot) return;
    const nextSettings: AppSettings = { ...boot.settings, qualityTier };
    set({ bootstrap: { ...boot, settings: nextSettings } });
    try {
      await callResolver<AppSettings>(
        'saveSettings',
        nextSettings as unknown as Record<string, unknown>,
      );
    } catch {
      // In-memory fallback already applied; resolver persistence optional if unbridged.
    }
  },

  toggleWhatIfFix: async (fix: HypotheticalFix) => {
    const id = get().activeScenarioId;
    if (!id) return;
    const prev = get().whatIfFixes;
    const exists = prev.some((f) => f.kind === fix.kind && f.entityId === fix.entityId);
    const next = exists
      ? prev.filter((f) => !(f.kind === fix.kind && f.entityId === fix.entityId))
      : [...prev, fix];
    set({ whatIfFixes: next });
    if (next.length === 0) {
      set({ hypotheticalVerdict: null });
      return;
    }
    try {
      const v = await callResolver<Verdict>('evaluateWhatIf', {
        scenarioId: id,
        fixes: next,
      });
      set({ hypotheticalVerdict: v });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) });
    }
  },

  clearWhatIf: () => set({ whatIfFixes: [], hypotheticalVerdict: null }),

  loadGovernanceLogs: async () => {
    try {
      const [audits, decisions, bench] = await Promise.all([
        callResolver<AuditEvent[]>('listAuditEvents'),
        callResolver<GateDecision[]>('listGateDecisions'),
        callResolver<{
          runs: BenchmarkRun[];
          estimate: { caseCount: number; plannedLlmCalls: number; estimatedCostUnits: number };
        }>('getBenchmarkState'),
      ]);
      set({
        auditEvents: Array.isArray(audits) ? audits : [],
        gateDecisions: Array.isArray(decisions) ? decisions : [],
        benchmarkRuns: Array.isArray(bench?.runs) ? bench.runs : [],
        benchmarkEstimate: bench.estimate,
      });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) });
    }
  },

  runAction: async <T>(label: string, fn: () => Promise<T>): Promise<T | undefined> => {
    set({ busyLabel: label, error: null });
    try {
      const out = await fn();
      await get().refreshWorkspace();
      return out;
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) });
      return undefined;
    } finally {
      set({ busyLabel: null });
    }
  },
}));
