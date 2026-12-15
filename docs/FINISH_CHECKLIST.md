# UNDERSTUDY — Finish Checklist (F0 -> F11)

Real Target: **Dec 21, 2026 EOD IST** (Buffer: Dec 22; Hard Close: Dec 23, 01:30 IST)

## Phases & Gates
- [x] **F0 BASELINE**: `npm run verify` green (28 backend + 7 UI/axe tests), Node `v24.17.0`, Forge CLI `14.2.0` logged in, `manifest.yml` registered (`bdc8d76e-4bdc-405a-a726-aa869f4352db`), NOT-DONE rows & K1–K13 catalogued.
- [ ] **F1 TOOLCHAIN, REGISTER, FIRST DEPLOY**: Provision Rovo-enabled demo site (`forge site provision`, human), `forge install` on Jira + Confluence, verify Jira global page opens in real Jira & capability probe reports honest LIVE/FALLBACK.
- [ ] **F2 MANIFEST & SCOPE HARDENING (K3, K12)**: Remove broad/unused admin/delete/write scopes, add `scripts/auditScopes.ts` in `verify`, update `docs/PERMISSIONS.md`, verify `forge lint` + backend handler exports.
- [ ] **F3 BUILD-TIME SEPARATION & SANDBOX CLARITY (K4, K5, K6, K7)**: Separate `forge` vs `vercel` build targets (`VITE_APP_TARGET`), bundle-grep check in `verify` proving zero sandbox code in Forge build, honest Vercel landing page (`/`) + `/sandbox`, jargon removal, `llmAdapter.ts` zero-fact-ID test, offline vs live benchmark labelling.
- [ ] **F4 LIVE SEEDER & TRUTH ENGINE**: Live seed/reload/remove/re-load on real Atlassian site, real edit -> 1 deduped `DriftEvent`, approval claim flip.
- [ ] **F5 LIVE REHEARSALS WITH FORGE LLM**: Live `@forge/llm` rehearsals, 5 fresh-seed runs, 0 false passes on critical facts, `docs/COST.md` + per-installation kill-switch & caps.
- [ ] **F6 LIVE REPAIR, READINESS REPORT, PRE-COMMIT**: Live `HOLD -> repair -> GO` write-back in Confluence/Jira, Readiness Report page publish, `jira:issuePanel` pre-commit test.
- [ ] **F7 ROVO AGENT, MCP & AGENT PREFLIGHT**: Live Stage Manager in Rovo Chat, external MCP `check-change-safety` transcripts (`HOLD` -> `GO`) in `docs/AGENT_PREFLIGHT_DEMO.md`, `docs/BONUS_EVIDENCE.md`.
- [ ] **F8 GATE, WAIVERS & RUNWAY**: Live `jira:workflowValidator` blocked / waived / allowed, p95 latency from logs, Readiness Runway checkpoints.
- [ ] **F9 LIVE BENCHMARK**: Live capped benchmark (3–5 repeats) via Settings, `docs/BENCHMARK.md` (offline vs live separated), sandbox cleanup verified.
- [ ] **F10 FIRST-MINUTE EXPERIENCE & JIRA QA (K8, K9, K10, K11, Section E)**: Focused empty start state, 1-click `Load demo workspace and rehearse`, simplified header + `More` menu, <90s time-to-verdict, degraded modes, in-Jira `axe` & FPS/light-dark QA.
- [ ] **F11 MARKETPLACE, SUBMISSION PACK, FINAL AUDITS**: Marketplace listing/review ticket, 2nd fresh demo site install test, 5 golden-path runs, `docs/DEVPOST_SUBMISSION.md`, `docs/VIDEO_SHOTLIST.md`, `docs/SCORECARD.md`.

## Known Issues (K1–K13)
- [x] **K1**: Node `v24.17.0` + Forge CLI `14.2.0` logged in (`krishnagopalrathore757@gmail.com`). (Optional upgrade to `@forge/cli@latest` if needed).
- [x] **K2**: `manifest.yml` `app.id` registered to `ari:cloud:ecosystem::app/bdc8d76e-4bdc-405a-a726-aa869f4352db`.
- [ ] **K3**: Scope hygiene + `auditScopes.ts` + `docs/PERMISSIONS.md`.
- [ ] **K4**: Build-time `forge` vs `vercel` separation + Forge bundle grep guard.
- [ ] **K5**: Honest Vercel banner/landing + jargon cleanup + i18n audit.
- [ ] **K6**: `llmAdapter.ts` pure test (no fact-ID matchers).
- [ ] **K7**: Offline vs live benchmark labelling.
- [ ] **K8**: First-minute empty start state + simplified header (Section E).
- [ ] **K9**: Visual hierarchy & calm data-screen contrast.
- [ ] **K10**: Jira iframe QA (themes, 1280x720/1920x1080, <24fps 2D fallback).
- [ ] **K11**: Fresh-site degraded modes live.
- [ ] **K12**: Backend handler bundling check (`src/index.ts` <-> `manifest.yml`).
- [ ] **K13**: Final `DEVPOST_SUBMISSION.md`, `VIDEO_SHOTLIST.md`, `SCORECARD.md`.
