import { UnderstudyError } from '../domain/errors';
import type { StoragePort, StoredEntry } from './storagePort';

/**
 * In-memory StoragePort strictly for automated tests and offline benchmarks.
 */
export class MemoryStorageAdapter implements StoragePort {
  private readonly store = new Map<string, string>();
  private readonly secrets = new Map<string, string>();
  public failAllReads = false;

  public async get<T>(key: string): Promise<T | undefined> {
    if (this.failAllReads) {
      throw new UnderstudyError('STORAGE_ERROR', 'Simulated storage outage', { retryable: true });
    }
    const raw = this.store.get(key);
    return raw === undefined ? undefined : (JSON.parse(raw) as T);
  }

  public async set<T>(key: string, value: T): Promise<void> {
    if (this.failAllReads) {
      throw new UnderstudyError('STORAGE_ERROR', 'Simulated storage outage', { retryable: true });
    }
    this.store.set(key, JSON.stringify(value));
  }

  public async delete(key: string): Promise<void> {
    this.store.delete(key);
  }

  public async listByPrefix<T>(prefix: string): Promise<Array<StoredEntry<T>>> {
    if (this.failAllReads) {
      throw new UnderstudyError('STORAGE_ERROR', 'Simulated storage outage', { retryable: true });
    }
    const results: Array<StoredEntry<T>> = [];
    for (const [key, raw] of this.store.entries()) {
      if (key.startsWith(prefix)) {
        results.push({ key, value: JSON.parse(raw) as T });
      }
    }
    return results.sort((a, b) => a.key.localeCompare(b.key));
  }

  public async getSecret<T>(key: string): Promise<T | undefined> {
    const raw = this.secrets.get(key);
    return raw === undefined ? undefined : (JSON.parse(raw) as T);
  }

  public async setSecret<T>(key: string, value: T): Promise<void> {
    this.secrets.set(key, JSON.stringify(value));
  }

  public async deleteSecret(key: string): Promise<void> {
    this.secrets.delete(key);
  }

  public async probeHealth(): Promise<{ ok: boolean; detail: string }> {
    return this.failAllReads
      ? { ok: false, detail: 'Simulated storage failure' }
      : { ok: true, detail: 'In-memory test storage healthy' };
  }

  public clear(): void {
    this.store.clear();
    this.secrets.clear();
  }
}
