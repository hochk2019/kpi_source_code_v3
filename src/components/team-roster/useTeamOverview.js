import { useCallback, useEffect, useRef, useState } from "react";

import { createTeamRosterApi } from "./teamRosterApi.js";

// Tải tổng quan trang Tổ đội (design 6.9). API tạo một lần qua useRef; reload tải lại cho nút
// thử lại. Lỗi giữ nguyên object để trang hiện câu tiếng Việt của máy chủ.
export function useTeamOverview() {
  const apiRef = useRef(null);
  if (!apiRef.current) apiRef.current = createTeamRosterApi();
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState((current) => ({ ...current, loading: true, error: null }));
    apiRef.current
      .getOverview()
      .then((data) => {
        if (!cancelled) setState({ data, loading: false, error: null });
      })
      .catch((error) => {
        if (!cancelled) setState((current) => ({ ...current, loading: false, error }));
      });
    return () => {
      cancelled = true;
    };
  }, [nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { ...state, reload };
}
