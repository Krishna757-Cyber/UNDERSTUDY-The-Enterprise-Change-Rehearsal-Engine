# UNDERSTUDY — Permissions & Scopes Justification

Every permission scope declared in `manifest.yml` follows least-privilege principles: all content reads, rehearsals, demo seeding, and repair write-backs execute under `api.asUser()`. App-level calls (`api.asApp()`) are strictly limited to app-owned KVS storage, asynchronous queues, triggers, and stored-verdict reads inside the synchronous workflow validator.

| Scope | Principal | Justification (One-Line) |
| :--- | :--- | :--- |
| `storage:app` | `asApp` | Persist scenarios, claims, drift events, rehearsal excerpts/hashes, repair drafts, waivers, and append-only audit logs in `@forge/kvs`. |
| `read:jira-work` | `asUser` | Read Jira issues, statuses, links, comments, versions, and JQL search results during rehearsals, Truth checks, and Footprint mapping. |
| `write:jira-work` | `asUser` | Apply human-approved Jira comments, review issues, and `[Understudy Demo]` issue creation/cleanup. |
| `read:jira-user` | `asUser` | Identify the acting user (`accountId` / display name) for `asUser` permission filtering, continuity consent, and audit attribution. |
| `manage:jira-project` | `asUser` | Create and cleanly remove the isolated `[Understudy Demo]` project (`PAYDEMO`) when the user has admin rights; degrades gracefully to an existing project if absent. |
| `manage:jira-configuration` | `asUser` | Create and delete fix versions (`Payments 3.2 - International`) during `[Understudy Demo]` setup/removal and inspect project configuration. |
| `read:confluence-content.all` | `asUser` | Read Confluence page storage bodies via CQL search responses when building audience-scoped rehearsal context and Truth checks. |
| `read:confluence-content.summary` | `asUser` | Retrieve Confluence page metadata and summaries in cross-product CQL searches. |
| `read:confluence-space.summary` | `asUser` | Enumerate Confluence spaces to match audience scopes and prompt repair destinations. |
| `write:confluence-content` | `asUser` | Write human-approved repair patches, published Readiness Reports, and demo pages cleanly via Confluence REST. |
| `read:page:confluence` | `asUser` | Fetch Confluence REST v2 pages (`storage` format and version numbers) for Claims parsing, Drift detection, and Rehearsal retrieval. |
| `write:page:confluence` | `asUser` | Update or create Confluence pages after human repair approval or explicit Readiness Report publication. |
| `delete:page:confluence` | `asUser` | Cleanly remove `[Understudy Demo]` and `[Understudy Benchmark]` sandbox Confluence pages during teardown. |
| `search:confluence` | `asUser` | Run targeted audience-scoped CQL queries (`GET /wiki/rest/api/content/search`) during rehearsal candidate retrieval. |
| `read:space:confluence` | `asUser` | Resolve numeric Confluence `spaceId` from `spaceKey` before REST v2 page creation. |
| `write:space:confluence` | `asUser` | Provision the isolated `[Understudy Demo]` Confluence space (`UDEMO`) on fresh demo sites when permitted; falls back to an existing space otherwise. |
| `read:servicedesk-request` | `asUser` | Optional probe and read of JSM requests for Support audience rehearsal scope when JSM is installed; surfaces `UNAVAILABLE` gracefully when absent. |
| `read:graph:issue:jira` | `asUser` | Query Teamwork Graph Jira work-item relationships for Impact Map and Continuity Footprint (`LIVE` when permitted, `FALLBACK` to REST otherwise). |
| `read:graph:page:confluence` | `asUser` | Query Teamwork Graph Confluence authorship/viewing edges for Impact Map and Continuity Footprint (`LIVE` or `FALLBACK`). |
| `read:graph:user:atlassian` | `asUser` | Traverse Teamwork Graph user-to-work and user-to-content curated queries as the acting user. |
| `read:graph:team:atlassian` | `asUser` | Resolve team boundaries on Teamwork Graph edges when available. |
| `read:graph:project:jira` | `asUser` | Traverse Jira project nodes linked to scenarios in Teamwork Graph curated queries. |
| `read:graph:version:jira` | `asUser` | Traverse Jira version nodes linked to release scenarios in Teamwork Graph curated queries. |
| `read:graph:space:confluence` | `asUser` | Traverse Confluence space nodes when building Teamwork Graph impact relationships. |

## Security & Privacy Notes

- **Multi-product Compatibility (`app.compatibility`)**: `jira: required: true`, `confluence: required: false`. Understudy works even if Confluence or JSM is unavailable on a site.
- **No External Egress**: Understudy declares zero external `permissions.external` network egress; all AI inference uses Atlassian-hosted Forge LLM (`llm: model: [claude]`).
- **Continuity Privacy**: Private guided-handover answers require explicit subject opt-in and are excluded from `who-knows` MCP responses.