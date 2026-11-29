import { useCallback, useEffect, useRef, useState } from "react";

import { createMstPeriodsApi } from "./mstPeriodsApi.js";

// Tải GET /overview một lần cho toàn bộ tab (design 6.1): lọc và phân trang đều ở trình duyệt,
// không gọi lại máy chủ theo hàng. `reload` nạp lại sau khi ghi hoặc khi người dùng bấm Tải lại.
export default function useMstOverview() {
  const apiRef = useRef(null);
  if (apiRef.current === null) {
    apiRef.current = createMstPeriodsApi();
  }
  const [result, setResult] = useState({ status: "loading", data: null, error: null });

  const load = useCallback(async () => {
    setResult((previous) => ({ status: "loading", data: previous.data, error: null }));
    try {
      const data = await apiRef.current.getOverview();
      setResult({ status: "ready", data, error: null });
    } catch (error) {
      setResult((previous) => ({ status: "error", data: previous.data, error }));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { ...result, reload: load };
}
