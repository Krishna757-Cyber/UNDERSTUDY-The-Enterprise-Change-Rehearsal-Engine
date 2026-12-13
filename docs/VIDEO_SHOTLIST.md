# UNDERSTUDY — Codegeist 2026 Video Shot List (4:35 Total, <= 4:45 Cap)

**Audio/Narration Tone**: Calm, authoritative, backstage rehearsal voice. No filler, no exaggeration.

---

### 0:00 - 0:25 · Hook & Problem Framing (Optional P16 Trailer / Story Mode)
- **Visual**: P16 standalone trailer scene (`trailer/index.html`) or Story Mode CUE 01-03 inside Jira transitioning from `"Hold."` to `"Go."`.
- **On-screen text**: *"Know what changed. Test what breaks. Prepare everyone before it happens."*
- **Narration**: "In *Site Reliability Engineering* (O'Reilly), Google's SRE team reports that roughly 70% of outages in its production systems come from changes to live systems. Information usually exists — it just never reaches Support, On-call, or Ops before go-live. Understudy is the Change Rehearsal Engine for Jira, Confluence, Teamwork Graph, and Rovo."

### 0:25 - 1:05 · Proof Moment 1: Fresh-Site Seed, Capability Probe & Real Drift Trigger
- **Clicks**: Open **Jira -> Apps -> Understudy -> Settings** -> show honest **Capabilities** (`LIVE` / `FALLBACK` / `UNAVAILABLE`) -> Click **Judge Path** -> **Load Demo** -> **Apply Demo Change**.
- **On-screen text**: *"Real Jira & Confluence objects ([Understudy Demo]) -> Real page edit -> Potential Drift"*
- **Narration**: "From a fresh site, Load Demo creates 20+ real Jira issues, DEC-024 Assumptions, Support FAQs, and an On-call Runbook with real gaps. One edit to Provider A API Notes fires Understudy's Truth trigger and flags the dependency AT_RISK."

### 1:05 - 2:00 · Proof Moment 2: Audience Rehearsals, Consequence Map, Path to Go & Gate
- **Clicks**: **Run Rehearsals** -> Open **Verdict (`Hold.` / Not ready)** -> Hover **Consequence Map** -> Check **What-If** box (highlight *"Hypothetical"* dashed preview) -> Open **Stage** (orbit 3D plot, click Coral Ghost node for missing FAQ countries, toggle **2D Plot**).
- **On-screen text**: *"Hold. Not ready — Derived Consequences & Deterministic Path to Go"*
- **Narration**: "Understudy runs audience-scoped rehearsals using only what each team can access and verifying every answer verbatim. Support fails without supported countries; On-call lacks rollback steps. The Consequence Map shows who is unprepared, and Path to Go orders every blocker by owner."
- **Optional Gate beat**: Open **Settings -> Gate DRY RUN** on the Release Approval issue -> shows `BLOCKED` without calling an LLM or REST API.

### 2:00 - 3:05 · Proof Moment 3: Human-Approved Repairs, Approval & Lights Up to GO
- **Clicks**: Open **Repairs** -> inspect draft-vs-target preview -> supply real country list & rollback steps -> **Approve & Apply** (writes back as user -> automatically re-runs Support & On-call tests to `PASS`) -> Open **Truth** -> Grant Release Approval -> Return to **Stage**.
- **On-screen text**: *"Zero unapproved writes -> Auto Re-Rehearsal -> Go. Ready"*
- **Narration**: "Agents never write automatically. After human approval writes the fixes back to Confluence, affected tests re-run automatically and flip to PASS. With release approval granted, Stage Manager brings up the house lights: Verdict flips to GO, and Understudy generates a deterministic Readiness Report."

### 3:05 - 3:55 · Proof Moment 4: Agent Preflight (`check-change-safety` HOLD -> GO), Pre-Commit & Runway
- **Clicks**: Show external MCP / Rovo Studio calling `check-change-safety` -> stopped on `HOLD` -> allowed on `GO` (plus `NO_SCENARIO` behavior). Briefly open the seeded Change Request issue panel and click **Rehearse this change (`PROPOSED_CHANGE`)**, plus inspect **Readiness Runway** (`T-7`/`T-3`/`T-1`) and **Continuity** opt-in handover cards.

### 3:55 - 4:35 · Mutation Benchmark & Close
- **Clicks**: Open **Settings -> Benchmark** -> show mutation-tested verification metrics (`docs/BENCHMARK.md`, 100% deterministic offline detection rate, 0% critical false pass, 0% prompt-injection flip) -> Open **Story Mode** closing card.
- **On-screen text**: *"Don't just ship change. Rehearse it."*