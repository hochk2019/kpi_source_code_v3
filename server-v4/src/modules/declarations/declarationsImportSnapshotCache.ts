export type ImportSnapshot = {
  previewHash: string;
  rawRows: unknown[];
  fetched: number;
  range: { from: string; to: string };
  includeTaxCodes: string[];
  excludeTaxCodes: string[];
  createdAtMs: number;
};

export const IMPORT_SNAPSHOT_TTL_MS = 30 * 60 * 1000;
export const IMPORT_SNAPSHOT_MAX_ENTRIES = 5;

type SnapshotKey = {
  previewHash: string;
  range: { from: string; to: string };
  includeTaxCodes: string[];
  excludeTaxCodes: string[];
};

function taxCodesEqual(left: string[], right: string[]): boolean {
  if (left.length !== right.length) {
    return false;
  }
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) {
      return false;
    }
  }
  return true;
}

export class ImportSnapshotCache {
  private readonly now: () => number;
  private readonly ttlMs: number;
  private readonly maxEntries: number;
  private readonly entries = new Map<string, ImportSnapshot>();

  constructor(options?: { now?: () => number; ttlMs?: number; maxEntries?: number }) {
    this.now = options?.now ?? Date.now;
    this.ttlMs = options?.ttlMs ?? IMPORT_SNAPSHOT_TTL_MS;
    this.maxEntries = options?.maxEntries ?? IMPORT_SNAPSHOT_MAX_ENTRIES;
  }

  put(snapshot: Omit<ImportSnapshot, 'createdAtMs'>): void {
    this.evictExpired();
    const createdAtMs = this.now();
    this.entries.set(snapshot.previewHash, { ...snapshot, createdAtMs });
    while (this.entries.size > this.maxEntries) {
      let oldestHash: string | null = null;
      let oldestMs = Number.POSITIVE_INFINITY;
      for (const [hash, entry] of this.entries) {
        if (entry.createdAtMs < oldestMs) {
          oldestMs = entry.createdAtMs;
          oldestHash = hash;
        }
      }
      if (!oldestHash) {
        break;
      }
      this.entries.delete(oldestHash);
    }
  }

  take(key: SnapshotKey): ImportSnapshot | null {
    this.evictExpired();
    const entry = this.entries.get(key.previewHash);
    if (!entry) {
      return null;
    }
    if (entry.range.from !== key.range.from || entry.range.to !== key.range.to) {
      return null;
    }
    if (!taxCodesEqual(entry.includeTaxCodes, key.includeTaxCodes)) {
      return null;
    }
    if (!taxCodesEqual(entry.excludeTaxCodes, key.excludeTaxCodes)) {
      return null;
    }
    if (this.now() - entry.createdAtMs > this.ttlMs) {
      return null;
    }
    return entry;
  }

  delete(previewHash: string): void {
    this.entries.delete(previewHash);
  }

  clear(): void {
    this.entries.clear();
  }

  size(): number {
    this.evictExpired();
    return this.entries.size;
  }

  private evictExpired(): void {
    const current = this.now();
    for (const [hash, entry] of this.entries) {
      if (current - entry.createdAtMs > this.ttlMs) {
        this.entries.delete(hash);
      }
    }
  }
}