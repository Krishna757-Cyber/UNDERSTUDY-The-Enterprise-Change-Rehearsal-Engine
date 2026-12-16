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

## 2026-12-14 — 3D Stage Realism, Kinetic Motion, Anime.js & E2E Bug Fixes
- Built procedural Backstage Cinema 3D infrastructure (`StageShaders.ts`, `StageGeometry.ts`, `StageArchitecture.tsx`, `StageNodes.tsx`, `StageCanvas.tsx`): linear-obsidian cue-plot shader with radar sweep, in-memory PMREM softbox reflections, instanced truss lattice, chamfered ExtrudeGeometry crown, LatheGeometry Fresnel shrouds, real PCF cast shadows, motorized spotlight yokes, comet-trail edge pulses, kinetic nodes, and camera/Sweep HUD.
- Added `animejs@5.0.1` UI/SVG motion utilities (`static/app/src/utils/motion.ts`) and `better-ui` interaction tokens across `StageScreen`, `Plot2D`, `VerdictScreen`, `RepairsScreen`, and `ContinuityScreen`.
- Fixed E2E bugs found during headless Chrome verification: updated `layout.ts` & `RepairsScreen.tsx` to select newest `finishedAt` run per test (so repaired runs clear ghost nodes and turn seats green on `GO`), added one-click "Draft Repairs" + placeholder guidance on `RepairsScreen.tsx`, added Story Mode card pill masking + per-label width collision checks, styled empty select placeholder on `ContinuityScreen.tsx`, and added inline SVG favicons on `static/issue-panel` & `trailer/` eliminating 404s.
- Verified clean checks (`28/28` backend, `7/7` UI/`axe-core`, `0` console/404 errors across `HOLD -> GO`, `localhost:5174`, `/trailer`).

## 2026-12-14 10:33 +05:30 — Master Prompt v3 Reconciliation & Final Audit Prep
- System clock checked: `2026-12-14 10:33 +05:30` (**7.6 days remaining** to Dec 21 EOD IST real target; Dec 22 buffer; Dec 23 1:30 am IST close). Applied Deadline Guard in `docs/DECISIONS.md`.
- Reconciled `UNDERSTUDY_BRIEF.md` with v3 Sections A, 17, 18; added `npm run verify` to `package.json`; created `docs/DECISIONS.md` and `docs/TRACEABILITY.md` with zero silent omissions.
- Completed visual & UX parity polish across sidebar, header, multi-ribbon waves, smoked-glass 3D pillars, spotlight triptych, and full-bleed Stage viewport.

## 2026-12-16 04:40 +05:30 — F0 Finish Baseline
- Clock checked: `2026-12-16 04:40 +05:30` (**5.8 days** to Dec 21 EOD IST real target; Dec 22 buffer).
- Confirmed Node `v24.17.0`, Forge CLI `14.2.0` logged in, `app.id` registered (`bdc8d76e-4bdc-405a-a726-aa869f4352db`), `forge install list` = not installed yet.
- `npm run verify` green (28 backend + 7 UI/axe tests, 0 Forge lint errors).
- Created `docs/FINISH_CHECKLIST.md` and `docs/evidence/LIVE/F0/baseline.txt`.

## 2026-12-16 04:46 +05:30 — F2 Manifest & Scope Hardening
- Removed manage:jira-configuration, redundant classic Confluence scopes, and unused TWG scopes ( ->  minimal scopes).
- Updated src/adapters/jiraAdapter.ts so canCreateProject() returns alse and createProject/deleteProject never call admin endpoints.
- Added scripts/auditScopes.ts (pm run audit:scopes in erify) and updated docs/PERMISSIONS.md.

## 2026-12-16 04:54 +05:30 — F3 Build-Time Separation & Sandbox Clarity
- Replaced runtime sandbox heuristic in `bridgeClient.ts` and `static/issue-panel/src/main.tsx` with compile-time `VITE_APP_TARGET` (`forge` default vs `vercel`).
- Added `scripts/auditForgeBundle.ts` (`npm run audit:bundle` in `verify`) confirming zero sandbox markers in Forge production bundles.
- Added `VercelLandingScreen.tsx` (`/` -> `/sandbox`), updated sandbox banner copy (`Hosted preview sandbox: simulated Atlassian data, not connected to Atlassian Cloud.`), added K6 `llmAdapter.ts` purity test, and separated offline vs live benchmark labels.

## 2026-12-16 09:00 +05:30 — F1 Live Install & Capability Probe
- Installed v3.0.0 onto Jira & Confluence on https://one-atlas-zajw.atlassian.net (Rovo-enabled demo site).
- Verified inside real Jira (Apps -> Understudy): JIRA LIVE, LLM LIVE, TWG FALLBACK.

## 2026-12-17 00:03 +05:30 — Live Jira Verification (v3.11.0) & Submission Pack
- Live verified on `https://one-atlas-zajw.atlassian.net`: `JIRA LIVE`, `LLM LIVE`, `TWG FALLBACK`, `7/7` Truth claims `HOLDS` (incl. `CLSD-257` approval), Confluence `DEC-024` `rev 11` repair write-back, `Leadership`/`Sales Ops` `PASS`, `Support`/`On-call` `FAIL_MISSING`.
- Created `docs/COST.md`, `docs/DEVPOST_SUBMISSION.md`, `docs/VIDEO_SHOTLIST.md`, and `docs/SCORECARD.md`.
