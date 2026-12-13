# UNDERSTUDY — Verification Evidence Log

This record strictly separates **locally executed & observed verification** from **live Atlassian tenant verification** (which requires human `forge login` / `forge register` / `forge deploy` / `forge install`).

## 1. Verified Locally (Executed After Final Code Edits)

| Check | Command | Observed Result |
| :--- | :--- | :--- |
| TypeScript Strict Check (Root, Custom UI, Issue Panel) | `npm run typecheck` | Passed (`0` errors across all 3 packages). |
| ESLint & Prettier | `npm run lint` | Passed (`0` ESLint errors, `0` Prettier issues across source, test, UI, and panel files). |
| Manifest & Forge Lint | `npm run forge:lint` | `Manifest schema check passed (0 errors, 0 warnings). Forge client-side lint: 0 errors, 0 warnings, 0 approvals across 42 files.` |
| Backend Unit, Property, Integration, Golden Path & Chaos Suites | `npm test` | `4 passed (4)` suites, `28 passed (28)` tests (`verdictAndConsequence`, `truthAndRehearsal`, `gateRunwayReportSeeder`, `goldenPathAndMcpChaos`). |
| Custom UI & WCAG 2.2 AA Accessibility (`axe-core`) Suite | `npm --prefix static/app run test` | `1 passed (1)` file, `7 passed (7)` tests (`0` critical/serious `axe-core` violations across screens + newest-run Stage graph regression test). |
| Headless Chromium WebGL E2E Verification (Localhost Sandbox) | Hardware-WebGL Chromium CDP (`1280×720`, `1440×840`) | Verified full golden path (`Load Demo -> Drift -> Rehearse -> HOLD -> Draft Repairs -> Fill/Approve -> Truth Re-confirm & Approval -> GO`) across Stage 3D HUD/presets/Sweep, 2D Plot, Story Mode, Continuity, Command Palette, `localhost:5174` Issue Panel, and `/trailer` with `0` console/404/WebGL errors and `0` horizontal overflow. |
| Offline Deterministic Benchmark | `npm run benchmark:offline` | Saved `benchmark/results/offline-latest.json`: detection `1.0`, critical false pass `0`, false fail `0`, injection flip `0`, stability `1.0`, p50 `0.050 ms`, p95 `0.416 ms`. |
| Production Builds & Bundle Budgets | `npm run build` | Succeeded cleanly. `static/app` main chunk gzip `106.28 kB` (budget <= 350 KB), lazy `three-stage` chunk gzip `324.18 kB` (budget <= 450 KB), `gsap-story` gzip `44.49 kB`, `static/issue-panel` main chunk gzip `73.16 kB`. |


### Production Dependency Audit (`npm audit --omit=dev`)

- Root (`@forge/api`, `@forge/events`, `@forge/kvs`, `@forge/llm`, `@forge/realtime`, `@forge/resolver`, `zod`): **7 moderate** transitive findings (`css-what` via `@forge/manifest` / `cheerio`; `glob` / `minimatch`). Resolving `css-what` requires `npm audit fix --force`, which downgrades `@forge/manifest` to `10.0.0` (breaking).
- `static/app` & `static/issue-panel` (React 19 + Vite + R3F + DOMPurify + `@forge/bridge`): **12 findings (7 moderate, 5 high)** inside transitive Atlassian dependencies (`css-what`, `glob`, `minimatch`, `prosemirror-view` via `@atlaskit/adf-schema` inside `@forge/bridge`). Understudy renders sanitized Markdown via `dompurify` and does not expose ProseMirror editors. `npm audit fix --force` would downgrade `@forge/bridge` to `5.8.0`.
## 2. Pending Human Deployment & Live Site Verification

Because this workstation has Node `v24.17.0` (`@forge/cli@16.1.0` requires `^22.23.4 || ^24.22.1 || >=26.12.1`), `@forge/cli` is not installed, and no Atlassian API token / `forge login` session exists here, the following checks **have not been run against a live Atlassian Cloud site yet**:

1. `forge register`, `forge deploy -e development`, and `forge install` onto a fresh Jira + Confluence site (`docs/INSTALL.md`).
2. Live runtime verification of **Jira / Confluence / JSM / Teamwork Graph / Forge LLM** probes in Settings inside the Jira iframe.
3. Live **3D Stage Canvas** frame-rate & Chromium visual WCAG contrast check at `1280x720` and `1920x1080`, plus iframe scroll behavior in **Story Mode**.
4. Live `runLiveMutationBenchmark` cost/latency capture with `@forge/llm`.
5. Live **Stage Manager** chat in Rovo and external OAuth 2.1 **MCP (`check-change-safety`)** invocation (`docs/AGENT_PREFLIGHT_DEMO.md`).
6. Live **Jira workflow validator (`understudy-rehearsal-gate`)** transition block/waive check (`docs/GATE_SETUP.md`).