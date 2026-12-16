import api, { route } from '@forge/api';
import { UnderstudyError } from '../domain/errors';
import { callWithRateLimitRetry } from './httpClient';
import { storageHtmlToPlainText } from './textUtils';
import type { ConfluencePageRecord, ConfluencePort, ProbeResult } from './types';

interface RawConfluencePageV2 {
  id: string;
  title: string;
  spaceId: string;
  authorId?: string;
  createdAt?: string;
  version?: { number?: number; createdAt?: string; authorId?: string };
  body?: { storage?: { value?: string } };
  _links?: { base?: string; webui?: string };
}

export class ConfluenceRestAdapter implements ConfluencePort {
  private readonly spaceCache = new Map<string, { id: string; key: string; name: string }>();

  public async probe(): Promise<ProbeResult> {
    try {
      const spaces = await this.listSpaces();
      return {
        ok: true,
        state: 'LIVE',
        detail: `Confluence REST v2 connected (${spaces.length} visible spaces)`,
      };
    } catch (err) {
      return {
        ok: false,
        state: 'UNAVAILABLE',
        detail: err instanceof Error ? err.message : String(err),
      };
    }
  }

  public async canWriteSpace(spaceKey: string): Promise<boolean> {
    try {
      const space = await this.getSpaceByKey(spaceKey);
      return Boolean(space);
    } catch {
      return false;
    }
  }

  public async listSpaces(): Promise<Array<{ id: string; key: string; name: string }>> {
    const res = await callWithRateLimitRetry(
      () => api.asUser().requestConfluence(route`/wiki/api/v2/spaces?limit=50`),
      'Confluence listSpaces',
    );
    const json = (await res.json()) as {
      results?: Array<{ id: string; key: string; name: string }>;
    };
    const spaces = (json.results ?? []).map((s) => ({
      id: String(s.id),
      key: s.key,
      name: s.name,
    }));
    for (const s of spaces) {
      this.spaceCache.set(s.id, s);
      this.spaceCache.set(s.key, s);
    }
    return spaces;
  }

  public async getSpaceByKey(
    spaceKey: string,
  ): Promise<{ id: string; key: string; name: string } | undefined> {
    const cached = this.spaceCache.get(spaceKey);
    if (cached) return cached;
    const res = await callWithRateLimitRetry(
      () => api.asUser().requestConfluence(route`/wiki/api/v2/spaces?keys=${spaceKey}&limit=5`),
      `Confluence getSpace ${spaceKey}`,
    );
    const json = (await res.json()) as {
      results?: Array<{ id: string; key: string; name: string }>;
    };
    const found = json.results?.[0];
    if (!found) return undefined;
    const entry = { id: String(found.id), key: found.key, name: found.name };
    this.spaceCache.set(entry.id, entry);
    this.spaceCache.set(entry.key, entry);
    return entry;
  }

  public async createSpace(input: {
    key: string;
    name: string;
    description?: string;
  }): Promise<{ id: string; key: string; name: string; url: string }> {
    const existing = await this.getSpaceByKey(input.key);
    if (existing) {
      return { ...existing, url: `/wiki/spaces/${existing.key}` };
    }
    const res = await callWithRateLimitRetry(
      () =>
        api.asUser().requestConfluence(route`/wiki/api/v2/spaces`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            key: input.key,
            name: input.name,
            description: {
              plain: {
                value: input.description ?? '[Understudy Demo] Change rehearsal knowledge space',
                representation: 'plain',
              },
            },
          }),
        }),
      `Confluence createSpace ${input.key}`,
    );
    const created = (await res.json()) as {
      id: string;
      key: string;
      name: string;
      _links?: { base?: string; webui?: string };
    };
    const entry = { id: String(created.id), key: created.key, name: created.name };
    this.spaceCache.set(entry.id, entry);
    this.spaceCache.set(entry.key, entry);
    return {
      ...entry,
      url: `${created._links?.base ?? ''}${created._links?.webui ?? `/wiki/spaces/${created.key}`}`,
    };
  }

  private async resolveSpaceKey(spaceId: string): Promise<string> {
    const cached = this.spaceCache.get(spaceId);
    if (cached) return cached.key;
    try {
      const res = await callWithRateLimitRetry(
        () => api.asUser().requestConfluence(route`/wiki/api/v2/spaces/${spaceId}`),
        `Confluence getSpaceById ${spaceId}`,
      );
      const s = (await res.json()) as { id: string; key: string; name: string };
      const entry = { id: String(s.id), key: s.key, name: s.name };
      this.spaceCache.set(entry.id, entry);
      this.spaceCache.set(entry.key, entry);
      return s.key;
    } catch {
      return spaceId;
    }
  }

  private async mapPage(raw: RawConfluencePageV2): Promise<ConfluencePageRecord> {
    const storageBody = raw.body?.storage?.value ?? '';
    const spaceKey = await this.resolveSpaceKey(String(raw.spaceId));
    const contributors = new Set<string>();
    if (raw.authorId) contributors.add(raw.authorId);
    if (raw.version?.authorId) contributors.add(raw.version.authorId);
    return {
      id: String(raw.id),
      title: raw.title,
      spaceId: String(raw.spaceId),
      spaceKey,
      versionNumber: raw.version?.number ?? 1,
      updatedAt: raw.version?.createdAt ?? raw.createdAt ?? new Date().toISOString(),
      authorAccountId: raw.authorId,
      contributorAccountIds: Array.from(contributors),
      storageBody,
      plainText: storageHtmlToPlainText(storageBody),
      url: `${raw._links?.base ?? ''}${raw._links?.webui ?? `/wiki/spaces/${spaceKey}/pages/${raw.id}`}`,
    };
  }

  public async getPage(pageId: string): Promise<ConfluencePageRecord> {
    const res = await callWithRateLimitRetry(
      () => api.asUser().requestConfluence(route`/wiki/api/v2/pages/${pageId}?body-format=storage`),
      `Confluence getPage ${pageId}`,
    );
    return this.mapPage((await res.json()) as RawConfluencePageV2);
  }

  public async searchCql(cql: string, limit = 15): Promise<ConfluencePageRecord[]> {
    const res = await callWithRateLimitRetry(
      () =>
        api
          .asUser()
          .requestConfluence(route`/wiki/rest/api/content/search?cql=${cql}&limit=${limit}`),
      'Confluence search CQL',
    );
    const json = (await res.json()) as {
      results?: Array<{ id?: string; content?: { id?: string } }>;
    };
    const ids = (json.results ?? [])
      .map((r) => r.content?.id ?? r.id)
      .filter((id): id is string => Boolean(id));
    const pages: ConfluencePageRecord[] = [];
    for (const id of ids.slice(0, limit)) {
      try {
        pages.push(await this.getPage(id));
      } catch {
        // Skip pages unreadable by user.
      }
    }
    return pages;
  }

  public async createPage(input: {
    spaceId: string;
    title: string;
    storageBody: string;
    parentId?: string;
  }): Promise<ConfluencePageRecord> {
    let res: Awaited<ReturnType<ReturnType<typeof api.asUser>['requestConfluence']>>;
    try {
      res = await callWithRateLimitRetry(
        () =>
          api.asUser().requestConfluence(route`/wiki/api/v2/pages`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({
              spaceId: input.spaceId,
              status: 'current',
              title: input.title,
              body: { representation: 'storage', value: input.storageBody },
            }),
          }),
        `Confluence createPage ${input.title}`,
      );
    } catch (err) {
      const errText =
        err instanceof Error
          ? `${err.message} ${(err as { detail?: string }).detail ?? ''}`
          : String(err);
      if (errText.toLowerCase().includes('already exists')) {
        const cleanTitle = input.title.replace(/"/g, '');
        const hits = await this.searchCql(`title ~ "${cleanTitle}"`, 10).catch(() => []);
        const exact = hits.find((h) => h.title === input.title) ?? hits[0];
        if (exact) {
          return this.getPage(exact.id);
        }
        const suffix = Date.now().toString(36).slice(-4);
        const retryRes = await callWithRateLimitRetry(
          () =>
            api.asUser().requestConfluence(route`/wiki/api/v2/pages`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
              body: JSON.stringify({
                spaceId: input.spaceId,
                status: 'current',
                title: `${input.title} (${suffix})`,
                body: { representation: 'storage', value: input.storageBody },
              }),
            }),
          `Confluence createPage retry ${input.title}`,
        );
        const retryJson = (await retryRes.json()) as { id: string };
        return this.getPage(retryJson.id);
      }
      throw err;
    }
    const created = (await res.json()) as RawConfluencePageV2;
    return this.getPage(String(created.id));
  }

  public async updatePage(input: {
    pageId: string;
    title: string;
    storageBody: string;
    nextVersionNumber: number;
    versionMessage?: string;
  }): Promise<ConfluencePageRecord> {
    await callWithRateLimitRetry(
      () =>
        api.asUser().requestConfluence(route`/wiki/api/v2/pages/${input.pageId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            id: input.pageId,
            status: 'current',
            title: input.title,
            body: { representation: 'storage', value: input.storageBody },
            version: {
              number: input.nextVersionNumber,
              message: input.versionMessage ?? 'Updated via Understudy',
            },
          }),
        }),
      `Confluence updatePage ${input.pageId}`,
    );
    return this.getPage(input.pageId);
  }

  public async deletePage(pageId: string): Promise<void> {
    try {
      await callWithRateLimitRetry(
        () =>
          api.asUser().requestConfluence(route`/wiki/api/v2/pages/${pageId}`, { method: 'DELETE' }),
        `Confluence deletePage ${pageId}`,
      );
    } catch (err) {
      if (err instanceof UnderstudyError && err.code === 'NOT_FOUND') return;
      throw err;
    }
  }
}
