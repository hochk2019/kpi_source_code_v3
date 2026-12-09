import { useCallback, useEffect, useState } from "react";

import { normalizeName } from "@/lib/storeCoreHelpers.js";
import { fetchReportingViewModel } from "../../../packages/api-client/src/reportingClient.js";

import { monthRanges } from "./model/rosterView.js";

// Số liệu hai tháng cho bảng Tổ đội (design 6.9): hai truy vấn song song của cùng báo cáo mà
// trang Báo cáo đang đọc, không giá trị nào bằng tay. Một tháng lỗi chỉ làm null tháng đó;
// error=true khi có ít nhất một tháng lỗi (dòng nhỏ dưới toolbar hiện ra kèm nút Tải lại).

const toKeys = (viewModel) => {
  const byStaff = {};
  for (const item of viewModel?.staff?.list ?? []) {
    const key = normalizeName(item.name);
    if (key) byStaff[key] = item.stats ?? { decls: 0, kpi: 0 };
  }
  const byTeam = {};
  for (const item of viewModel?.teams?.list ?? []) {
    const key = normalizeName(item.name);
    if (key) byTeam[key] = item.stats ?? { decls: 0, kpi: 0 };
  }
  return { byTeam, byStaff };
};

export function useMonthStats(today) {
  const [state, setState] = useState({ current: null, previous: null, loading: true, error: false });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!today) return undefined;
    let cancelled = false;
    const ranges = monthRanges(today);
    setState((current) => ({ ...current, loading: true, error: false }));

    const load = (range) =>
      // rows:false (spec report-page-upgrade E1): chỉ cần số tổng hợp, không tải rows tờ khai.
      fetchReportingViewModel({ from: range.from, to: range.to, rows: false }, null).then(
        (viewModel) => ({ value: toKeys(viewModel) }),
        () => ({ value: null, failed: true }),
      );

    Promise.all([load(ranges.current), load(ranges.previous)]).then(([current, previous]) => {
      if (cancelled) return;
      setState({
        current: current.value,
        previous: previous.value,
        loading: false,
        error: Boolean(current.failed || previous.failed),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [today, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { ...state, reload };
}
