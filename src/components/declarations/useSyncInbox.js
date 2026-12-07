import { useCallback, useEffect, useRef, useState } from "react";

import { getAuth } from "@/auth/localAuth.js";
import { createDeclarationsApi } from "./declarationsApi.js";

// Hộp thư đồng bộ ECUS của chuông thông báo (design 7.7 bullet 3), cùng nhịp với
// usePointSlipInbox: chỉ gọi khi có người đăng nhập; tải lúc mount, khi có window event
// "kpi:declarations-sync-changed" (SyncStatusLine bắn sau khi một lượt chạy xong) và 60 s
// một nhịp khi tài liệu hiện. Lỗi bị nuốt: count về 0, chuông không hiện block.

export const SYNC_CHANGED_EVENT = "kpi:declarations-sync-changed";
const POLL_INTERVAL_MS = 60_000;
const EMPTY = [];

const toItems = (data) => (Array.isArray(data?.items) ? data.items : []);

export function useSyncInbox() {
  const apiRef = useRef(null);
  if (!apiRef.current) apiRef.current = createDeclarationsApi();
  const [items, setItems] = useState(EMPTY);

  const reload = useCallback(() => {
    if (!getAuth()?.username) {
      setItems(EMPTY);
      return;
    }
    apiRef.current
      .getSyncInbox()
      .then((data) => setItems(toItems(data)))
      .catch(() => setItems(EMPTY));
  }, []);

  useEffect(() => {
    reload();
    const onChanged = () => reload();
    window.addEventListener(SYNC_CHANGED_EVENT, onChanged);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") reload();
    }, POLL_INTERVAL_MS);
    return () => {
      window.removeEventListener(SYNC_CHANGED_EVENT, onChanged);
      window.clearInterval(timer);
    };
  }, [reload]);

  /** "Đã xem": POST ack rồi ẩn mọi item cùng kind khỏi hộp thư (server count = số items). */
  const ack = useCallback(async (kind) => {
    await apiRef.current.ackSyncInbox(kind);
    setItems((previous) => previous.filter((item) => item?.kind !== kind));
  }, []);

  return { items, count: items.length, ack };
}

export default useSyncInbox;
