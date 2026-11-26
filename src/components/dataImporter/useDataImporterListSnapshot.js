import { useCallback, useEffect, useState } from "react";
import { isPageUnloading } from "@/lib/pageUnload.js";

const ECUS_CONFIG_ROUTE = "/api/v4/declarations/imports/ecus-config";
const ALERTS_ROUTE = "/api/v4/declarations/imports/alerts";

const DEFAULT_ALERT_SUMMARY = {
  outstanding: 0,
  totalTracked: 0,
  lastEvaluatedAt: null,
};

/**
 * Dữ liệu chỉ-đọc mà tab Danh sách còn cần sau khi gỡ panel cấu hình cũ:
 * - cảnh báo tờ khai (summary/entries) cho thẻ tổng quan và hành động rà soát;
 * - cấu hình đồng bộ ECUS (chỉ lastRun/lastSummary) cho banner "vừa cập nhật".
 */
export default function useDataImporterListSnapshot({ fetchWithAuth, syncConfigEnabled = true }) {
  const [syncConfig, setSyncConfig] = useState(null);
  const [alertSummary, setAlertSummary] = useState(DEFAULT_ALERT_SUMMARY);
  const [alertEntries, setAlertEntries] = useState([]);
  const [alertLoading, setAlertLoading] = useState(false);

  const fetchSyncConfig = useCallback(async () => {
    if (!syncConfigEnabled) return;
    try {
      const response = await fetchWithAuth(ECUS_CONFIG_ROUTE, {
        cache: "no-store",
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const payload = await response.json();
      setSyncConfig(payload?.config && typeof payload.config === "object" ? payload.config : null);
    } catch (err) {
      if (isPageUnloading()) return;
      console.error("Không thể tải cấu hình đồng bộ ECUS", err);
    }
  }, [fetchWithAuth, syncConfigEnabled]);

  const fetchAlerts = useCallback(async () => {
    setAlertLoading(true);

    try {
      const response = await fetchWithAuth(ALERTS_ROUTE, {
        cache: "no-store",
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const payload = await response.json();
      if (payload?.alerts) {
        setAlertEntries(Array.isArray(payload.alerts) ? payload.alerts : []);
      }
      if (payload?.summary) {
        setAlertSummary(payload.summary);
      }
    } catch (err) {
      if (isPageUnloading()) return;
      console.error("Không thể tải cảnh báo tờ khai", err);
    } finally {
      setAlertLoading(false);
    }
  }, [fetchWithAuth]);

  useEffect(() => {
    const tasks = [fetchAlerts()];
    if (syncConfigEnabled) {
      tasks.unshift(fetchSyncConfig());
    }
    Promise.allSettled(tasks);
  }, [fetchAlerts, fetchSyncConfig, syncConfigEnabled]);

  return {
    syncConfig,
    alertSummary,
    alertEntries,
    alertLoading,
    fetchSyncConfig,
    fetchAlerts,
  };
}
