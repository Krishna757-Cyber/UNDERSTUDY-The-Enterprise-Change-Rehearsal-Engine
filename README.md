# UNDERSTUDY — The Enterprise Change Rehearsal Engine

**"Know what changed. Test what breaks. Prepare everyone before it happens."**  
Story tagline: *"Don't just ship change. Rehearse it."*

Understudy is an Atlassian Forge app built for **Atlassian Codegeist 2026** that treats organizational change readiness like a theatre tech rehearsal. Before you merge, deploy, or cut over, Understudy runs executable readiness tests against the realJira, Confluence, JSM, and Teamwork Graph context each affected audience can actually reach.

> **Why change readiness matters**: In *Site Reliability Engineering* (O'Reilly), Google's SRE team reports that roughly 70% of outages in its production systems stem from changes to live systems. Understudy tests whether decisions, documentation, approvals, and handoffs actually hold up before those changes go live.

---

## Core Architecture & Five Questions

Understudy operates as one coherent loop: **Trigger -> Map -> Rehearse -> Verdict -> Consequences & Path to Go -> Human-Approved Repair -> Optional Gate -> Readiness Report**.

Every scenario answers five deterministic or quote-verified questions:
1. **Truth**: Are the assumptions, dependencies, and approvals on linked Jira issues and Confluence decision pages still valid?
2. **Reach**: Which engineering, support, sales ops, leadership, and on-call audiences are affected, and can they complete critical tasks using **only** their reachable, permission-filtered context?
3. **Continuity**: Where do single points of knowledge sit across Jira work and Confluence authorship, and can a stand-in operate them after explicit opt-in consent?
4. **Consequences & Path to Go**: Derived strictly from stored rule failures and failed rehearsals (*"cannot currently..."*, never LLM forecasts), yielding an ordered remediation plan and a non-persisted **Hypothetical** what-if preview.
5. **Control & Preflight**: An optional zero-REST/zero-LLM `jira:workflowValidator` **Rehearsal Gate** (with audited expiring waivers) plus read-only **Rovo (`Stage Manager`)** and **`rovo:mcp` Agent Preflight (`check-change-safety`)** tools.

### Plain-Language Verdicts
- **GO (`Ready`)**: All required truth claims, audience rehearsals, and continuity checks pass.
- **REVIEW (`Ready with conditions`)**: Minor or pre-window risks/insufficiencies remain.
- **HOLD (`Not ready`)**: Critical claim/approval broken, critical audience rehearsal failed, or critical unowned single point failed stand-in drill.
- **INSUFFICIENT_EVIDENCE (`Can't tell yet`)**: Required axes lack completed assessments.

---

## Key Differentiators & Truthfulness Guarantees

- **Zero LLM in Gate, Consequences, Path to Go, or Readiness Report**: All governance decisions run deterministically from stored state and verified evidence.
- **Prompt-Injection Hardening + Verbatim Quote Verification**: Retrieved Confluence/Jira sources are wrapped as `<UNTRUSTED_ATLASSIAN_SOURCE>` data. Model outputs are Zod-parsed and verified verbatim against audience-scoped retrieved sources; fabricated, paraphrased-with-changed-numbers, or out-of-scope quotes are downgraded to `MISSING`.
- **No Unapproved Writes**: Forge LLM suggestions never modify Jira or Confluence. Repair proposals, Readiness Report publishing, release approvals, Continuity opt-ins, and gate waivers require explicit human clicks verified with `api.asUser()`.
- **Honest Capability Probes**: Capability badges (`JIRA_REST`, `CONFLUENCE_REST`, `JSM_REST`, `TEAMWORK_GRAPH`, `FORGE_LLM`, `ASYNC_QUEUE`, `STORAGE_KVS`, `ROVO_MCP`) display `LIVE` only when probed successfully at runtime, otherwise `FALLBACK` or `UNAVAILABLE`.

---

## Repository Layout

- `manifest.yml` — Forge app manifest (`jira:globalPage`, `jira:issuePanel`, `confluence:contentBylineItem`, `jira:workflowValidator`, product/scheduled triggers, `consumer`, `llm`, `rovo:agent`, 14 `action`s, `rovo:mcp`).
- `src/` — Strict TypeScript backend (domain schemas, `@forge/kvs` repository, Jira/Confluence/JSM/TWG/LLM/Queue adapters, 13 engines, resolvers, triggers, Rovo/MCP dispatcher).
- `static/app/` — Custom UI app shell (React 19 + Zustand + Backstage Cinema CSS tokens + self-hosted WOFF2 fonts + lazy-loaded Three.js 3D Stage + first-class accessible 2D Plot + container-bound GSAP ScrollTrigger Story Mode).
- `static/issue-panel/` — Compact Jira Issue Panel & Confluence Content Byline with live `"Rehearse this change"` (`PROPOSED_CHANGE`) action.
- `tests/` & `static/app/tests/` — Vitest suites for Truth, Rehearsal quote verification, Gate/Runway/Seeder/Continuity, Golden Path & Chaos, and React + `axe-core` accessibility.
- `scripts/` — Local manifest schema + `@forge/lint` checker (`validateManifest.ts`) and offline deterministic verification benchmark (`runOfflineBenchmark.ts`).
- `trailer/` — Standalone P16 trailer page (excluded from Forge bundle).
- `docs/` — Architecture, permissions justification, setup & install guides, Judge Path, Bonus Evidence, Benchmark report, Verification log, and Video Shot List.

---

## Quick Start (Local Build & Verification)

```bash
npm install
npm --prefix static/app install
npm --prefix static/issue-panel install

npm run typecheck
npm run lint
npm run forge:lint
npm test
npm --prefix static/app run test
npm run benchmark:offline
npm run build
```

For deployment to an Atlassian Cloud developer/demo site, scope approval, optional Gate validator setup, and external MCP enablement, follow [`docs/INSTALL.md`](docs/INSTALL.md).