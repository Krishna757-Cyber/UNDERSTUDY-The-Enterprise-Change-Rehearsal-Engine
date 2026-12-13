export interface StoredEntry<T> {
  key: string;
  value: T;
}

export interface StoragePort {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): Promise<void>;
  delete(key: string): Promise<void>;
  listByPrefix<T>(prefix: string): Promise<Array<StoredEntry<T>>>;
  getSecret<T>(key: string): Promise<T | undefined>;
  setSecret<T>(key: string, value: T): Promise<void>;
  deleteSecret(key: string): Promise<void>;
  probeHealth(): Promise<{ ok: boolean; detail: string }>;
}
