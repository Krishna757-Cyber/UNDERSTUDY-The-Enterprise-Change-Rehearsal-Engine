# UNDERSTUDY — Permissions & Least-Privilege Scopes (K3)

All content retrieval, rehearsals, and repair write-backs execute strictly as the acting user (`api.asUser()`). `api.asApp()` is used only for app-owned `@forge/kvs` plumbing, async queue consumers, scheduled triggers, and precomputed stored-verdict reads in `jira:workflowValidator`.

## Declared Scopes (17 Minimal, `@forge/lint`-Verified Scopes)

Removed site-admin scope (`manage:jira-configuration`), redundant classic Confluence scopes (`read:confluence-content.all`, `read:confluence-space.summary`, `write:confluence-content`), and unused Teamwork Graph scopes (`read:graph:team:atlassian`, `read:graph:project:jira`, `read:graph:version:jira`). Enforced automatically by `npm run audit:scopes` (`scripts/auditScopes.ts`).

| Scope | Justification (Verified API Call / Trigger) |
| :--- | :--- |
| `storage:app` | Persist scenarios, claims, rehearsal excerpts/hashes, verdicts, waivers, and audit events in `@forge/kvs`. |
| `read:jira-work` | Read Jira issues, epics, fix versions, links, and JQL search (`/rest/api/3/search/jql`). |
| `write:jira-work` | Create/transition/comment on `[Understudy Demo]` issues and apply human-approved Jira repairs. |
| `read:jira-user` | Identify acting user (`/rest/api/3/myself`) and check `mypermissions` before showing Approve buttons. |
| `manage:jira-project` | Create/remove `[Understudy Demo]` fix versions (`POST/DELETE /rest/api/3/version`); degrades gracefully if user lacks project-admin permission. |
| `read:confluence-content.summary` | Required by Forge product triggers `avi:confluence:created:page` and `avi:confluence:updated:page`. |
| `read:page:confluence` | Fetch Confluence decision tables, runbooks, FAQs, and version numbers (`/wiki/api/v2/pages/{id}`). |
| `write:page:confluence` | Apply human-approved Repair proposals and publish Readiness Reports (`/wiki/api/v2/pages`). |
| `delete:page:confluence` | Clean removal of `[Understudy Demo]` and `[Understudy Benchmark]` pages via `SeedManifest`. |
| `read:space:confluence` | List accessible spaces (`/wiki/api/v2/spaces`) for audience scoping and demo seeding. |
| `write:space:confluence` | Create isolated `[Understudy Demo]` / `[Understudy Benchmark]` Confluence spaces (`POST /wiki/api/v2/spaces`); falls back to existing space if denied. |
| `search:confluence` | Targeted CQL retrieval (`/wiki/rest/api/content/search`) scoped by audience spaces. |
| `read:servicedesk-request` | Probe JSM availability and include visible JSM context in Support rehearsals (`FALLBACK` if absent). |
| `read:graph:issue:jira` | Query `JiraWorkItem` edges via `requestTeamworkGraph` when `LIVE`. |
| `read:graph:page:confluence` | Query `ConfluencePage` authorship/contribution edges via `requestTeamworkGraph` when `LIVE`. |
| `read:graph:user:atlassian` | Resolve user ARI context for `atlassianUserAssignedJiraWorkItems` / `atlassianUserContent` / `atlassianUserRecentlyViewed`. |
| `read:graph:space:confluence` | Read `space { key name }` on TWG `ConfluencePage` nodes for audience scope matching. |
