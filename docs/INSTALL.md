# UNDERSTUDY — Installation, Deployment & Fresh-Site Setup Guide

## 1. Workstation Prerequisites (Required for Live Forge CLI Deploy)

`@forge/cli@16.1.0` requires Node.js **`^22.23.4 || ^24.22.1 || >=26.12.1`**.

```bash
node -v                  # Ensure Node >= 22.23.4 or >= 24.22.1 (current local: v24.17.0)
npm install -g @forge/cli
forge login              # Authenticate with your Atlassian developer account & API token
```

## 2. Build, Register & Deploy

```bash
npm install
npm --prefix static/app install
npm --prefix static/issue-panel install

npm run check:all        # Typecheck, ESLint/Prettier, Forge manifest lint, Vitest, Production UI build
forge register           # Updates manifest.yml app.id with your real Forge App ID
forge deploy -e development
```

> Note: Keep **`npm run build`** clean before every `forge deploy` because `resources` point to `static/app/build` and `static/issue-panel/build`.

## 3. Multi-Product Installation Order (Jira -> Confluence)

Because `manifest.yml` declares `app.compatibility` (`jira: required: true`, `confluence: required: false`):

1. **Install on Jira first**:
   ```bash
   forge install --product jira --site <your-site>.atlassian.net -e development
   ```
2. **Connect Confluence on the same site** (required for cross-product Decision pages, FAQ/Runbook rehearsals, and Readiness Report page publishing):
   - Either run `forge install --product confluence --site <your-site>.atlassian.net -e development`
   - Or open **Atlassian Administration -> Connected apps -> Understudy -> Connect Confluence** and approve scopes as Org/Site Admin.
3. **Approve Scopes & Forge LLM Consent**:
   - Accept the least-privilege scope prompt (`docs/PERMISSIONS.md`) and ensure **Forge LLM (`claude`)** usage is enabled in the Atlassian developer/site environment.

## 4. Enable Rovo Agent & External MCP Exposure (`rovo:mcp`)

- **Rovo Agent (`Stage Manager`)**: Available immediately in Atlassian Rovo chat once installed on a Rovo-enabled site.
- **External MCP (`understudy-mcp`)**: Preview feature, **off by default** per installation.
  1. Open **Atlassian Administration -> Apps -> Connected apps** (or site Settings -> Rovo MCP).
  2. Locate **Understudy Preflight MCP** -> toggle **Enable external MCP access**.
  3. Point external MCP clients at `https://mcp.atlassian.com/forge/<appId>` using OAuth 2.1, then follow `skill.md`.

## 5. Fresh-Site Demo Verification

1. Open **Jira -> Apps -> Understudy**.
2. Review **Settings -> Capabilities** (shows `LIVE`, `FALLBACK`, or `UNAVAILABLE` based on real runtime probes).
3. Click **Judge Path** in the top bar (or open **Settings -> Demo Workspace** and click **Load Demo Workspace**).
   - If the user lacks project/space creation rights, enter an existing Jira project key and Confluence space key; Understudy degrades gracefully and tags every created object `[Understudy Demo]`.
4. Follow `docs/JUDGE_PATH.md` to walk the entire change rehearsal loop in under 5 minutes.
5. Remove all seeded artifacts cleanly any time via **Settings -> Remove Demo Workspace** (tracked by `SeedManifest`).