# UNDERSTUDY — Agent Preflight Demo (`check-change-safety`)

Understudy exposes `check-change-safety` via **`rovo:mcp`** (`key: understudy-mcp`, Understudy Preflight MCP) and **`rovo:agent`** (`Stage Manager`) so CI/CD bots, IDE coding agents, and Rovo Studio agents ask *"is this change safe to ship right now?"* before acting.

## 1. Contract (`src/rovo/rovoActions.ts` -> `check-change-safety`)

**Input**:
- `changeRef` (`string`, required): Jira issue key (e.g., `PAYDEMO-3`), version ID, Confluence page ID, or scenario description.
- `intent` (`string`, optional): `MERGE | DEPLOY | CONFIG_CHANGE | RELEASE`.

**Output**:
- `status`: `GO | REVIEW | HOLD | INSUFFICIENT_EVIDENCE | NO_SCENARIO`
- `plainLabel`: `"Ready" | "Ready with conditions" | "Not ready" | "Can't tell yet" | "No matching scenario"`
- `verdictAgeMs` + `stale` (`boolean` compared against `GatePolicy.maxAgeHours`)
- `blockers[]`: derived Consequence items (`id`, `kind`, `summary`, `owner`, caller-readable `evidenceRefs`)
- `pathToGo[]`: ordered remediation steps (including `requiresHuman: true` flags)
- `waivers[]`: active non-expired waivers
- `stopRequired`: `true` when `status === 'HOLD'`
- Read-only: **never** triggers rehearsals or writes.

## 2. Recorded End-to-End Integration Proof (Verified in `tests/goldenPathAndMcpChaos.test.ts`)

1. **Before Repairs & Approval (`HOLD`)**:
   - Calling `check-change-safety` with `{ changeRef: releaseApprovalIssueKey, intent: 'RELEASE' }` returns:
     - `status: "HOLD"`, `plainLabel: "Not ready"`, `stopRequired: true`
     - `blockers`: derived Consequence items citing missing Support countries FAQ & On-call rollback runbook
     - `pathToGo`: ordered remediation steps identifying the responsible human owners
   - Following `skill.md`, the calling agent treats `HOLD` as a hard STOP condition and does not merge/deploy.
2. **After Human-Approved Repairs & Release Approval (`GO`)**:
   - Repeating the exact same `check-change-safety` call returns:
     - `status: "GO"`, `plainLabel: "Ready"`, `stopRequired: false`
     - `blockers: []`
     - Permission-filtered source links verified during rehearsal.
3. **Unrelated Work Item (`NO_SCENARIO`)**:
   - Calling `check-change-safety` with `{ changeRef: 'UNKNOWN-999', intent: 'MERGE' }` returns `status: "NO_SCENARIO"` with `instruction: "Report NO_SCENARIO honestly instead of guessing."`

## 3. Running Live Against a Deployed Site (External MCP or Rovo Studio)

External MCP exposure on Forge (`https://mcp.atlassian.com/forge/<appId>`) is a Preview feature that starts **disabled by default**:

1. Ensure the app is deployed and installed on Jira (and Confluence if used), following `docs/INSTALL.md`.
2. In Atlassian Administration -> **Connected apps** -> **Understudy Preflight MCP** -> enable external MCP exposure.
3. Authenticate your MCP client with OAuth 2.1 (`https://mcp.atlassian.com/forge/<appId>`), attach `skill.md`, and run `check-change-safety` against `PAYDEMO-3`.
4. If external MCP preview toggle is unavailable on a tenant, invoke **Stage Manager** directly inside Atlassian Rovo chat/Studio using the same underlying actions (`Stage Manager` audit logs record every real invocation under `STAGE_MANAGER_TOOL:*`).

> **Current live-site verification status**: Tested end-to-end against recorded Jira/Confluence/LLM adapters in `tests/goldenPathAndMcpChaos.test.ts`; live site OAuth 2.1 external MCP verification awaits human `forge deploy` and admin MCP enablement.