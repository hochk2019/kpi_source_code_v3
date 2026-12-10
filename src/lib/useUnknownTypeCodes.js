import { useCallback, useEffect, useState } from "react";

import { fetchWithAuth } from "../auth/localAuth.js";
import { API_V4_ROUTES } from "./apiRoutes.js";

// useUnknownTypeCodes — danh sách mã loại hình chưa có trong quy tắc KPI (spec unknown-type-codes
// R2.1), cùng nhịp với useSyncInbox: tải lúc mount khi enabled, khi có window event
// "kpi:rules-saved" (sau khi quản trị viên lưu bộ quy tắc) và 60 s một nhịp khi tài liệu hiện.
// Lỗi bị nuốt: danh sách rỗng — khách và tài khoản không quyền bị 403 cũng rơi vào nhánh này.

export const RULES_SAVED_EVENT = "kpi:rules-saved";
const POLL_INTERVAL_MS = 60_000;
const EMPTY = [];

export function useUnknownTypeCodes({ enabled = false } = {}) {
  const [state, setState] = useState({ items: EMPTY, total: 0 });

  const reload = useCallback(() => {
    fetchWithAuth(API_V4_ROUTES.rules.unknownTypeCodes)
      .then((response) => (response && typeof response.json === "function" ? response.json() : response))
      .then((data) => {
        const items = Array.isArray(data?.items) ? data.items : EMPTY;
        const total = Number.isFinite(data?.total) ? data.total : items.reduce((sum, item) => sum + (Number(item?.count) || 0), 0);
        setState({ items, total });
      })
      .catch(() => setState({ items: EMPTY, total: 0 }));
  }, []);

  useEffect(() => {
    if (!enabled) {
      setState({ items: EMPTY, total: 0 });
      return undefined;
    }
    reload();
    const onSaved = () => reload();
    window.addEventListener(RULES_SAVED_EVENT, onSaved);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") reload();
    }, POLL_INTERVAL_MS);
    return () => {
      window.removeEventListener(RULES_SAVED_EVENT, onSaved);
      window.clearInterval(timer);
    };
  }, [enabled, reload]);

  return state;
}

export default useUnknownTypeCodes;
