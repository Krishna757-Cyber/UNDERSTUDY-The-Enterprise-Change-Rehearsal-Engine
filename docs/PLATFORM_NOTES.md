# UNDERSTUDY — Atlassian Forge Platform Notes (P0 Recon)

Verified against `developer.atlassian.com` documentation and `@forge/*` packages (`@forge/manifest@13.10.0`, `@forge/lint@6.4.2`, `@forge/api@8.6.0`, `@forge/bridge@7.5.0`, `@forge/resolver@2.0.2`, `@forge/kvs@2.1.4`, `@forge/events@3.0.12`, `@forge/llm@1.1.1`, `@forge/realtime@1.0.3`).

## 1. Local Environment & Tooling Check

- **OS**: Windows
- **Node.js**: `v24.17.0`
- **npm**: `11.17.0`, **pnpm**: `11.8.0`
- **Git**: `2.52.0.windows.1`
- **Forge CLI**: `@forge/cli@16.1.0` specifies `engines: { node: '^22.23.4 || ^24.22.1 || >=26.12.1' }` and is not globally installed on this workstation yet; `forge login` has not been performed yet. Local manifest & code validation runs against `@forge/manifest` + `@forge/lint` (`npm run forge:lint`) until the user upgrades Node (e.g., `>=24.22.1` or `22.23.4+`), installs `@forge/cli`, and runs `forge login`.

## 2. Manifest Runtime & Multi-Product Compatibility

- **Runtime**: `app.runtime.name: nodejs22.x` (also supports `nodejs24.x`; `nodejs22.x` chosen for broad Forge compatibility and extended-duration support).
- **Cross-Product Compatibility (`Jira` + `Confluence`)**:
  - Calling `requestConfluence()` from a Jira-hosted Forge app requires `app.compatibility` declaring one required product and the other optional:
    - `jira: { required: true }`
    - `confluence: { required: false }`
  - **Documented platform caveats**:
    1. Multi-product compatibility apps currently cannot be listed as **free** Marketplace listings (Atlassian Marketplace restricts free listings to single-product apps).
    2. Installation order matters for external MCP exposure (`rovo:mcp`): install on Jira first, then connect Confluence via Atlassian Administration -> Connected apps.
    3. If Confluence is not connected on a site, Understudy detects `401`/`403`/`UNAVAILABLE` in its capability probe and degrades gracefully to Jira-only context (`FALLBACK` / `UNAVAILABLE`).

## 3. Verified Forge Modules

| Capability | Manifest Module Key | Purpose in Understudy | Notes / Limits |
| :--- | :--- | :--- | :--- |
| App Shell | `jira:globalPage` | Main Backstage Cinema Custom UI workspace | 1 top-level `globalPage` per app; sub-routes handled client-side |
| Issue Entry | `jira:issuePanel` | Issue verdict, tests, `"Rehearse this change"` | Custom UI resource `issue-panel` |
| Confluence Badge | `confluence:contentBylineItem` | Verdict badge on launch/decision pages | Optional cross-product module |
| Rehearsal Gate | `jira:workflowValidator` | Synchronous workflow transition gate | Mutually exclusive `function` vs `expression`; defaults to `company-managed` unless `projectTypes: ['company-managed', 'team-managed']` is specified; returns `{ result: boolean, errorMessage?: string }`. Note: `jira:workflowCondition` is expression-only so validator is used. |
| Product Triggers | `trigger` | Drift detection on Jira & Confluence updates | Events: `avi:jira:updated:issue`, `avi:jira:created:issuelink`, `avi:jira:deleted:issuelink`, `avi:jira:commented:issue`, `avi:jira:released:version`, `avi:confluence:created:page`, `avi:confluence:updated:page`. Delivery delay up to ~3 min; filter `event.selfGenerated` to prevent loops. |
| Scheduled Triggers | `scheduledTrigger` | Daily re-check, Readiness Runway checkpoints, weekly drill | Max **5** `scheduledTrigger` modules per app; intervals: `'fiveMinute' | 'hour' | 'day' | 'week'` (max 1 `'fiveMinute'`). Max function `timeoutSeconds: 900`. |
| Async Queues | `consumer` + `@forge/events` `Queue` | Background rehearsal runs & benchmark runs | Max **50 events/push**, **200 KB** payload/push, `delayInSeconds` 0–900, max 1,000 cyclic invocations, function timeout up to 900s. |
| Forge LLM | `llm` (`model: [claude]`) + `@forge/llm` | Rehearsal verification & repair proposal drafting | Up to 100 RPM, 500,000 TPM, 5-min inference timeout. Adding `llm` triggers a major version upgrade requiring admin approval. No free hackathon credits -> enforce hard budgets & cache. |
| Rovo Agent | `rovo:agent` | `"Stage Manager"` calm backstage assistant | References `action` keys; Rovo invokes `GET` actions without interruption, and mutation verbs (`CREATE`/`UPDATE`/`DELETE`/`TRIGGER`) signal state modification. |
| Rovo Actions | `action` | Shared actions for Rovo Agent & MCP | `actionVerb`: `GET | CREATE | UPDATE | DELETE | TRIGGER`, strict `inputs` schema. |
| MCP Exposure | `rovo:mcp` + `app.rovo` | Expose read-only preflight & verdict tools | Off by default per installation; site/org admin enables under Atlassian Admin -> Connected apps -> Tools. Endpoint: `https://mcp.atlassian.com/forge/<appId>` via OAuth 2.1. |

## 4. Verified APIs & Endpoints

- **Jira REST API v3**:
  - JQL search uses **`POST /rest/api/3/search/jql`** / `GET /rest/api/3/search/jql` with cursor pagination (`nextPageToken`, NOT deprecated `/rest/api/3/search` or `startAt`).
  - Issue CRUD / comments / links / versions: `/rest/api/3/issue`, `/rest/api/3/issue/{key}`, `/rest/api/3/issue/{key}/comment`, `/rest/api/3/issueLink`, `/rest/api/3/project`, `/rest/api/3/project/{key}/version`, `/rest/api/3/version/{id}`.
- **Confluence REST API v2 & CQL**:
  - Spaces: `GET /wiki/api/v2/spaces`, `POST /wiki/api/v2/spaces` (requires numeric `spaceId` for page creation).
  - Pages: `GET /wiki/api/v2/pages/{id}?body-format=storage`, `POST /wiki/api/v2/pages`, `PUT /wiki/api/v2/pages/{id}` (must increment `version.number`).
  - Search: CQL search via Confluence REST API (`GET /wiki/rest/api/content/search?cql=...`), with fallback page listing when CQL is scoped.
- **Teamwork Graph API (`api.asUser().requestTeamworkGraph(...)`)**:
  - GraphQL endpoint gated by granular per-object scopes (`read:graph:issue:jira`, `read:graph:page:confluence`, `read:graph:user:atlassian`, `read:graph:team:atlassian`). Missing an intermediate traversal scope returns empty results silently rather than throwing.
  - Raw inline `cypherQuery` is restricted/unavailable to new apps; prefer native **curated queries** (`atlassianUserAssignedJiraWorkItems`, `atlassianUserWorkItems`, `atlassianUserContent`, `atlassianUserRecentlyViewed`) plus runtime probe (`LIVE` only if a curated query succeeds, otherwise `FALLBACK` to REST links / CQL / JQL).
- **Forge LLM (`@forge/llm`)**:
  - `list()` probes model availability; `chat()` executes completions and returns `choices[0].message.content` + `usage` (`input_tokens`, `output_tokens`, `total_tokens`).
- **Forge Realtime (`@forge/realtime` + `@forge/bridge` `realtime`)**:
  - Confirmed available (`@forge/realtime@1.0.3`). Backend publishes progress events; frontend subscribes with polling fallback when realtime socket is unavailable.

## 5. Storage Architecture Decision: `@forge/kvs` vs Forge SQL

- **Decision**: Use **`@forge/kvs`** (with structured key namespaces, composite lookup indexes, and 240 KiB payload discipline) as the primary persistence layer behind a clean `StoragePort` interface.
- **Why**:
  1. `jira:workflowValidator` is synchronous on every workflow transition and must stay sub-100ms with zero REST/LLM fanout. Single-key KVS reads (`verdict:<scenarioId>`, `gatePolicy:<id>`, `waiver:<scenarioId>`) require no SQL connection warm-up or DDL migration runner.
  2. Introducing Forge SQL triggers major-version tenant consent and requires programmatic per-installation DDL migrations without native foreign-key cascades.
  3. `@forge/kvs` enforces 240 KiB per value and 4,000 reads/writes per minute (10 KB chunks), which directly encourages Understudy's data-minimization guarantee (excerpts, hashes, and version refs only — never whole documents).

## 6. Security & Principals

- **Content retrieval, rehearsals, write-backs, seeding**: strictly `api.asUser()`.
- **App plumbing, schedulers, queue progress, stored-verdict gate reads**: `api.asApp()`.
- **Scope minimization**: declare exact classic/granular scopes needed and verify every resolver with `zod` + server-side `asUser` checks before mutations.