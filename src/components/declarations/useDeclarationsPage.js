import { useCallback, useEffect, useRef, useState } from "react";

import { createDeclarationsApi } from "./declarationsApi.js";
import { readDeclarationsUrlState, writeDeclarationsUrlState } from "./model/urlState.js";

// Tải dữ liệu trang Tờ khai (design 7.2). Một request cho mỗi thay đổi trạng thái;
// debounce 300ms CHỈ khi riêng q thay đổi; request bị thay thế bị abort (signal) và kết quả
// về trễ bị bỏ qua (seq guard); giữ data cũ trong khi tải để UI hiện dimmed.
// reload() cho nút tải lại và sau mỗi write của panel/bulk bar; refreshToken đổi cũng tải lại.
// Double-effect của StrictMode tự vô hại: cleanup clear timer và abort trước khi lần chạy
// thứ hai lên lịch, nên mạng chỉ thấy một request.

const LEGACY_PATTERN = /[?&](noStaff|noTeam|needsReconcile)=/;
const DEBOUNCE_MS = 300;

const withoutQ = (state) => {
  const copy = { ...state, q: "" };
  return JSON.stringify(copy);
};

export function useDeclarationsPage({ refreshToken = 0 } = {}) {
  const apiRef = useRef(null);
  if (!apiRef.current) apiRef.current = createDeclarationsApi();
  const requestSeq = useRef(0);
  const prevKeyRef = useRef(null);
  const prevRefreshRef = useRef(refreshToken);

  const [url, setUrl] = useState(() => readDeclarationsUrlState(window.location.search));
  const [state, setState] = useState({ data: null, loading: true, error: null });

  const patchUrl = useCallback((patch) => setUrl(writeDeclarationsUrlState(patch)), []);

  // Legacy một lần lúc mount: cờ cũ đã gộp vào flags khi đọc — ghi lại URL sạch (design 7.2).
  useEffect(() => {
    if (LEGACY_PATTERN.test(window.location.search)) {
      setUrl(writeDeclarationsUrlState({}));
    }
  }, []);

  // popstate nghĩa là URL đổi ngoài tầm kiểm soát của trang — đọc lại từ đầu (mẫu point-slips).
  useEffect(() => {
    const onPopState = () => setUrl(readDeclarationsUrlState(window.location.search));
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    const seq = ++requestSeq.current;
    let cancelled = false;
    const controller = new AbortController();

    // Debounce chỉ khi riêng q thay đổi so với lần nạp trước (và không phải do refreshToken).
    const key = withoutQ(url);
    const refreshSame = prevRefreshRef.current === refreshToken;
    const onlyQChanged = refreshSame && prevKeyRef.current !== null && prevKeyRef.current === key;
    prevKeyRef.current = key;
    prevRefreshRef.current = refreshToken;

    setState((current) => ({ ...current, loading: true, error: null }));

    const timer = setTimeout(() => {
      apiRef.current
        .getPage(url, { signal: controller.signal })
        .then((data) => {
          if (!cancelled && seq === requestSeq.current) {
            setState({ data, loading: false, error: null });
          }
        })
        .catch((error) => {
          if (cancelled || seq !== requestSeq.current) return;
          if (error?.name === "AbortError") return;
          setState((current) => ({ ...current, loading: false, error }));
        });
    }, onlyQChanged ? DEBOUNCE_MS : 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [url, refreshToken]);

  const reload = useCallback(() => {
    const seq = ++requestSeq.current;
    setState((current) => ({ ...current, loading: true, error: null }));
    apiRef.current
      .getPage(url)
      .then((data) => {
        if (seq === requestSeq.current) setState({ data, loading: false, error: null });
      })
      .catch((error) => {
        if (seq === requestSeq.current) {
          setState((current) => ({ ...current, loading: false, error }));
        }
      });
  }, [url]);

  return { url, patchUrl, ...state, reload, api: apiRef.current };
}
