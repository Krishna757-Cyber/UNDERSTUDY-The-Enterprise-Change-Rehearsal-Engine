import React from 'react';
import { stateColorHex, type StageGraph, type StageNode } from './layout';

interface Plot2DProps {
  graph: StageGraph;
  selectedNodeId: string | null;
  highlightPathToGo: boolean;
  onSelectNode: (node: StageNode) => void;
}

function projectTo2D(pos: [number, number, number]): { x: number; y: number } {
  // Maps [-11, 11] world X/Z into 800x500 SVG viewport
  return {
    x: 400 + pos[0] * 33,
    y: 250 + pos[2] * 21,
  };
}

function shapeGlyph(node: StageNode): string {
  switch (node.kind) {
    case 'CORE':
      return '⬡';
    case 'CLAIM':
      return '◆';
    case 'WORK_ITEM':
      return '■';
    case 'PAGE':
      return '▭';
    case 'PERSON':
      return '●';
    case 'AUDIENCE_SEAT':
      return node.state === 'PASS' ? '◉' : node.state === 'HOLD' ? '⊘' : '◌';
    case 'GHOST':
      return '◇';
  }
}

export const Plot2D: React.FC<Plot2DProps> = ({
  graph,
  selectedNodeId,
  highlightPathToGo,
  onSelectNode,
}) => {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div
        className="surface-card"
        style={{ padding: '12px', position: 'relative', overflow: 'hidden' }}
      >
        <div className="cue-label" style={{ marginBlockEnd: '8px' }}>
          2D Stage Plot · Deterministic Parity View ({graph.nodes.length} nodes ·{' '}
          {graph.edges.length} verified edges)
        </div>
        <svg
          viewBox="0 0 800 500"
          role="img"
          aria-label="Understudy 2D Stage Plot showing scenario core, claims, work items, Confluence pages, people, audience seats, and verified edges"
          style={{
            inlineSize: '100%',
            blockSize: 'auto',
            maxBlockSize: '430px',
            background: 'radial-gradient(circle at 50% 48%, rgba(54,217,255,0.06), #05070C 72%)',
            borderRadius: '10px',
          }}
        >
          {/* Stage arcs */}
          <circle cx="400" cy="250" r="105" fill="none" stroke="rgba(150,185,235,0.08)" />
          <circle cx="400" cy="250" r="172" fill="none" stroke="rgba(150,185,235,0.06)" />
          <circle cx="400" cy="250" r="224" fill="none" stroke="rgba(150,185,235,0.05)" />

          {/* Edges */}
          {graph.edges.map((e) => {
            const from = byId.get(e.fromId);
            const to = byId.get(e.toId);
            if (!from || !to) return null;
            const p1 = projectTo2D(from.position);
            const p2 = projectTo2D(to.position);
            const active = selectedNodeId === from.id || selectedNodeId === to.id;
            return (
              <line
                key={e.id}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={
                  e.brokenAdjacent
                    ? '#FF5364'
                    : e.provenance === 'TWG'
                      ? '#A78BFA'
                      : active
                        ? '#36D9FF'
                        : 'rgba(150,185,235,0.22)'
                }
                strokeWidth={active || e.brokenAdjacent ? 1.8 : 1}
                strokeDasharray={e.dashed ? '4 4' : undefined}
              />
            );
          })}

          {/* Nodes */}
          {graph.nodes.map((n) => {
            const pt = projectTo2D(n.position);
            const color = stateColorHex(n.state);
            const selected = selectedNodeId === n.id;
            const isPath = highlightPathToGo && n.onPathToGo;
            return (
              <g
                key={n.id}
                transform={`translate(${pt.x}, ${pt.y})`}
                style={{ cursor: 'pointer' }}
                onClick={() => onSelectNode(n)}
              >
                {(selected || isPath) && (
                  <circle
                    r={n.kind === 'CORE' ? 20 : 14}
                    fill="none"
                    stroke="#36D9FF"
                    strokeWidth={1.8}
                    strokeDasharray={n.hypotheticalResolved ? '3 3' : undefined}
                  />
                )}
                <circle
                  r={n.kind === 'CORE' ? 14 : 9}
                  fill={n.kind === 'GHOST' ? 'rgba(159,180,217,0.14)' : color}
                  fillOpacity={
                    n.kind === 'GHOST'
                      ? 0.35
                      : n.kind === 'AUDIENCE_SEAT' && n.state === 'HOLD'
                        ? 0.2
                        : 0.85
                  }
                  stroke={color}
                  strokeWidth={n.kind === 'GHOST' ? 1.5 : 1.2}
                  strokeDasharray={n.kind === 'GHOST' || n.hypotheticalResolved ? '3 3' : undefined}
                />
                <text
                  textAnchor="middle"
                  dy="4"
                  fontSize="10"
                  fill="#05070C"
                  fontFamily="var(--font-mono)"
                  fontWeight={700}
                >
                  {n.pathStepNumber ? String(n.pathStepNumber) : shapeGlyph(n)}
                </text>
                {(selected ||
                  n.kind === 'CORE' ||
                  n.kind === 'CLAIM' ||
                  n.kind === 'AUDIENCE_SEAT' ||
                  n.kind === 'GHOST') && (
                  <text
                    y={-14}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#F3F7FC"
                    fontFamily="var(--font-ui)"
                  >
                    {n.label.slice(0, 26)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Parity Table */}
      <div className="surface-card" style={{ overflowX: 'auto' }}>
        <div className="cue-label" style={{ marginBlockEnd: '8px' }}>
          Stage Node Index (Keyboard & Screen-Reader Parity)
        </div>
        <table style={{ inlineSize: '100%', borderCollapse: 'collapse', textAlign: 'start' }}>
          <thead>
            <tr
              style={{
                borderBottom: '1px solid rgba(150,185,235,0.14)',
                color: 'var(--text-300)',
                fontSize: '12px',
              }}
            >
              <th style={{ padding: '8px' }}>Type</th>
              <th style={{ padding: '8px' }}>Node</th>
              <th style={{ padding: '8px' }}>State</th>
              <th style={{ padding: '8px' }}>Provenance</th>
              <th style={{ padding: '8px' }}>Detail</th>
            </tr>
          </thead>
          <tbody className="tabular-data">
            {graph.nodes.map((node) => (
              <tr
                key={node.id}
                onClick={() => onSelectNode(node)}
                style={{
                  cursor: 'pointer',
                  borderBottom: '1px solid rgba(150,185,235,0.08)',
                  backgroundColor:
                    selectedNodeId === node.id ? 'rgba(54,217,255,0.1)' : 'transparent',
                }}
              >
                <td style={{ padding: '8px' }} className="mono-id">
                  {shapeGlyph(node)} {node.kind}
                </td>
                <td style={{ padding: '8px', fontWeight: 500 }}>
                  <button
                    type="button"
                    className="btn"
                    style={{
                      padding: '2px 8px',
                      background: 'transparent',
                      borderColor:
                        selectedNodeId === node.id ? 'var(--accent-cyan)' : 'transparent',
                      textAlign: 'start',
                    }}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      onSelectNode(node);
                    }}
                  >
                    {node.label}
                  </button>
                </td>
                <td style={{ padding: '8px', color: stateColorHex(node.state) }}>
                  {node.state}
                  {node.hypotheticalResolved ? ' (Hypothetical)' : ''}
                </td>
                <td style={{ padding: '8px' }} className="mono-id">
                  {node.provenance ?? 'APP'}
                </td>
                <td style={{ padding: '8px', color: 'var(--text-300)' }}>{node.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
