import { useEffect, useState } from "react";

import { createDeclarationsApi } from "@/components/declarations/declarationsApi.js";

const defaultApi = createDeclarationsApi();

/** Một lần đọc giờ lần đồng bộ ECUS thành công gần nhất (chỉ cho người đăng nhập, không poll). */
export function useEcusSyncedAt({ enabled = false, api = defaultApi } = {}) {
  const [syncedAt, setSyncedAt] = useState("");
  useEffect(() => {
    if (!enabled) {
      setSyncedAt("");
      return undefined;
    }
    let cancelled = false;
    api
      .getSyncStatus()
      .then((status) => {
        if (!cancelled) setSyncedAt(typeof status?.lastSuccessAt === "string" ? status.lastSuccessAt : "");
      })
      .catch(() => {
        if (!cancelled) setSyncedAt("");
      });
    return () => {
      cancelled = true;
    };
  }, [api, enabled]);
  return syncedAt;
}

export default useEcusSyncedAt;
