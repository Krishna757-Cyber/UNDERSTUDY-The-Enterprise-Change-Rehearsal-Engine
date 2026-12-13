# UNDERSTUDY — Judge Walkthrough Path (< 5 Minutes on a Fresh Site)

This walkthrough verifies the signature scenario (**"International Payments Launch ships Friday"** / `Payments 3.2 International Launch`) from a blank site with zero prior setup. Click **Judge Path** in the top navigation bar to open the interactive checklist overlay backed by real persisted state.

## Minute 0:00 - 0:45 · Install, Story Mode & Live Capability Probe

1. Open **Jira -> Apps -> Understudy**.
2. First run opens **Story Mode** (always skippable via **Skip to the Stage**; illustrative frames carry `"Illustrative, not a live result"`).
3. Open **Settings -> Capabilities**: verify each integration reports `LIVE`, `FALLBACK`, or `UNAVAILABLE` honestly from live runtime probes.

## Minute 0:45 - 1:30 · One-Click Seed (`[Understudy Demo]`) & Real Drift

1. Click **Load Demo Workspace** in **Judge Path** (or Settings).
   - Creates real Jira epic, 20+ issues, customer commitments (`ACME GmbH needs SEPA by Dec 20`), release approval issue, fix version, DEC-024 Assumptions table, API notes, Support FAQ (genuinely missing supported countries), On-call Runbook (genuinely missing rollback steps), and Lead Notes (single-contributor).
2. Click **Apply Demo Change**:
   - Performs a real Confluence REST v2 update on `[Understudy Demo] Provider A API v3 Notes` (version `1` -> `2`).
   - Truth Engine flags the assumption **`AT_RISK` (`POTENTIAL_DRIFT`)** with a deduplicated `DriftEvent`.

## Minute 1:30 - 2:45 · Rehearse Across Audiences -> `HOLD ("Not ready")`

1. Click **Run Rehearsals**:
   - Dispatches audience-scoped rehearsals (`asUser` intersected with each audience's Confluence spaces & Jira/JSM projects).
   - **Support (`CRITICAL`)**: `FAIL_MISSING` (`Supported countries list` absent).
   - **On-call (`CRITICAL`)**: `FAIL_MISSING` (`Step-by-step rollback procedure` & verification absent).
   - **Sales Ops (`IMPORTANT`)**: `PASS` (`ACME GmbH` commitment verified verbatim).
2. Open **Verdict**: inspect **`Hold.`** (`Not ready`), the **Consequence Map** (`"Support cannot currently verify..."`), and the ordered **Path to Go**; toggle a checkbox to preview a deterministic **`Hypothetical`** what-if without persisting anything.
3. Open **Stage**: inspect the 3D Stage Plot (coral/arctic lighting, pulsing edges, flickering broken claim edges, wireframe **Ghost** nodes for missing context) or toggle **2D Plot** for deterministic table + SVG parity.

## Minute 2:45 - 4:00 · Repair, Release Approval & `GO ("Ready")`

1. Open **Repairs** -> draft proposals for the failed Support FAQ and On-call Runbook rehearsals -> edit the `[NEEDS OWNER INPUT]` sections -> click **Approve & Apply** (only enabled if `asUser` permission passes).
   - Writes real updates back to Confluence and automatically re-runs affected rehearsals -> **`PASS`**.
2. Open **Truth**: acknowledge/update the Provider A API v3 baseline and transition the Release Approval issue (`PAYDEMO-3`) to `Approved` / Done.
3. Return to **Verdict** / **Stage**: verdict flips to **`Go.`** (`Ready`), Triggering the warm **LIGHTS UP** reveal, and click **Generate Readiness Report** (deterministic markdown preview + Confluence/Jira publish button).

## Minute 4:00 - 4:45 · Continuity, Pre-Commit, Gate Dry Run, Runway, Benchmark & Agent Preflight

- **Pre-commit (`PROPOSED_CHANGE`)**: Open issue `[Understudy Demo] Add JPY payouts...` -> click **Rehearse this change** in the Jira issue panel.
- **Continuity (`TRANSITION`)**: Open **Continuity -> Map Footprint -> Opt in consent -> Submit Handover Answer -> HANDOVER_CARD**.
- **Gate & Benchmark**: Open **Settings -> Gate -> Gate DRY RUN** (`HOLD` -> `BLOCKED`, `GO` -> `ALLOWED`), check **Readiness Runway** (`T-7`/`T-3`/`T-1`), and view **Benchmark**.
- **Rovo & MCP**: Ask **Stage Manager** in Rovo or run `check-change-safety` (`docs/AGENT_PREFLIGHT_DEMO.md`).