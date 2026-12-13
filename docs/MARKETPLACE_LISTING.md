# UNDERSTUDY — Atlassian Marketplace Listing Draft

- **App Name**: Understudy — The Enterprise Change Rehearsal Engine
- **Tagline**: Know what changed. Test what breaks. Prepare everyone before it happens.
- **Categories**: DevOps, Project Management, AI / Rovo Agents
- **Hosting / Platform**: Runs on Atlassian (Forge `nodejs22.x`, zero external network egress)
- **Compatibility**: Jira Cloud (`required: true`) + Confluence Cloud (`required: false`) — note per Atlassian Marketplace rules, multi-product compatibility apps require a Paid via Atlassian / paid listing tier rather than Free.

## Short Summary (<= 160 chars)

Rehearse software releases, decisions, and handovers against live Jira, Confluence & Teamwork Graph context before shipping. Includes Rovo agent & MCP preflight.

## Key Capabilities

- **Truth Engine**: Tracks deterministic assumptions, dependencies, and release approvals on Jira issues and Confluence DEC tables.
- **Audience Rehearsal Harness**: Tests whether Support, Sales Ops, On-call SRE, Leadership, and Stand-ins can complete critical tasks using only their permission-scoped context, with deterministic verbatim quote verification.
- **Consequence Map & Path to Go**: Maps exact gaps to owners with a non-persisted deterministic what-if simulator.
- **Human-in-the-Loop Repairs**: Drafts missing FAQs, runbooks, and handover cards; writes back as the approving user via REST and automatically re-runs tests.
- **Rehearsal Gate & Readiness Runway**: Optional zero-latency `jira:workflowValidator` workflow gate with audited expiring waivers plus T-7 / T-3 / T-1 scheduled checkpoints.
- **Rovo Agent (`Stage Manager`) & MCP Preflight (`check-change-safety`)**: Surfaces blockers and Path to Go to AI coding/deployment agents.

## Privacy, Security & Data Deletion

- All content retrieval, rehearsals, and writes execute as the acting user (`api.asUser()`).
- Prompt-injection isolation treats Atlassian pages as untrusted data and verifies every quote verbatim.
- Stores hashes, revisions, and short excerpts only (under Forge KVS 240 KiB limits) with configurable retention and one-click **Delete all Understudy data**.