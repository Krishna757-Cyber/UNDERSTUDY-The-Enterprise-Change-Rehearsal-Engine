# UNDERSTUDY — The Enterprise Change Rehearsal Engine
Master build brief · Atlassian Codegeist 2026 · Atlassian Forge app
Positioning: "Know what changed. Test what breaks. Prepare everyone before it happens."
Story tagline: "Don't just ship change. Rehearse it."
Brief version 2: adds the Change Rehearsal Engine framing, Consequence Map and Path to Go, pre-commit mode with a Readiness Report, the Rehearsal Gate with waivers, the Readiness Runway, Agent Preflight, and the mutation-tested benchmark. Phases are renumbered P0-P17.

## A. EXECUTION PROTOCOL (v3 Single-Run Edition)

- **Source of truth**: `UNDERSTUDY_BRIEF.md` in repo root.
- **Autonomous mode**: P0 -> P15 in order, then Section 17 audits (P16/P17 optional). Verify with `npm run verify`, update `docs/CHECKLIST.md`, `docs/BUILD_LOG.md`, `docs/TRACEABILITY.md`, save evidence under `docs/evidence/P<n>/`.
- **Human-only stops**: (a) Atlassian API token and `forge login`; (b) approving scopes and installing as an org admin; (c) attaching the workflow validator to a transition; (d) enabling external MCP exposure; (e) setting a Forge LLM budget; (f) creating a second fresh demo site for verification.
- **Deadline guard**: Submission closes Dec 23, 2026 at 1:30 am IST (Dec 22, 12:00 pm PT); real target Dec 21 EOD IST (Dec 22 buffer). Fewer than 10 days remain -> prioritize P0-P10, 2D Plot, offline/capped benchmark, DRY RUN gate, honesty tests, submission pack; drop P16/P17/live gate if threatening submission.

## 0. OPERATING RULES (read first, obey always)

You are one elite team: principal software architect, senior Atlassian Forge engineer, React/TypeScript engineer, WebGL/Three.js creative developer, GSAP motion designer, enterprise product designer, AI-agent engineer, and QA/security/accessibility engineer.

Priority order when goals conflict: (1) a truthful, working core loop; (2) security and permission-correctness; (3) accessibility; (4) clarity of UX; (5) cinematic polish. Never sacrifice 1-3 for 5.

1. Read this whole brief. Then inspect the workspace: files, package.json, git status, Node version, Forge CLI version and login state. Preserve existing work. Never blindly overwrite. If work from an earlier version of this brief already exists, reconcile it with this version instead of restarting.
2. Execute ONLY the phase you are told to execute (Section 14). End every phase with: all checks green, docs/CHECKLIST.md and docs/BUILD_LOG.md updated, one git commit, and a short report (Done / How verified / Not done / Risks).
3. Research before platform code. Read the CURRENT official documentation on developer.atlassian.com: Forge manifest reference, Custom UI, resolvers and @forge/bridge, product events and triggers, scheduled triggers, async events and queues, storage and SQL, scopes and permissions, workflow validators (jira:workflowValidator) and conditions, Rovo modules (rovo:agent, rovo:action), rovo:mcp, the Teamwork Graph API, Forge LLM, and distribution/installation links. Record every module key, scope, API, limit and doc URL you rely on in docs/PLATFORM_NOTES.md. NEVER invent module keys, scopes, endpoints or limits. If docs are unclear or a feature is unavailable, say so, build an honest adapter with a fallback, and continue.
4. Truthfulness. No fake integrations. No fabricated Jira/Confluence content, graph relationships, rehearsal outcomes, benchmark numbers, outcomes or evidence. A capability badge shows LIVE only if it was probed successfully at runtime. Demo data are REAL objects created by the seeder in the user's own site, labelled "[Understudy Demo]". Every verdict, alert and number must be traceable to stored evidence.
5. Done means done: UI -> resolver -> persistence -> Atlassian API -> error handling all work and are tested. A button existing is not done. Never swap a working integration for a mock to make the UI look complete.
6. Do not stop at a plan. Install, build, deploy to the dev site, verify in the real product, fix.
7. If you need something only the human can do (forge login or API token, approving scopes, org-admin install, attaching the workflow validator, enabling external MCP exposure, setting a Forge LLM budget), stop, give exact steps, then continue. Never write tokens or secrets into files, logs or commits.
8. Strict TypeScript, ESLint, Prettier, small modules, no dead code, no duplicated blocks.
9. DERIVED, NOT PREDICTED. "Consequences" are derived from failed rehearsals, rule results and graph edges. Never predict or simulate real-world outcomes with an LLM. Use wording such as "cannot currently ...", never "will fail ...". Hypothetical what-if results are computed by deterministic rules and always labelled "Hypothetical".
10. ILLUSTRATIVE CONTENT. Anything that is not live data (Story Mode examples, documentation screenshots, empty-state samples) must be labelled "Illustrative, not a live result" in the UI or the doc.

## 1. WHAT WE ARE OPTIMISING FOR

Atlassian Codegeist 2026: build a Forge app that integrates at least one Atlassian product or platform capability (Jira, Confluence, JSM, Bitbucket, Teamwork Graph, Rovo). Theme: "Build with context. Ship with confidence."
Judged equally (20% each): Technological Implementation (a genuine, non-trivial, working app; not a shallow wrapper or a single hardcoded demo path), Design (a complete, coherent product experience), Potential Impact (a credible, specific real problem for a real audience), Innovation/Idea, Presentation (a video under 5 minutes showing it working end to end).
Bonus tracks we must be GENUINELY eligible for, each evidenced in code and in docs/BONUS_EVIDENCE.md: (a) Rovo agent: rovo:agent + rovo:action; (b) MCP: tools exposed through rovo:mcp; (c) Teamwork Graph: consume the Teamwork Graph API (connector optional); (d) Marketplace: submitted for listing.
Judges install through an installation link on Rovo-enabled demo sites and test a FRESH site. Nothing may depend on our own data or undocumented setup. The whole core story must be demonstrable in under 5 minutes.
These already exist as commodity Marketplace products. Do NOT build them as the product: decision registries/logs, release-notes or document generators, stale/contradictory-page scanners, offboarding ownership scanners, risk registers. Our differentiator is the CHANGE REHEARSAL ENGINE: executable rehearsals over a context graph, a gate that enforces them, and proof that they work.
Impact framing (README, video and Marketplace copy only; never shown as a statistic inside the UI): changes to live systems are a leading cause of outages. Google's SRE team reports that roughly 70% of its outages come from changes to live systems (Site Reliability Engineering, O'Reilly). Always attribute it, say it is Google's finding about production systems, and never present it as a universal law. Audiences: change and release managers and approval boards, Support and Customer Ops, engineering managers, and teams that let AI agents make changes. Do not cite any other statistic unless you verified its source and can link it.

## 2. THE PRODUCT

Signature feature: THE CHANGE REHEARSAL ENGINE. Before an organisation commits to a change, Understudy rehearses its readiness. It tests whether the truth, the reach and the continuity behind the change hold up against real data, shows exactly who is unprepared and why, and ends in an evidence-backed plan with owners and approvals.

Insight: organisations rarely fail at change because information is missing. They fail because context does not reach the people (or agents) who must act at the moment of change, and nobody tests that it did. Context dies at three moments: over time (assumptions go stale), across boundaries (engineering ships; Support, Sales and Ops are blindsided), and across people (the one who knew is unavailable). One fix for all three: REHEARSE. Run executable tests over a context graph before the moment arrives.

Core object: a SCENARIO, a change under rehearsal. Three+1 triggers: RELEASE (a Jira version or epic nearing release), DECISION_CHANGE (a decision page or one of its assumptions changes), TRANSITION (a person or role handover), PROPOSED_CHANGE (a change that is not yet approved: rehearse it BEFORE committing).
Three intelligence layers (verdict axes):
- TRUTH: verify decisions, assumptions, approvals and evidence.
- REACH: trace the impact across teams, projects and knowledge, and test whether each affected audience can act.
- CONTINUITY: verify ownership, readiness and handoffs.
Signature experience: REHEARSE CHANGE -> DISCOVER CONSEQUENCES -> PREPARE THE ORGANISATION -> APPROVE ACTIONS.
The five questions every rehearsal answers:
1. Truth: is the original decision still valid, and are its approvals in place?
2. Reach: which engineering, support, sales and operations audiences are affected, and can they act with the context they can reach?
3. Continuity: can the responsible people explain and execute the required changes?
4. Rehearsal: what is unprepared if the change goes ahead now with the current missing information? (the Consequence Map, derived from failed rehearsals, never predicted)
5. Action: an evidence-backed remediation plan (Path to Go) with owners and approvals, executed only after human approval.

Verdicts always show a plain-language label next to the verdict word:
- GO = "Ready"; REVIEW = "Ready with conditions"; HOLD = "Not ready"; INSUFFICIENT_EVIDENCE = "Can't tell yet".

Loop: Trigger -> Map (Teamwork Graph + Jira + Confluence + JSM) -> Rehearse (agents attempt realistic tasks using only each audience's reachable context; answers must cite verified evidence) -> Verdict (explicit rules, never an invented percentage) -> Consequences and Path to Go (deterministic) -> Repair (ONLY for failed rehearsals: draft the missing artefact, a human approves, write back, re-rehearse, the verdict updates) -> optional Gate (a Jira workflow validator enforces the verdict on a transition, with audited waivers) -> Readiness Report.

Ceiling-raising capabilities:
- Consequence Map and Path to Go (4.7)
- Pre-commit mode and Readiness Report (4.8)
- Rehearsal Gate (4.9)
- Readiness Runway (4.10)
- Agent Preflight (Section 5, MCP)
- Mutation-tested rehearsals (4.11)
- Outcome capture (4.12, STRETCH)
## 3. DOMAIN MODEL (strict TypeScript types + zod schemas, schema-versioned)

- Scenario: id, kind (RELEASE | DECISION_CHANGE | TRANSITION | PROPOSED_CHANGE), title, anchors {jiraVersionId?, epicKeys[], issueKeys[], confluencePageIds[], subjectAccountId?}, targetDate?, audiences[], requiredAxes[] (default TRUTH + REACH; CONTINUITY when kind is TRANSITION or enabled), gatePolicyId?, createdBy, createdAt, status.
- SourceRef: type (JIRA_ISSUE | JIRA_COMMENT | CONFLUENCE_PAGE | CONFLUENCE_COMMENT | JSM_REQUEST | TWG_OBJECT), id, url, title, version/updatedAt, excerptHash, retrievedVia (TWG | REST | APP).
- Claim: id, scenarioId, text, criticality (CRITICAL | IMPORTANT | ROUTINE), source (SourceRef + captured revision), owner accountId, rules[], status (HOLDS | AT_RISK | BROKEN | UNVERIFIED), lastCheckedAt.
- ClaimRule (deterministic discriminated union): ISSUE_STATUS_IN, ISSUE_FIELD_EQUALS, ISSUE_DUE_NOT_AFTER, ISSUE_NOT_REOPENED_SINCE, PAGE_UNCHANGED_SINCE_REVISION, PAGE_SECTION_CONTAINS, VERSION_RELEASE_DATE_NOT_AFTER, LINKED_ISSUES_ALL_DONE, OWNER_ASSIGNED, APPROVAL_GRANTED, plus ADVISORY_SEMANTIC (advisory only; may raise AT_RISK, never BROKEN).
- DriftEvent, Audience, RehearsalTest, RehearsalRun, MissingContext, RepairProposal, FootprintItem, Verdict, ConsequenceItem, PathToGoStep, Waiver, GatePolicy, GateDecision, ReadinessReport, RunwayCheckpoint, BenchmarkCase, BenchmarkRun, OutcomeLink, AuditEvent, CapabilityStatus, SeedManifest.

## 4. ENGINES (4.1-4.12)

- 4.1 Truth engine (claims, approvals, drift, fingerprint deduplication)
- 4.2 Rehearsal harness (asUser + audience scope, untrusted source isolation, deterministic quote verification, conflict detection, cache, budgets, async queue)
- 4.3 Reach engine (impact map with TWG/REST/APP provenance, affected audiences, reach matrix)
- 4.4 Continuity engine (TWG/REST footprint, opt-in consent, guided handover -> HANDOVER_CARD, stand-in drills)
- 4.5 Verdict engine (rule-based pure function, plainLabel Ready/Ready with conditions/Not ready/Can't tell yet, explainVerdict tree)
- 4.6 Repair engine (failed rehearsals only, permission-checked approvals, idempotent REST write-back, auto re-run)
- 4.7 Consequence Map and Path to Go (deterministic; never predicts outcomes with an LLM; hypothetical whatIf never persisted)
- 4.8 Pre-commit mode (PROPOSED_CHANGE) and deterministic Readiness Report (NO LLM text, publish only on human click)
- 4.9 Rehearsal Gate (`jira:workflowValidator`, reads stored verdict only, 0 REST/LLM calls, expiring/revocable waivers, GateDecision log)
- 4.10 Readiness Runway (T-7/T-3/T-1 scheduled checkpoints, cache-aware, deduplicated escalation)
- 4.11 Benchmark: 8-mutation catalogue + controls, `[Understudy Benchmark]` live sandbox & offline deterministic suite
- 4.12 Outcome capture (minimum linked-outcomes threshold guard)

## 5-16. INTEGRATION, SEEDER, SCREENS, BACKSTAGE CINEMA, 3D STAGE, STORY MODE, SECURITY, TESTING & PHASES P0-P17

See `docs/CHECKLIST.md`, `docs/ARCHITECTURE.md`, `docs/PLATFORM_NOTES.md`, `docs/BONUS_EVIDENCE.md`, and `docs/VERIFICATION.md` for phase-by-phase implementation evidence and live verification prerequisites.

## 17. FINAL AUDITS (run after P15, before declaring done)

- **A. CONFORMANCE AUDIT**: walk `docs/TRACEABILITY.md` row by row against Sections 2-13; verify each `DONE-VERIFIED` row by re-checking evidence; fix or document every gap.
- **B. STRICT JUDGE AUDIT**: score Technological Implementation, Design, Potential Impact, Innovation, Presentation out of 20 each with evidence. Break-test empty site, missing permissions, LLM down, adversarial fixture, stale verdict, expired waiver, `NO_SCENARIO`. Do not claim any bonus track without live verification.
- **C. FINAL REPORT**: post Section 15 report.

## 18. RECOVERY PROTOCOL

Stop adding features. Reproduce failure, find root cause, fix, add regression test, rerun `npm run verify`, record in `docs/BUILD_LOG.md`. Document platform limitations in `docs/PLATFORM_NOTES.md` with honest fallback.
