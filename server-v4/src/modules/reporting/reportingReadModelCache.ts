/**
 * Cache read-model báo cáo trong tiến trình (perf-read-speedup design 5.2): LRU theo khoá, mỗi entry
 * gắn phiên bản dữ liệu lúc BẮT ĐẦU đọc; chỉ trúng khi phiên bản hiện tại đúng bằng phiên bản đó.
 * Không TTL — phiên bản là điều kiện duy nhất.
 */
export const REPORTING_READ_MODEL_CACHE_LIMIT = 12;

type CacheEntry<T> = {
  version: number;
  payload: T;
  createdAt: number;
};

export class ReportingReadModelCache<T> {
  private readonly entries = new Map<string, CacheEntry<T>>();

  /** Bộ đếm nội bộ cho test; không log để tránh spam. */
  readonly counters = { hits: 0, misses: 0 };

  constructor(private readonly maxEntries: number = REPORTING_READ_MODEL_CACHE_LIMIT) {}

  get(key: string, version: number): T | undefined {
    const entry = this.entries.get(key);
    if (!entry || entry.version !== version) {
      if (entry) {
        this.entries.delete(key);
      }
      this.counters.misses += 1;
      return undefined;
    }
    this.entries.delete(key);
    this.entries.set(key, entry);
    this.counters.hits += 1;
    return entry.payload;
  }

  set(key: string, version: number, payload: T): void {
    this.entries.delete(key);
    this.entries.set(key, { version, payload, createdAt: Date.now() });
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) {
        break;
      }
      this.entries.delete(oldest);
    }
  }

  get size(): number {
    return this.entries.size;
  }
}
