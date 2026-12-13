# UNDERSTUDY — Architecture

## 1. Layered Design

```text
+-------------------------------------------------------------------+
|  Custom UI (static/app + static/issue-panel)                      |
|  - React 19 + Vite + Zustand + Lucide + DOMPurify                 |
|  - Lazy-loaded 3D Stage (Three.js + R3F + Drei + Postprocessing)  |
|  - GSAP ScrollTrigger Story Mode (container-bound, no window lock)|
|  - 2D Plot first-class parity & reduced-motion / WebGL fallbacks  |
+------------------------------+------------------------------------+
                               | @forge/bridge invoke() + realtime
+------------------------------v------------------------------------+
|  Forge Backend Entry (src/index.ts)                               |
|  - Resolvers (src/resolvers/*) : Zod-validated, ErrorEnvelope     |
|  - Triggers  (src/triggers/*)  : Events, Runway Cron, Queue, Gate |
|  - Rovo/MCP  (src/rovo/*)      : Stage Manager + rovo:mcp tools   |
+------------------------------+------------------------------------+
                               |
+------------------------------v------------------------------------+
|  Domain Engines (src/engines/*)                                   |
|  - Truth Engine      - Rehearsal Harness  - Reach Engine          |
|  - Continuity Engine - Verdict Engine     - Consequence & Path2Go |
|  - Readiness Report  - Rehearsal Gate     - Readiness Runway      |
|  - Repair Engine     - Demo Seeder        - Mutation Benchmark    |
|  - Outcome Capture                                                |
+------------------------------+------------------------------------+
                               |
+------------------------------v------------------------------------+
|  Adapters & Persistence (src/adapters/* + src/storage/*)          |
|  - Jira REST v3 (asUser)    - Confluence REST v2 (asUser)         |
|  - JSM Optional Probe       - Teamwork Graph Curated + Fallback   |
|  - Forge LLM + Budget Guard - @forge/kvs StoragePort              |
+-------------------------------------------------------------------+
```

## 2. Truthfulness & Safety Invariants

1. **Zero LLM in Gate / Consequence / Path to Go / Readiness Report**: Deterministic pure functions over stored state and verified evidence.
2. **Untrusted Content Delimiters + Deterministic Quote Verification**: Model answers cannot invent quotes or sources; unverifiable quotes downgrade to `MISSING`.
3. **Human-in-the-Loop Writes**: Repairs, Readiness Report publishing, Release approvals, and Waivers execute ONLY via explicit human actions verified with `asUser`.
4. **Honest Capability Probes**: `LIVE` requires a passing live runtime call; failures cleanly surface `FALLBACK` or `UNAVAILABLE`.