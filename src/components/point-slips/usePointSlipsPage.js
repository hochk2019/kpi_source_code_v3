import { useCallback, useEffect, useRef, useState } from "react";

import { createPointSlipsApi } from "./pointSlipsApi.js";
import { readPointSlipsUrlState, writePointSlipsUrlState } from "./model/urlState.js";

// Tải dữ liệu trang Điểm cộng trừ (design 5). URL đọc lúc mount và đọc lại mỗi lần popstate
// (shell bắn popstate khi người dùng bấm lại mục điều hướng đang mở để reset trang, design 5.1);
// patchUrl ghi history.replaceState rồi trả trạng thái mới. Đổi tháng tải lại nhưng GIỮ data cũ
// cho tới khi dữ liệu mới về (design 5.4); firstLoad chỉ đúng khi chưa có data nào.
// Race: chỉ nhận kết quả của lần gọi mới nhất.
export function usePointSlipsPage(authKey = "") {
  const apiRef = useRef(null);
  if (!apiRef.current) apiRef.current = createPointSlipsApi();
  const requestSeq = useRef(0);

  const inflightRef = useRef(null);
  const [url, setUrl] = useState(() => readPointSlipsUrlState(window.location.search));
  const [state, setState] = useState({ data: null, loading: true, error: null });

  const patchUrl = useCallback((patch) => setUrl(writePointSlipsUrlState(patch)), []);

  // Mẫu MstPeriodsTab: popstate nghĩa là URL đổi ngoài tầm kiểm soát của trang — đọc lại từ đầu.
  useEffect(() => {
    const onPopState = () => setUrl(readPointSlipsUrlState(window.location.search));
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    const seq = ++requestSeq.current;
    let cancelled = false;
    setState((current) => ({ ...current, loading: true, error: null }));
    // StrictMode chạy effect hai lần trong cùng instance: dùng chung promise đang bay cho cùng
    // tháng để mạng chỉ thấy một request (ref sống xuyên qua lần chạy thứ hai).
    const fetchKey = url.month + "|" + authKey;
    if (!inflightRef.current || inflightRef.current.key !== fetchKey) {
      inflightRef.current = { key: fetchKey, promise: apiRef.current.getPage(url.month) };
    }
    inflightRef.current.promise
      .then((data) => {
        if (!cancelled && seq === requestSeq.current) setState({ data, loading: false, error: null });
      })
      .catch((error) => {
        if (!cancelled && seq === requestSeq.current) {
          setState((current) => ({ ...current, loading: false, error }));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [url.month, authKey]);

  const reload = useCallback(() => {
    // Tải lại cùng tháng: bump seq qua một state giả — đơn giản nhất là gọi lại trực tiếp.
    const seq = ++requestSeq.current;
    setState((current) => ({ ...current, loading: true, error: null }));
    apiRef.current
      .getPage(url.month)
      .then((data) => {
        if (seq === requestSeq.current) setState({ data, loading: false, error: null });
      })
      .catch((error) => {
        if (seq === requestSeq.current) setState((current) => ({ ...current, loading: false, error }));
      });
  }, [url.month]);

  return { url, patchUrl, ...state, reload, api: apiRef.current };
}
