# UNDERSTUDY — Build Log

## 2026-12-13 — P0 Recon & Scaffold
- Inspected workstation (`Windows`, Node `v24.17.0`, `npm 11.17.0`, `git 2.52.0`). Confirmed `@forge/cli` is not installed (`@forge/cli@16.1.0` specifies `^22.23.4 || ^24.22.1 || >=26.12.1`).
- Audited installed Forge SDK `.d.ts` definitions (`@forge/manifest@13.10.0`, `@forge/lint@6.4.2`, `@forge/api@8.6.0`, `@forge/bridge@7.5.0`, `@forge/resolver@2.0.2`, `@forge/kvs@2.1.4`, `@forge/events@3.0.12`, `@forge/llm@1.1.1`, `@forge/realtime@1.0.3`).
- Chose `@forge/kvs` over Forge SQL to preserve synchronous sub-100ms `jira:workflowValidator` execution and avoid major-version tenant DDL migration complexity (`docs/PLATFORM_NOTES.md`).

## 2026-12-13 — P1–P17 Core App, Adapters, Engines, UI, Gate, Runway, Rovo/MCP, Stage & Story
- Built `manifest.yml` (`jira:globalPage`, `jira:issuePanel`, `confluence:contentBylineItem`, `jira:workflowValidator`, `trigger`, `scheduledTrigger`, `consumer`, `llm`, `rovo:agent`, 14 `action`s, `rovo:mcp`, 24 least-privilege scopes). Verified with `@forge/lint` (0 errors, 0 warnings across 42 files).
- Implemented backend (`src/domain`, `src/storage`, `src/adapters`, `src/engines`, `src/rovo`, `src/triggers`, `src/resolvers`), React 19 + Backstage Cinema Custom UI (`static/app`), Jira Issue Panel / Confluence Byline (`static/issue-panel`), and standalone P16 trailer (`trailer/index.html`).

## 2026-12-13 — Verification, Benchmark Bug Fixes & Hardening
- **Platform runtime isolation fixes**: Converted `@forge/llm`, `@forge/events`, `@forge/realtime`, and `@forge/bridge` imports to dynamic imports inside adapter/bridge call paths so Node tests and `jsdom` UI tests run natively outside the Forge sandbox without `Forge runtime not found` or bridge connection panics.
- **Benchmark bug fixes (`src/engines/rehearsalEngine.ts`)**: Initial offline benchmark run exposed `detectionRate: 0.625` / `criticalFalsePassRate: 0.2727` when `CHANGE_VALUE`, `STALE_PAGE`, and `CONFLICTING_SOURCE` quoted values adjacent to canonical numbers. Preserved `HH:MM` tokens, scoped claim conflict detection to `c.text` (stripping `[Understudy Demo]` tags), and compared candidate numbers symmetrically. Subsequent `npm run benchmark:offline` achieved `1.0` detection, `0` critical false pass, `0` injection flip, `1.0` stability, `0.402ms` p95 latency (`benchmark/results/offline-latest.json`).
- **Golden path & accessibility fixes**:
  - Updated `src/engines/verdictEngine.ts` (`STAND_IN` audience exclusion from Reach coverage unless `continuity` is required or stand-in drills exist) and `src/engines/seederEngine.ts` (`requiredAxes: ['truth', 'reach']` default for `RELEASE` scenarios + transitioning seeded security approval issue to `Done`), enabling end-to-end `seed -> drift -> HOLD -> repair -> approval -> GO`.
  - Resolved `axe-core` `nested-interactive` finding in `static/app/src/three/Plot2D.tsx` by keeping interactive buttons strictly in the `Stage Node Index` parity table rather than nested inside `<svg role="img">`, and guarded `ScrollTrigger` registration in `StoryModeScreen.tsx`.
  - Passed full verification (`typecheck`, `lint`, `forge:lint`, `28` backend Vitest tests, `6` UI + `axe-core` tests, `offline-latest.json`, production builds).