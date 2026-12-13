import api, { route } from '@forge/api';
import { callWithRateLimitRetry } from './httpClient';
import type { JsmPort, JsmRequestRecord, ProbeResult } from './types';

export class JsmRestAdapter implements JsmPort {
  public async probe(): Promise<ProbeResult> {
    try {
      const res = await callWithRateLimitRetry(
        () => api.asUser().requestJira(route`/rest/servicedeskapi/servicedesk?limit=5`),
        'JSM servicedesk probe',
      );
      const data = (await res.json()) as { values?: Array<{ id: string }> };
      return {
        ok: true,
        state: 'LIVE',
        detail: `Jira Service Management connected (${data.values?.length ?? 0} service desks visible)`,
      };
    } catch (err) {
      return {
        ok: false,
        state: 'UNAVAILABLE',
        detail: `JSM unavailable or not licensed on site: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  public async listRecentRequests(projectKeys?: string[]): Promise<JsmRequestRecord[]> {
    try {
      const res = await callWithRateLimitRetry(
        () => api.asUser().requestJira(route`/rest/servicedeskapi/request?limit=25`),
        'JSM listRecentRequests',
      );
      const json = (await res.json()) as {
        values?: Array<{
          issueId: string;
          issueKey: string;
          serviceDeskId: string;
          currentStatus?: { status?: string; statusDate?: { iso8601?: string } };
          requestFieldValues?: Array<{ fieldId?: string; value?: unknown }>;
          _links?: { web?: string };
        }>;
      };
      const items = (json.values ?? []).map((r) => {
        const summaryField = r.requestFieldValues?.find((f) => f.fieldId === 'summary');
        const projectKey = r.issueKey.split('-')[0] ?? '';
        return {
          issueId: String(r.issueId),
          issueKey: r.issueKey,
          serviceDeskId: String(r.serviceDeskId),
          projectKey,
          summary: typeof summaryField?.value === 'string' ? summaryField.value : r.issueKey,
          status: r.currentStatus?.status ?? 'Open',
          updatedAt: r.currentStatus?.statusDate?.iso8601 ?? new Date().toISOString(),
          url: r._links?.web ?? `/browse/${r.issueKey}`,
        };
      });
      if (!projectKeys || projectKeys.length === 0) return items;
      return items.filter((item) => projectKeys.includes(item.projectKey));
    } catch {
      return [];
    }
  }
}
