# UNDERSTUDY — Rehearsal Gate (`jira:workflowValidator`) & Waivers Guide

Understudy turns a scenario verdict from an informational badge into a real release control using **`jira:workflowValidator`** (`key: understudy-rehearsal-gate` in `manifest.yml`). Note that `jira:workflowCondition` supports Jira Expressions only and cannot run Forge functions, so the workflow validator is used intentionally.

## 1. Latency & Safety Architecture

- **Synchronous execution path (`src/triggers/handlers.ts` -> `handleWorkflowGateValidator`)**:
  - Makes **0 Forge LLM calls** and **0 Atlassian REST fan-out calls**.
  - Reads stored `Scenario` (by issue anchor), `Verdict`, `GatePolicy`, and `Waiver`s from `@forge/kvs` only.
  - Logs every outcome (`ALLOWED`, `BLOCKED`, `WAIVED`, `NO_SCENARIO`, `FAIL_OPEN`) as an append-only `GateDecision` with measured latency (`latencyMs`).
- **Privacy on Rejection**: Workflow rejection messages leak **no** restricted issue keys or page quotes (e.g., `"Understudy: Not ready - 2 check(s) failing. Open Understudy to review."`). Detailed Consequence Map items stay inside Understudy where the viewer's own `asUser` permissions govern visibility.
- **Unmapped Issues**: Any Jira issue not anchored to an Understudy scenario passes (`NO_SCENARIO`) so normal engineering work is never blocked.

## 2. Attaching the Validator to a Jira Workflow (Optional Step)

1. Open **Jira -> Project Settings -> Workflows** -> Edit the workflow governing your change-request or release-approval issue type.
2. Select the release transition (e.g., **`Approve release`** or **`Done`**).
3. Open **Validators -> Add validator -> Understudy Rehearsal Gate** (works in both **company-managed** and **team-managed** projects via `projectTypes: ['company-managed', 'team-managed']`).
4. Publish the workflow draft.

## 3. Policy Defaults, Staleness & Expiring Waivers

- **`GatePolicy` defaults**:
  - `blockOn`: `['HOLD']` (configurable to add `'REVIEW'` or `'INSUFFICIENT_EVIDENCE'`).
  - `maxAgeHours`: `24` (stale verdicts return `"Understudy: Rehearsal outdated. Re-run readiness checks in Understudy."`).
  - `approvalWindowDays`: `2` (unmet critical `APPROVAL_GRANTED` claims count as `AT_RISK` outside the window and `BROKEN` within 2 days of `targetDate`).
  - `failMode`: `'FAIL_OPEN'` by default (logs `FAIL_OPEN` if KVS storage is unreachable; configurable to `'FAIL_CLOSED'`).
- **Expiring Waivers (`src/engines/gateEngine.ts`)**:
  - Authorized approvers listed in `GatePolicy.approverAccountIds` can grant a temporary waiver for one scenario.
  - Requires a reason of at least **20 characters** and an explicit expiry (`1-14 days`).
  - Displays on the verdict chip as `Not ready — waived by <Name> until <Date>`, auto-expires by timestamp, and can be revoked anytime. AI agents/MCP tools can **never** create or revoke waivers.

## 4. Testing Without Mutating Workflows (Settings -> Gate DRY RUN)

Before attaching the workflow validator, open **Settings -> Gate**, enter an anchored issue key (for example `PAYDEMO-3`), and click **Gate DRY RUN**. It runs the exact `runStoredGateEvaluation` code path and appends a `GateDecision` audit entry.