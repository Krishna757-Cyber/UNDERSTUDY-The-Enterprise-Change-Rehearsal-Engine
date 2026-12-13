import { kvs, WhereConditions } from '@forge/kvs';
import { UnderstudyError } from '../domain/errors';
import type { StoragePort, StoredEntry } from './storagePort';

const MAX_KVS_PAGE = 20;

export class KvsStorageAdapter implements StoragePort {
  public async get<T>(key: string): Promise<T | undefined> {
    try {
      return await kvs.get<T>(key);
    } catch (err) {
      throw new UnderstudyError('STORAGE_ERROR', `Failed to read key "${key}" from Forge KVS`, {
        detail: err instanceof Error ? err.message : String(err),
        retryable: true,
        cause: err,
      });
    }
  }

  public async set<T>(key: string, value: T): Promise<void> {
    try {
      await kvs.set(key, value);
    } catch (err) {
      throw new UnderstudyError('STORAGE_ERROR', `Failed to write key "${key}" to Forge KVS`, {
        detail: err instanceof Error ? err.message : String(err),
        retryable: true,
        cause: err,
      });
    }
  }

  public async delete(key: string): Promise<void> {
    try {
      await kvs.delete(key);
    } catch (err) {
      throw new UnderstudyError('STORAGE_ERROR', `Failed to delete key "${key}" from Forge KVS`, {
        detail: err instanceof Error ? err.message : String(err),
        retryable: true,
        cause: err,
      });
    }
  }

  public async listByPrefix<T>(prefix: string): Promise<Array<StoredEntry<T>>> {
    try {
      const items: Array<StoredEntry<T>> = [];
      let cursor: string | undefined;
      do {
        const builder = kvs
          .query()
          .where('key', WhereConditions.beginsWith(prefix))
          .limit(MAX_KVS_PAGE);
        const page = await (cursor ? builder.cursor(cursor) : builder).getMany<T>();
        for (const row of page.results) {
          items.push({ key: row.key, value: row.value });
        }
        cursor = page.nextCursor;
      } while (cursor);
      return items;
    } catch (err) {
      throw new UnderstudyError(
        'STORAGE_ERROR',
        `Failed to query prefix "${prefix}" in Forge KVS`,
        {
          detail: err instanceof Error ? err.message : String(err),
          retryable: true,
          cause: err,
        },
      );
    }
  }

  public async getSecret<T>(key: string): Promise<T | undefined> {
    return kvs.getSecret<T>(key);
  }

  public async setSecret<T>(key: string, value: T): Promise<void> {
    await kvs.setSecret(key, value);
  }

  public async deleteSecret(key: string): Promise<void> {
    await kvs.deleteSecret(key);
  }

  public async probeHealth(): Promise<{ ok: boolean; detail: string }> {
    try {
      const probeKey = 'understudy:probe:kvs';
      const now = new Date().toISOString();
      await kvs.set(probeKey, { probedAt: now });
      const readBack = await kvs.get<{ probedAt: string }>(probeKey);
      if (readBack?.probedAt === now) {
        return { ok: true, detail: 'Forge KVS read/write verified' };
      }
      return { ok: false, detail: 'Forge KVS read-back mismatch' };
    } catch (err) {
      return {
        ok: false,
        detail: err instanceof Error ? err.message : String(err),
      };
    }
  }
}
