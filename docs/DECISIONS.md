# UNDERSTUDY — Architecture & Scope Decisions

## DEC-001 — Persistence: `@forge/kvs` over Forge SQL
- **Date**: 2026-12-13 (P0)
- **Decision**: Use `@forge/kvs` behind `src/storage/storagePort.ts` (`src/storage/kvsStorage.ts` in Forge, `src/storage/memoryStorage.ts` for isolated tests/localhost sandbox).
- **Alternatives**: Forge SQL (`@forge/sql`).
- **Reason**: `jira:workflowValidator` runs synchronously on transitions and must stay sub-100ms with zero REST/LLM fanout. Single-key KVS reads avoid SQL warm-up/DDL migration complexity while enforcing 240 KiB data minimization.

## DEC-002 — Teamwork Graph Strategy: Curated Queries + Honest `FALLBACK`
- **Date**: 2026-12-13 (P0/P2)
- **Decision**: Probe `api.asUser().requestTeamworkGraph(...)` at runtime in `src/adapters/capabilityProbe.ts`; mark `LIVE` only on live query success, otherwise `FALLBACK` to Jira/Confluence REST links in `src/adapters/twgAdapter.ts`.
- **Alternatives**: Hard-require Teamwork Graph scopes or inline Cypher queries.
- **Reason**: Inline Cypher is unavailable to new Forge apps and TWG is Preview; honest fallback keeps Impact Map, Consequence Map, and Footprint operational on fresh sites.

## DEC-003 — Deadline Guard & Verification Boundary
- **Date**: 2026-12-14 10:33 +05:30 (~7.6 days remaining before Dec 21 EOD IST real target; Dec 22 buffer)
- **Decision**: Because fewer than 10 days remain and `@forge/cli` is not installed on this workstation (plus Atlassian login, org-admin scope consent, optional live gate attachment, MCP exposure toggle, and Forge LLM budget are human-only steps), all P0–P17 code, UI, 3D Stage, Story Mode, offline benchmark, axe-core WCAG audit, and docs are built and verified locally via Vitest + headless Chrome WebGL CDP, while live cloud gates are explicitly marked `NOT-DONE (Blocked: Human Forge CLI / Atlassian site steps)` in `docs/TRACEABILITY.md`.
- **Alternatives**: Fabricate live Atlassian dev-site screenshots or mark live gates verified locally.
- **Reason**: Section 0 Rule 4 and Section A forbid fake integrations or unverified live claims.
