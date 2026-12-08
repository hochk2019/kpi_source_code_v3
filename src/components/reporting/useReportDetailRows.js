import { useCallback, useMemo, useRef, useState } from "react";

import { fetchReportingDetailRows } from "../../../packages/api-client/src/reportingClient.js";

// Hook tải lười dòng tờ khai chi tiết của một nhân viên / tổ (spec report-page-upgrade
// design mục 13). Khi item.rowsLoaded đã true thì trả item.rows ngay; khi chưa thì bắt đầu
// fetchReportingDetailRows và báo "loading" tới khi xong. Cache trong bộ nhớ theo khóa
// from|to|ruleId|scope|key, xóa khi version đổi. Lỗi thì báo "error" và retry(scope, key) tải lại.
// Tới trước task E1 view model luôn có rows nên hook không bao giờ fetch thật.
export function useReportDetailRows({ from, to, ruleId, version } = {}) {
  // entries: Map cacheKey -> { status: "loading" | "ready" | "error", rows? }
  const [entries, setEntries] = useState(() => new Map());
  const versionRef = useRef(version);
  const pendingRef = useRef(new Set());
  const argsRef = useRef({ from, to, ruleId });
  argsRef.current = { from, to, ruleId };

  if (versionRef.current !== version) {
    versionRef.current = version;
    pendingRef.current = new Set();
    setEntries(new Map());
  }

  const startFetch = useCallback((cacheKey, scope, key) => {
    pendingRef.current.add(cacheKey);
    const { from: f, to: t, ruleId: r } = argsRef.current;
    fetchReportingDetailRows({ from: f, to: t, ruleId: r, scope, key })
      .then((rows) => {
        pendingRef.current.delete(cacheKey);
        setEntries((prev) => {
          const next = new Map(prev);
          next.set(cacheKey, { status: "ready", rows });
          return next;
        });
      })
      .catch(() => {
        pendingRef.current.delete(cacheKey);
        setEntries((prev) => {
          const next = new Map(prev);
          next.set(cacheKey, { status: "error" });
          return next;
        });
      });
  }, []);

  const getRows = useCallback(
    (scope, item) => {
      if (!item || typeof item !== "object") return { status: "ready", rows: [] };
      if (item.rowsLoaded) {
        return { status: "ready", rows: Array.isArray(item.rows) ? item.rows : [] };
      }
      const key = item.key || item.name || "";
      const cacheKey = [from, to, ruleId, scope, key].join("|");
      const hit = entries.get(cacheKey);
      if (hit) return hit;
      if (!pendingRef.current.has(cacheKey)) {
        // startFetch chỉ khởi động promise và ghi ref; set state xảy ra trong .then
        // nên gọi trực tiếp không vi phạm luật render của React.
        startFetch(cacheKey, scope, key);
      }
      return { status: "loading" };
    },
    [entries, from, to, ruleId, startFetch],
  );

  const retry = useCallback(
    (scope, key) => {
      const cacheKey = [from, to, ruleId, scope, key].join("|");
      setEntries((prev) => {
        const next = new Map(prev);
        next.delete(cacheKey);
        return next;
      });
      startFetch(cacheKey, scope, key);
    },
    [from, to, ruleId, startFetch],
  );

  return useMemo(() => ({ getRows, retry }), [getRows, retry]);
}

export default useReportDetailRows;
