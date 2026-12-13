# Understudy Agent Preflight Skill (`understudy-preflight`)

Use Understudy's read-only Atlassian Rovo MCP tools before merging code, deploying releases, mutating infrastructure config, or recommending production go-live.

## MCP Server

- **Manifest Key**: `understudy-mcp` (`rovo:mcp`, Understudy Preflight MCP)
- **Endpoint Pattern**: `https://mcp.atlassian.com/forge/<appId>` (OAuth 2.1, enabled per site installation by an Atlassian org/site admin)

## Mandatory Behavioral Contract

1. **Always run `check-change-safety` first** with `{ changeRef, intent }` (`MERGE | DEPLOY | CONFIG_CHANGE | RELEASE`).
2. **Treat `HOLD` ("Not ready") as a hard STOP condition**:
   - Do **NOT** override `HOLD`.
   - Do **NOT** generate workarounds, waive gates, or create approvals. (Agents can NEVER create/approve repairs or grant/revoke waivers.)
   - Surface every returned `blockers` entry, evidence URL, owner, and the deterministic `pathToGo` sequence directly to the human requester.
3. **Report `NO_SCENARIO` honestly**:
   - If `check-change-safety` returns `status: "NO_SCENARIO"`, report that no Understudy rehearsal scenario matches `changeRef`. Never guess readiness or fabricate an approval.
4. **Respect caller permissions**:
   - All outputs are already filtered by the authenticated caller's Jira/Confluence permissions. Do not infer hidden pages or restricted issues.
5. **For `REVIEW` ("Ready with conditions") or `INSUFFICIENT_EVIDENCE` ("Can't tell yet")**:
   - Present the exact `stale` flag, `verdictAgeMs`, and open `pathToGo` steps to the human decision-maker before proceeding.

## Exposed Read-Only Tools (`rovo:mcp`)

| Tool Key | Description | Required Inputs |
| :--- | :--- | :--- |
| `check-change-safety` | Primary preflight verdict, blockers, waivers, staleness, and Path to Go | `changeRef` (issue key, version ID, page ID, or summary), optional `intent` |
| `get-path-to-go` | Deterministic ordered owner remediation plan & Consequence Map | `scenarioId` |
| `get-verdict` | Deterministic overall verdict, plain label, axis breakdown, and active waivers | `scenarioId` |
| `list-failed-rehearsals` | Failed audience rehearsals, missing facts, and conflicted sources | `scenarioId` |
| `explain-claim` | Claim rules, current status (`HOLDS`/`AT_RISK`/`BROKEN`/`UNVERIFIED`), and drift events | `claimId` |
| `who-knows` | Visible Continuity coverage and owners (excludes private interview answers) | `query` (issue key, page ID, or account ID) |
| `get-readiness-report` | Deterministic, evidence-backed Readiness Report markdown | `scenarioId` |