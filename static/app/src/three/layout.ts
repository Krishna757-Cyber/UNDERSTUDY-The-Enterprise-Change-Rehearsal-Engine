import type { ScenarioWorkspace } from '../api/types';

export type StageNodeKind =
  'CORE' | 'CLAIM' | 'WORK_ITEM' | 'PAGE' | 'PERSON' | 'AUDIENCE_SEAT' | 'GHOST';

export type StageNodeState = 'PASS' | 'REVIEW' | 'HOLD' | 'INSUFFICIENT' | 'GHOST';

export interface StageNode {
  id: string;
  label: string;
  kind: StageNodeKind;
  state: StageNodeState;
  position: [number, number, number];
  detail: string;
  provenance?: 'TWG' | 'REST' | 'APP';
  onPathToGo: boolean;
  pathStepNumber?: number;
  hypotheticalResolved?: boolean;
  url?: string;
}

export interface StageEdge {
  id: string;
  fromId: string;
  toId: string;
  provenance: 'TWG' | 'REST' | 'APP';
  label: string;
  brokenAdjacent: boolean;
  dashed: boolean;
}

export interface StageGraph {
  nodes: StageNode[];
  edges: StageEdge[];
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

export function stateColorHex(state: StageNodeState): string {
  switch (state) {
    case 'PASS':
      return '#48D9A0';
    case 'REVIEW':
      return '#FFB547';
    case 'HOLD':
      return '#FF5364';
    case 'GHOST':
      return '#9FB4D9';
    default:
      return '#7C8AA5';
  }
}

export function buildStageGraph(
  ws: ScenarioWorkspace,
  hypotheticalFixedIds: Set<string>,
): StageGraph {
  const nodes: StageNode[] = [];
  const edges: StageEdge[] = [];
  const pathStepByBlocker = new Map<string, number>();
  ws.pathToGo.forEach((step, idx) => {
    if (!pathStepByBlocker.has(step.blockerId)) {
      pathStepByBlocker.set(step.blockerId, idx + 1);
    }
  });

  const coreState: StageNodeState =
    ws.verdict.overall === 'GO'
      ? 'PASS'
      : ws.verdict.overall === 'HOLD'
        ? 'HOLD'
        : ws.verdict.overall === 'REVIEW'
          ? 'REVIEW'
          : 'INSUFFICIENT';

  nodes.push({
    id: ws.scenario.id,
    label: ws.scenario.title,
    kind: 'CORE',
    state: coreState,
    position: [0, 0.85, 0],
    detail: `${ws.verdict.overall} (${ws.verdict.plainLabel})`,
    provenance: 'APP',
    onPathToGo: false,
  });

  // Claims (back arc radius ~3.2)
  const claimCount = Math.max(1, ws.claims.length);
  ws.claims.forEach((c, idx) => {
    const angle = -Math.PI * 0.82 + ((idx + 0.5) / claimCount) * Math.PI * 0.64;
    const hyp = hypotheticalFixedIds.has(c.id);
    const state: StageNodeState = hyp
      ? 'PASS'
      : c.status === 'HOLDS'
        ? 'PASS'
        : c.status === 'BROKEN'
          ? 'HOLD'
          : c.status === 'AT_RISK'
            ? 'REVIEW'
            : 'INSUFFICIENT';
    nodes.push({
      id: c.id,
      label: c.text.slice(0, 44),
      kind: 'CLAIM',
      state,
      position: [Math.cos(angle) * 3.2, 1.3 + (idx % 2) * 0.35, Math.sin(angle) * 3.2],
      detail: `${c.criticality} · ${c.status}${hyp ? ' (Hypothetical)' : ''}`,
      provenance: c.source.retrievedVia,
      onPathToGo: pathStepByBlocker.has(c.id),
      pathStepNumber: pathStepByBlocker.get(c.id),
      hypotheticalResolved: hyp,
      url: c.source.url,
    });
    edges.push({
      id: `e-core-${c.id}`,
      fromId: ws.scenario.id,
      toId: c.id,
      provenance: 'APP',
      label: 'claim',
      brokenAdjacent: c.status === 'BROKEN' && !hyp,
      dashed: hyp,
    });
  });

  // Work items & pages from verified impact map
  const workRefs = ws.impactMap.nodes.filter(
    (n) => n.type === 'JIRA_ISSUE' || n.type === 'TWG_OBJECT',
  );
  const pageRefs = ws.impactMap.nodes.filter((n) => n.type === 'CONFLUENCE_PAGE');

  workRefs.slice(0, 24).forEach((w, idx) => {
    const angle =
      ((idx + hashSeed(w.id) * 0.25) / Math.max(1, Math.min(24, workRefs.length))) * Math.PI * 2;
    const height = 0.4 + hashSeed(w.version) * 1.1;
    nodes.push({
      id: w.id,
      label: w.title.slice(0, 38),
      kind: 'WORK_ITEM',
      state: 'INSUFFICIENT',
      position: [Math.cos(angle) * 5.2, height, Math.sin(angle) * 5.2],
      detail: `${w.type} · ${w.retrievedVia}`,
      provenance: w.retrievedVia,
      onPathToGo: false,
      url: w.url,
    });
  });

  pageRefs.slice(0, 14).forEach((p, idx) => {
    const angle =
      -Math.PI * 0.9 + ((idx + 0.5) / Math.max(1, Math.min(14, pageRefs.length))) * Math.PI * 1.1;
    nodes.push({
      id: p.id,
      label: p.title.slice(0, 38),
      kind: 'PAGE',
      state: 'PASS',
      position: [Math.cos(angle) * 6.8, 0.8 + (idx % 3) * 0.3, Math.sin(angle) * 6.8],
      detail: `Confluence v${p.version} · ${p.retrievedVia}`,
      provenance: p.retrievedVia,
      onPathToGo: false,
      url: p.url,
    });
  });

  // People wings (stage left & right)
  const peopleIds = new Set<string>();
  if (ws.scenario.anchors.subjectAccountId) peopleIds.add(ws.scenario.anchors.subjectAccountId);
  ws.footprintItems.forEach((f) => peopleIds.add(f.subjectAccountId));
  Array.from(peopleIds)
    .slice(0, 8)
    .forEach((pid, idx) => {
      const side = idx % 2 === 0 ? -1 : 1;
      const step = Math.floor(idx / 2);
      const hasSinglePoint = ws.footprintItems.some(
        (fp) =>
          fp.subjectAccountId === pid &&
          fp.coverage === 'SINGLE_POINT' &&
          !fp.hasHandoverCard &&
          !hypotheticalFixedIds.has(fp.id),
      );
      nodes.push({
        id: `person:${pid}`,
        label: pid.slice(0, 20),
        kind: 'PERSON',
        state: hasSinglePoint ? 'REVIEW' : 'PASS',
        position: [side * (7.2 + step * 0.6), 1.4, -1.6 + step * 1.4],
        detail: hasSinglePoint ? 'Single-point continuity items present' : 'Continuity covered',
        provenance: 'APP',
        onPathToGo: false,
      });
    });

  // Front house arc: Audiences & Tests (radius ~9.5)
  const latestRunByTest = new Map<string, (typeof ws.runs)[number]>();
  for (const r of ws.runs) {
    const cur = latestRunByTest.get(r.testId);
    if (!cur || r.finishedAt.localeCompare(cur.finishedAt) > 0) {
      latestRunByTest.set(r.testId, r);
    }
  }
  const testCount = Math.max(1, ws.tests.length);
  ws.tests.forEach((t, idx) => {
    const angle = Math.PI * 0.16 + ((idx + 0.5) / testCount) * Math.PI * 0.68;
    const run = latestRunByTest.get(t.id);
    const hyp = hypotheticalFixedIds.has(t.id);
    const state: StageNodeState = hyp
      ? 'PASS'
      : run?.outcome === 'PASS'
        ? 'PASS'
        : run?.outcome === 'FAIL_MISSING' || run?.outcome === 'FAIL_CONFLICT'
          ? 'HOLD'
          : 'INSUFFICIENT';

    const audLabel =
      ws.scenario.audiences.find((a) => a.id === t.audienceId)?.label ?? t.audienceId;
    const pos: [number, number, number] = [Math.cos(angle) * 9.5, 0.35, Math.sin(angle) * 9.5];
    nodes.push({
      id: t.id,
      label: `${audLabel}: ${t.task.slice(0, 32)}`,
      kind: 'AUDIENCE_SEAT',
      state,
      position: pos,
      detail: `${t.criticality} · ${hyp ? 'PASS (Hypothetical)' : (run?.outcome ?? 'NOT_RUN')}`,
      provenance: 'APP',
      onPathToGo: pathStepByBlocker.has(t.id),
      pathStepNumber: pathStepByBlocker.get(t.id),
      hypotheticalResolved: hyp,
    });

    edges.push({
      id: `e-core-seat-${t.id}`,
      fromId: ws.scenario.id,
      toId: t.id,
      provenance: 'APP',
      label: audLabel,
      brokenAdjacent: state === 'HOLD',
      dashed: hyp,
    });

    // Ghost node for missing context when rehearsal failed and not yet resolved
    if (!hyp && run && (run.outcome === 'FAIL_MISSING' || run.outcome === 'FAIL_CONFLICT')) {
      const ghostId = `ghost:${t.id}`;
      nodes.push({
        id: ghostId,
        label: `Missing: ${run.missingContext[0]?.suggestedArtifact ?? 'Context'}`,
        kind: 'GHOST',
        state: 'GHOST',
        position: [pos[0] * 0.84, 1.45, pos[2] * 0.84],
        detail: run.missingContext[0]?.description ?? 'Missing required rehearsal fact',
        provenance: 'APP',
        onPathToGo: pathStepByBlocker.has(t.id),
      });
      edges.push({
        id: `e-ghost-${t.id}`,
        fromId: t.id,
        toId: ghostId,
        provenance: 'APP',
        label: 'missing context',
        brokenAdjacent: true,
        dashed: true,
      });
    }
  });

  // Verified edges from impact map
  const nodeIds = new Set(nodes.map((n) => n.id));
  for (const edge of ws.impactMap.edges) {
    if (nodeIds.has(edge.fromId) && nodeIds.has(edge.toId)) {
      edges.push({
        id: `e-${edge.fromId}-${edge.toId}-${edge.label}`,
        fromId: edge.fromId,
        toId: edge.toId,
        provenance: edge.provenance,
        label: edge.label,
        brokenAdjacent: false,
        dashed: false,
      });
    }
  }

  return { nodes, edges };
}
