import React from 'react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import axe from 'axe-core';
import { setResolverTransport } from '../src/api/bridgeClient';
import type { BootstrapPayload, ScenarioWorkspace } from '../src/api/types';
import { useAppStore } from '../src/state/useAppStore';
import { App } from '../src/App';
import { VerdictScreen } from '../src/screens/VerdictScreen';
import { TruthScreen } from '../src/screens/TruthScreen';
import { StageScreen } from '../src/screens/StageScreen';
import { SettingsScreen } from '../src/screens/OperationsScreens';
import { StoryModeScreen } from '../src/screens/StoryModeScreen';
import { buildStageGraph } from '../src/three/layout';

function makeFixtureBootstrap(): BootstrapPayload {
  return {
    actorAccountId: 'acc-lead-1',
    settings: {
      qualityTier: 'Static',
      retentionDays: 90,
      storyModeCompleted: true,
      budget: {
        maxTestsPerRun: 12,
        maxLlmCallsPerScenarioPerHour: 30,
        requireConfirmationAboveUnits: 0.25,
        topKSources: 8,
        maxCharsPerSource: 2800,
      },
      runwayCheckpointsDays: [7, 3, 1],
      includeAdversarialFixture: false,
    },
    capabilities: [
      { capability: 'JIRA_REST', state: 'LIVE', probedAt: '2026-12-13T09:00:00Z', detail: 'Jira REST v3 OK' },
      { capability: 'CONFLUENCE_REST', state: 'LIVE', probedAt: '2026-12-13T09:00:00Z', detail: 'Confluence v2 OK' },
      { capability: 'JSM_REST', state: 'UNAVAILABLE', probedAt: '2026-12-13T09:00:00Z', detail: 'JSM not installed' },
      { capability: 'TEAMWORK_GRAPH', state: 'FALLBACK', probedAt: '2026-12-13T09:00:00Z', detail: 'Using REST links fallback' },
      { capability: 'FORGE_LLM', state: 'UNAVAILABLE', probedAt: '2026-12-13T09:00:00Z', detail: 'Budget unconfigured' },
      { capability: 'STORAGE_KVS', state: 'LIVE', probedAt: '2026-12-13T09:00:00Z', detail: 'KVS OK' },
    ],
    scenarios: [
      {
        scenario: {
          id: 'scn-ui-1',
          kind: 'RELEASE',
          title: 'Payments 3.2 International Launch',
          anchors: {
            jiraProjectKey: 'PAYDEMO',
            confluenceSpaceKey: 'UDEMO',
            epicKeys: ['PAYDEMO-1'],
            issueKeys: ['PAYDEMO-1', 'PAYDEMO-2'],
            confluencePageIds: ['pg-dec'],
            subjectAccountId: 'acc-lead-1',
          },
          targetDate: '2026-12-18',
          audiences: [
            { id: 'aud-sup', kind: 'SUPPORT', label: 'Support', scope: { confluenceSpaceKeys: ['UDEMO'], jiraProjectKeys: [], jsmProjectKeys: [] } },
          ],
          requiredAxes: ['truth', 'reach'],
          escalationCommentsEnabled: false,
          createdBy: 'acc-lead-1',
          createdAt: '2026-12-12T00:00:00Z',
          status: 'ACTIVE',
        },
      },
    ],
    notifications: [],
  };
}

function makeFixtureWorkspace(): ScenarioWorkspace {
  const boot = makeFixtureBootstrap();
  const scenario = boot.scenarios[0]!.scenario;
  return {
    scenario,
    claims: [
      {
        id: 'cl-1',
        scenarioId: scenario.id,
        text: 'Provider A API v3 notes unchanged since sign-off',
        criticality: 'CRITICAL',
        source: {
          type: 'CONFLUENCE_PAGE',
          id: 'pg-api',
          url: 'https://demo.atlassian.net/wiki/pages/pg-api',
          title: 'Provider A API v3 Notes',
          version: '2',
          updatedAt: '2026-12-13T08:00:00Z',
          excerptHash: 'h1',
          retrievedVia: 'REST',
          capturedRevision: '1',
        },
        ownerAccountId: 'acc-lead-1',
        rules: [{ id: 'r1', type: 'PAGE_UNCHANGED_SINCE_REVISION', pageId: 'pg-api', expectedRevision: '1' }],
        status: 'AT_RISK',
        lastCheckedAt: '2026-12-13T09:00:00Z',
        lastDetail: 'Revision 1 -> 2',
      },
    ],
    driftEvents: [
      {
        id: 'dr-1',
        scenarioId: scenario.id,
        claimId: 'cl-1',
        ruleId: 'r1',
        classification: 'POTENTIAL_DRIFT',
        whatChanged: 'Updated from rev 1 to 2',
        source: {
          type: 'CONFLUENCE_PAGE',
          id: 'pg-api',
          url: 'https://demo.atlassian.net/wiki/pages/pg-api',
          title: 'Provider A API v3 Notes',
          version: '2',
          updatedAt: '2026-12-13T08:00:00Z',
          excerptHash: 'h1',
          retrievedVia: 'REST',
        },
        time: '2026-12-13T08:00:00Z',
        whyItMatters: 'Referenced API notes changed.',
        confidence: 'Deterministic version check',
        limits: 'Indicates potential drift.',
        evidence: ['rev 2'],
        nextStep: 'Review page diff.',
        fingerprint: 'fp-1',
      },
    ],
    tests: [
      {
        id: 't-sup',
        scenarioId: scenario.id,
        audienceId: 'aud-sup',
        task: 'Which countries are supported?',
        requiredFacts: [{ id: 'f1', label: 'Supported countries list' }],
        criticality: 'CRITICAL',
        origin: 'TEMPLATE',
        editable: true,
      },
    ],
    runs: [
      {
        id: 'run-1',
        scenarioId: scenario.id,
        testId: 't-sup',
        audienceId: 'aud-sup',
        startedAt: '2026-12-13T08:30:00Z',
        finishedAt: '2026-12-13T08:30:02Z',
        actingAccountId: 'acc-lead-1',
        retrieved: [],
        modelMetadata: {
          provider: 'forge-llm',
          model: 'claude-haiku-4-5',
          promptVersion: '2026.12.1',
          ruleVersion: '2026.12.1',
          inputTokens: 300,
          outputTokens: 80,
        },
        factFindings: [{ factId: 'f1', factLabel: 'Supported countries list', status: 'MISSING', verifiedQuotes: [] }],
        outcome: 'FAIL_MISSING',
        missingContext: [
          {
            id: 'mc-1',
            factId: 'f1',
            description: 'Support cannot currently verify: Supported countries list',
            suggestedArtifact: 'FAQ',
            placementHint: 'UDEMO',
          },
        ],
        cacheHit: false,
        costUnits: 0.0007,
        summary: 'Rehearsal failed: 1 required fact(s) missing.',
      },
    ],
    repairs: [],
    footprintItems: [],
    ownerAnswers: [],
    verdict: {
      scenarioId: scenario.id,
      computedAt: '2026-12-13T09:00:00Z',
      ruleVersion: '2026.12.1',
      inputsHash: 'ih-1',
      axes: {
        truth: {
          state: 'REVIEW',
          reasons: [{ code: 'TRUTH_CRITICAL_AT_RISK', message: 'API notes changed', refs: [], entityIds: ['cl-1'] }],
          summaryCount: '0 of 1 critical claims holding',
        },
        reach: {
          state: 'HOLD',
          reasons: [{ code: 'REACH_CRITICAL_FAILED', message: 'Support FAQ failed', refs: [], entityIds: ['t-sup'] }],
          summaryCount: '0 of 1 critical rehearsals passed',
        },
        continuity: {
          state: 'NOT_ASSESSED',
          reasons: [],
          summaryCount: 'Continuity optional for this scenario',
        },
      },
      overall: 'HOLD',
      plainLabel: 'Not ready',
      hypothetical: false,
      counts: {
        claimsHolding: 0,
        claimsTotal: 1,
        criticalRehearsalsPassed: 0,
        criticalRehearsalsTotal: 1,
        singlePointsCovered: 0,
        singlePointsTotal: 0,
      },
      formulaNote: 'Verdict = worst required axis (HOLD > REVIEW > INSUFFICIENT_EVIDENCE > GO).',
    },
    explainTree: {
      overall: 'HOLD',
      plainLabel: 'Not ready',
      hypothetical: false,
      axes: [
        { axis: 'truth', required: true, state: 'REVIEW', summaryCount: '0 of 1 claims holding', reasons: [] },
        { axis: 'reach', required: true, state: 'HOLD', summaryCount: '0 of 1 critical rehearsals passed', reasons: [] },
        { axis: 'continuity', required: false, state: 'NOT_ASSESSED', summaryCount: 'Optional', reasons: [] },
      ],
      formulaNote: 'Deterministic rule engine v2026.12.1',
    },
    consequences: [
      {
        id: 'con-1',
        blockerKind: 'TEST',
        summary: 'Support cannot currently verify: Supported countries list',
        audiences: ['Support'],
        missingFacts: ['Supported countries list'],
        linkedRefs: [],
        owners: ['acc-lead-1'],
        evidenceRefs: [],
      },
    ],
    pathToGo: [
      {
        id: 'step-1',
        blockerId: 'con-1',
        action: 'Approve Support FAQ repair proposal',
        owner: 'acc-lead-1',
        dependsOn: [],
        requiresHuman: true,
        wouldResolve: ['con-1'],
      },
    ],
    waivers: [],
    reports: [],
    runwaySchedule: [{ tMinusDays: 3, scheduledFor: '2026-12-15T00:00:00Z' }],
    runwayCheckpoints: [],
    impactMap: { nodes: [], edges: [], affectedAudienceIds: ['aud-sup'] },
    reachMatrix: [
      {
        audienceId: 'aud-sup',
        audienceLabel: 'Support',
        testId: 't-sup',
        task: 'Which countries are supported?',
        criticality: 'CRITICAL',
        outcome: 'FAIL_MISSING',
        runId: 'run-1',
      },
    ],
    outcomeSummary: {
      sufficientHistory: false,
      minimumRequired: 5,
      totalLinked: 0,
      message: 'Insufficient history: 0 of 5 minimum outcomes recorded.',
      precededByHoldOrReview: 0,
      links: [],
    },
    hourlyUsage: { calls: 1, costUnits: 0.0007 },
    budget: boot.settings.budget,
  };
}

async function assertZeroSeriousAxe(container: HTMLElement): Promise<void> {
  const results = await axe.run(container, {
    rules: {
      'color-contrast': { enabled: false }, // jsdom does not compute CSS custom-property cascade stylesheets like real Chromium
      region: { enabled: false },
    },
  });
  const serious = results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
  expect(serious, JSON.stringify(serious, null, 2)).toHaveLength(0);
}

beforeAll(() => {
  if (!window.matchMedia) {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: (query: string) => ({
        matches: query.includes('reduced-motion'),
        media: query,
        onchange: null,
        addListener: () => undefined,
        removeListener: () => undefined,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        dispatchEvent: () => false,
      }),
    });
  }

  setResolverTransport(async (fnKey) => {
    if (fnKey === 'getBootstrap') return makeFixtureBootstrap();
    if (fnKey === 'getScenarioWorkspace') return makeFixtureWorkspace();
    if (fnKey === 'listAuditEvents') return [];
    if (fnKey === 'listGateDecisions') return [];
    if (fnKey === 'getBenchmarkState') return { runs: [], estimate: { caseCount: 9, plannedLlmCalls: 27, estimatedCostUnits: 0.054 } };
    return {};
  });
});

afterEach(() => {
  cleanup();
});

describe('UI screens, honesty guarantees, 2D Plot parity, and WCAG axe-core checks', () => {
  it('renders App shell with scenario and honest Verdict chip and passes axe checks', async () => {
    const { container } = render(<App />);
    await waitFor(() => {
      expect(screen.getAllByText(/Payments 3\.2 International Launch/i).length).toBeGreaterThan(0);
    });
    expect(screen.getAllByText(/Not ready/i).length).toBeGreaterThan(0);
    await assertZeroSeriousAxe(container);
  });

  it('renders VerdictScreen with "Hold.", Consequence Map "cannot currently", and Path to Go', async () => {
    useAppStore.setState({ bootstrap: makeFixtureBootstrap(), workspace: makeFixtureWorkspace(), loading: false });
    const { container } = render(<VerdictScreen />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Hold.');
    expect(screen.getByText(/cannot currently/i)).toBeTruthy();
    expect(screen.getByText(/Approve Support FAQ repair proposal/i)).toBeTruthy();
    await assertZeroSeriousAxe(container);
  });

  it('renders TruthScreen claims & drift timeline cleanly with zero axe violations', async () => {
    useAppStore.setState({ bootstrap: makeFixtureBootstrap(), workspace: makeFixtureWorkspace(), loading: false });
    const { container } = render(<TruthScreen />);
    expect(screen.getByText(/Provider A API v3 notes unchanged/i)).toBeTruthy();
    expect(screen.getByText(/Updated from rev 1 to 2/i)).toBeTruthy();
    await assertZeroSeriousAxe(container);
  });

  it('renders StageScreen 2D Plot parity table & SVG graph with zero axe violations', async () => {
    useAppStore.setState({ bootstrap: makeFixtureBootstrap(), workspace: makeFixtureWorkspace(), plotMode: '2d', loading: false });
    const { container } = render(<StageScreen />);
    expect(screen.getByText(/2D Stage Plot · Deterministic Parity View/i)).toBeTruthy();
    expect(screen.getAllByText(/Support/i).length).toBeGreaterThan(0);
    await assertZeroSeriousAxe(container);
  });

  it('shows honest capability badges (never fake LIVE) and "Not run yet" on Settings Benchmark tab', async () => {
    useAppStore.setState({ bootstrap: makeFixtureBootstrap(), workspace: makeFixtureWorkspace(), benchmarkRuns: [], loading: false });
    const { container } = render(<SettingsScreen />);
    expect(screen.getAllByText('UNAVAILABLE').length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getByRole('button', { name: /Benchmark/i }));
    await waitFor(() => {
      expect(screen.getByText(/Not run yet/i)).toBeTruthy();
    });
    await assertZeroSeriousAxe(container);
  });

  it('renders StoryModeScreen with explicit "Illustrative, not a live result" label and Skip button', async () => {
    useAppStore.setState({ bootstrap: makeFixtureBootstrap(), workspace: makeFixtureWorkspace(), plotMode: '2d', loading: false });
    const { container } = render(<StoryModeScreen />);
    expect(screen.getAllByText(/Illustrative, not a live result/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('button', { name: /Skip to the Stage/i })).toBeTruthy();
    await assertZeroSeriousAxe(container);
  });

  it('picks the newest PASS run over an older FAIL_MISSING run per test in buildStageGraph', () => {
    const ws = makeFixtureWorkspace();
    const firstRun = ws.runs[0]!;
    ws.runs = [
      { ...firstRun, id: 'run-newer-pass', finishedAt: '2026-12-13T10:00:00Z', outcome: 'PASS', missingContext: [] },
      { ...firstRun, id: 'run-older-fail', finishedAt: '2026-12-13T08:00:00Z', outcome: 'FAIL_MISSING' },
    ];
    const g = buildStageGraph(ws, new Set());
    const seat = g.nodes.find((n) => n.kind === 'AUDIENCE_SEAT');
    const ghost = g.nodes.find((n) => n.kind === 'GHOST');
    expect(seat?.state).toBe('PASS');
    expect(ghost).toBeUndefined();
  });
});