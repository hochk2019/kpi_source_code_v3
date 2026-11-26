import { useCallback, useEffect, useMemo, useState } from "react";
import { isPageUnloading } from "@/lib/pageUnload.js";

const CO_DISCREPANCY_ROUTE = "/api/v4/declarations/imports/co-discrepancy";

/**
 * Tập khóa tờ khai lệch C/O (kết quả đối soát gần nhất) dùng để chọn/đánh dấu trong danh sách.
 * Cấu hình và chạy đối soát nằm ở tab Cấu hình nguồn (CoDiscrepancyMonitorForm).
 */
export default function useDataImporterCoMismatches({ fetchWithAuth, enabled = true }) {
  const [mismatches, setMismatches] = useState([]);

  const handleRefreshCoDiscrepancy = useCallback(async () => {
    if (!enabled) return;
    try {
      const response = await fetchWithAuth(CO_DISCREPANCY_ROUTE, {
        cache: "no-store",
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const payload = await response.json();
      setMismatches(Array.isArray(payload?.state?.mismatches) ? payload.state.mismatches : []);
    } catch (err) {
      if (isPageUnloading()) return;
      console.error("Không thể tải trạng thái đối soát C/O", err);
    }
  }, [fetchWithAuth, enabled]);

  useEffect(() => {
    handleRefreshCoDiscrepancy();
  }, [handleRefreshCoDiscrepancy]);

  const coMismatchKeySet = useMemo(
    () => new Set(mismatches.map((item) => item?.key).filter(Boolean)),
    [mismatches],
  );

  return { coMismatchKeySet, handleRefreshCoDiscrepancy };
}
