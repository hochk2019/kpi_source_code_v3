import { useCallback, useEffect, useRef, useState } from "react";

import { toast } from "../../shared/toast.js";
import { SYNC } from "./declarationsCopy.js";

const BACKGROUND_INTERVAL_MS = 60000;
const FAST_INTERVAL_MS = 5000;

/**
 * Trạng thái đồng bộ ECUS tự động cho dải trạng thái (design 7.7 bullet 1):
 * tải lúc mount, poll 60s khi tài liệu hiện; sau khi bấm "Đồng bộ ngay" thành công
 * poll 5s một nhịp tới khi running=false thì thôi và báo onFinished một lần
 * (đồng thời bắn sự kiện kpi:declarations-sync-changed cho hộp thư — design 7.7 bullet 3).
 */
export function useSyncStatus({ api, onFinished } = {}) {
  const [status, setStatus] = useState(null);
  const [fastPolling, setFastPolling] = useState(false);
  const fastRef = useRef(false);
  const finishedRef = useRef(onFinished);
  finishedRef.current = onFinished;
  const apiRef = useRef(api);
  apiRef.current = api;

  const load = useCallback(async () => {
    try {
      const data = await apiRef.current.getSyncStatus();
      setStatus(data);
      if (fastRef.current && data?.running === false) {
        fastRef.current = false;
        setFastPolling(false);
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("kpi:declarations-sync-changed"));
        }
        if (typeof finishedRef.current === "function") {
          finishedRef.current();
        }
      }
    } catch {
      // Dải trạng thái là thông tin phụ: lỗi mạng không làm vỡ trang, nhịp sau tải lại.
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        void load();
      }
    }, BACKGROUND_INTERVAL_MS);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => {
    if (!fastPolling) {
      return undefined;
    }
    const id = setInterval(() => {
      void load();
    }, FAST_INTERVAL_MS);
    return () => clearInterval(id);
  }, [fastPolling, load]);

  const runNow = useCallback(async () => {
    try {
      await apiRef.current.runSync();
      toast.success(SYNC.runStarted, { prefix: false });
      fastRef.current = true;
      setFastPolling(true);
    } catch (error) {
      toast.error(error?.message || SYNC.runBusy, { prefix: false });
    }
  }, []);

  return { status, runNow, refresh: load };
}
