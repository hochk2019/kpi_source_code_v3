import { useCallback, useEffect, useRef, useState } from 'react';
import { assistantApi } from './assistantApi.js';

type Item = {
  id: string;
  level: 'ok' | 'info' | 'warning' | 'error' | 'unknown';
  title: string;
  detail: string;
  href: string;
  action: string;
};
type Snapshot = { key: string; items: Item[]; unavailable: boolean };
const interval = 5 * 60_000;
const empty: Item[] = [];

// Chỉ giữ kết quả lần đọc mới nhất. Không ghi thêm thông báo vào cơ sở dữ liệu.
export function useOperationsInbox(key: string) {
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const generation = useRef(0);
  const pending = useRef(false);
  const refetch = useCallback(async () => {
    if (!key || pending.current) return;
    const current = generation.current;
    pending.current = true;
    try {
      const response = await assistantApi.operations();
      if (current !== generation.current) return;
      const items: Item[] = response.items;
      setSnapshot({ key, items, unavailable: items.some((item) => item.level === 'unknown') });
    } catch {
      if (current === generation.current) setSnapshot({ key, items: empty, unavailable: true });
    } finally {
      if (current === generation.current) pending.current = false;
    }
  }, [key]);

  useEffect(() => {
    if (!key) {
      setSnapshot(undefined);
      return;
    }
    const refresh = () => {
      if (document.visibilityState === 'visible') void refetch();
    };
    const afterSync = () => {
      generation.current += 1;
      pending.current = false;
      refresh();
    };
    void refetch();
    const timer = window.setInterval(refresh, interval);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('kpi:declarations-sync-changed', afterSync);
    return () => {
      generation.current += 1;
      pending.current = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('kpi:declarations-sync-changed', afterSync);
    };
  }, [key, refetch]);
  const visible = key && snapshot?.key === key ? snapshot : undefined;
  return { items: visible?.items ?? empty, unavailable: visible?.unavailable, refetch };
}

export function operationsWarnings(items: Item[], existing: Set<string>) {
  return items.filter((item) => {
    // ECUS có ngưỡng cảnh báo và thao tác Đã xem riêng. Không phát lại bằng kênh thứ hai.
    if (item.id === 'sync' || item.id === 'sync-failing') return false;
    if (item.level !== 'warning' && item.level !== 'error') return false;
    if (existing.has(item.id)) return false;
    existing.add(item.id);
    return true;
  });
}
