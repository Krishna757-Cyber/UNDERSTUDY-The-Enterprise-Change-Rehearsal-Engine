import { getAppContext } from '@forge/api';
import type { CapabilityStatus } from '../domain/types';
import type { StoragePort } from '../storage/storagePort';
import type {
  AdapterBundle,
  ConfluencePort,
  JiraPort,
  JsmPort,
  LlmPort,
  QueuePort,
  TwgPort,
} from './types';

export function createAdapterBundle(deps: {
  jira: JiraPort;
  confluence: ConfluencePort;
  jsm: JsmPort;
  twg: TwgPort;
  llm: LlmPort;
  queue: QueuePort;
  storage: StoragePort;
}): AdapterBundle {
  return {
    jira: deps.jira,
    confluence: deps.confluence,
    jsm: deps.jsm,
    twg: deps.twg,
    llm: deps.llm,
    queue: deps.queue,
    async probeAll(): Promise<CapabilityStatus[]> {
      const now = new Date().toISOString();
      const [jira, confluence, jsm, twg, llm, queue, kvsHealth] = await Promise.all([
        deps.jira.probe(),
        deps.confluence.probe(),
        deps.jsm.probe(),
        deps.twg.probe(),
        deps.llm.probe(),
        deps.queue.probe(),
        deps.storage.probeHealth(),
      ]);

      let mcpState: CapabilityStatus['state'] = 'FALLBACK';
      let mcpDetail =
        'Manifest declares rovo:mcp tools; external MCP exposure is off by default and requires site admin enablement in Connected apps -> Tools.';
      try {
        const ctx = getAppContext();
        if (ctx?.appAri) {
          mcpState = 'FALLBACK';
          mcpDetail = `Declared rovo:mcp on ${ctx.appAri}. In-app / Rovo Studio ready; external MCP endpoint requires admin opt-in.`;
        }
      } catch {
        mcpState = 'UNAVAILABLE';
        mcpDetail = 'Outside Forge runtime context; rovo:mcp cannot be probed locally.';
      }

      return [
        { capability: 'JIRA_REST', state: jira.state, probedAt: now, detail: jira.detail },
        {
          capability: 'CONFLUENCE_REST',
          state: confluence.state,
          probedAt: now,
          detail: confluence.detail,
        },
        { capability: 'JSM_REST', state: jsm.state, probedAt: now, detail: jsm.detail },
        { capability: 'TEAMWORK_GRAPH', state: twg.state, probedAt: now, detail: twg.detail },
        { capability: 'FORGE_LLM', state: llm.state, probedAt: now, detail: llm.detail },
        { capability: 'ASYNC_QUEUE', state: queue.state, probedAt: now, detail: queue.detail },
        {
          capability: 'STORAGE_KVS',
          state: kvsHealth.ok ? 'LIVE' : 'UNAVAILABLE',
          probedAt: now,
          detail: kvsHealth.detail,
        },
        { capability: 'ROVO_MCP', state: mcpState, probedAt: now, detail: mcpDetail },
      ];
    },
  };
}
