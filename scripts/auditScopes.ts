import fs from 'node:fs';
import yaml from 'js-yaml';

interface ManifestShape {
  modules?: {
    function?: Array<{ key: string; handler: string }>;
  };
  permissions?: {
    scopes?: string[];
  };
}

const manifestRaw = fs.readFileSync('manifest.yml', 'utf8');
const manifest = yaml.load(manifestRaw) as ManifestShape;
const scopes = manifest.permissions?.scopes ?? [];
const functions = manifest.modules?.function ?? [];

const srcIndex = fs.readFileSync('src/index.ts', 'utf8');
for (const fn of functions) {
  const [mod, exp] = fn.handler.split('.');
  if (mod !== 'index' || !exp) {
    throw new Error(`Unexpected handler format: ${fn.handler}`);
  }
  const re = new RegExp(`export\\s+(?:const|async\\s+function|function)\\s+${exp}\\b`);
  if (!re.test(srcIndex)) {
    throw new Error(`Manifest function "${fn.key}" references missing export "${exp}" in src/index.ts`);
  }
}

const jiraSrc = fs.readFileSync('src/adapters/jiraAdapter.ts', 'utf8');
const confSrc = fs.readFileSync('src/adapters/confluenceAdapter.ts', 'utf8');
const jsmSrc = fs.readFileSync('src/adapters/jsmAdapter.ts', 'utf8');
const twgSrc = fs.readFileSync('src/adapters/twgAdapter.ts', 'utf8');

const BANNED_SCOPES = [
  'manage:jira-configuration',
  'read:confluence-content.all',
  'read:confluence-space.summary',
  'write:confluence-content',
  'read:graph:team:atlassian',
  'read:graph:project:jira',
  'read:graph:version:jira',
];

for (const s of scopes) {
  if (BANNED_SCOPES.includes(s)) {
    throw new Error(`Broad/redundant scope "${s}" is disallowed in manifest.yml (K3)`);
  }
}

const scopeEvidence: Record<string, boolean> = {
  'storage:app': fs.existsSync('src/storage/kvsStorage.ts'),
  'read:jira-work': jiraSrc.includes('/rest/api/3/issue') || jiraSrc.includes('/rest/api/3/search/jql'),
  'write:jira-work': jiraSrc.includes("method: 'POST'") || jiraSrc.includes("method: 'PUT'"),
  'read:jira-user': jiraSrc.includes('/rest/api/3/myself'),
  'read:page:confluence': confSrc.includes('/wiki/api/v2/pages/'),
  'write:page:confluence': confSrc.includes('/wiki/api/v2/pages') && confSrc.includes("method: 'POST'"),
  'delete:page:confluence': confSrc.includes("method: 'DELETE'"),
  'read:space:confluence': confSrc.includes('/wiki/api/v2/spaces'),
  'search:confluence': confSrc.includes('/wiki/rest/api/content/search'),
  'manage:jira-project': jiraSrc.includes('/rest/api/3/version'),
  'read:confluence-content.summary': manifestRaw.includes('avi:confluence:updated:page'),
  'write:space:confluence': confSrc.includes('/wiki/api/v2/spaces') && confSrc.includes("method: 'POST'"),
  'read:servicedesk-request': jsmSrc.includes('/rest/servicedeskapi/'),
  'read:graph:issue:jira': twgSrc.includes('JiraWorkItem') || twgSrc.includes('atlassianUserAssignedJiraWorkItems'),
  'read:graph:page:confluence': twgSrc.includes('ConfluencePage'),
  'read:graph:user:atlassian': twgSrc.includes('requestTeamworkGraph'),
  'read:graph:space:confluence': twgSrc.includes('space { key name }'),
};

for (const s of scopes) {
  if (!scopeEvidence[s]) {
    throw new Error(`Scope "${s}" in manifest.yml has no verified API call in src/`);
  }
}

console.info(`Scope & handler audit passed: ${scopes.length} minimal scopes, ${functions.length} handlers verified.`);
