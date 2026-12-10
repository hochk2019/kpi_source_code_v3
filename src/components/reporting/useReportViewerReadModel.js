import { useCallback, useEffect, useRef, useState } from "react";

import { refreshSharedKeys } from "@/lib/storageClient.js";
import { toast } from "@/shared/toast.js";

import {
  createEmptyReportingSchedulesViewModel,
  createEmptyReportingViewModel,
  fetchReportingSchedules,
  fetchReportingViewModel,
  subscribeReportingSchedules,
} from "../../../packages/api-client/src/reportingClient.js";

const defaultDeps = {
  createEmptyReportingSchedulesViewModel,
  createEmptyReportingViewModel,
  fetchReportingSchedules,
  fetchReportingViewModel,
  refreshSharedKeys,
  subscribeReportingSchedules,
  toast,
};

// Dedup request đang bay: cùng một (query) chỉ đi một request mạng, mọi caller nhận chung
// promise — StrictMode double-effect và effect chạy lại sát nhau không nhân đôi traffic.
const inflightViewModelRequests = new Map();

function fetchViewModelDeduped(deps, query, rules) {
  const key = JSON.stringify([query.from, query.to, query.ruleId, query.rows]);
  const inflight = inflightViewModelRequests.get(key);
  if (inflight) {
    return inflight;
  }
  const promise = Promise.resolve(deps.fetchReportingViewModel(query, rules)).finally(() => {
    inflightViewModelRequests.delete(key);
  });
  inflightViewModelRequests.set(key, promise);
  return promise;
}

// Lịch gửi báo cáo cùng cơ chế: StrictMode mount hai lần chỉ đi một request (cng-79j9).
// Khóa theo chính hàm fetch để deps giả trong test không dùng chung promise với nhau.
const inflightScheduleRequests = new Map();

function fetchSchedulesDeduped(deps) {
  const fetcher = deps.fetchReportingSchedules;
  const inflight = inflightScheduleRequests.get(fetcher);
  if (inflight) {
    return inflight;
  }
  const promise = Promise.resolve(fetcher()).finally(() => {
    inflightScheduleRequests.delete(fetcher);
  });
  inflightScheduleRequests.set(fetcher, promise);
  return promise;
}

// Một request /api/v4/reporting/view cho mỗi (from, to, ruleId, version) với rows:false
// (spec report-page-upgrade design mục 13): rows tờ khai chi tiết tải lười qua
// useReportDetailRows khi dialog cần. Không còn request kỳ trước riêng — số liệu
// "So với kỳ trước" đọc từ report.previous server trả sẵn trong read model chính.
// `rules` và `deps` đi qua ref để object identity đổi giữa các render không kéo
// effect fetch chạy lại: danh sách phụ thuộc chỉ gồm primitive + version.
export default function useReportViewerReadModel({
  from,
  to,
  selectedRuleId,
  selectedRuleKey,
  activeRuleId,
  rules,
  refreshKeys,
  schedulesEnabled = true,
  deps = defaultDeps,
}) {
  const [version, setVersion] = useState(0);
  const [reloading, setReloading] = useState(false);
  const [scheduleReadModel, setScheduleReadModel] = useState(() =>
    deps.createEmptyReportingSchedulesViewModel(),
  );
  const [report, setReport] = useState(() =>
    deps.createEmptyReportingViewModel({ from, to }, rules),
  );
  const [baselineSummary, setBaselineSummary] = useState(null);
  const [reportLoading, setReportLoading] = useState(true);
  const [reportError, setReportError] = useState("");

  const rulesRef = useRef(rules);
  rulesRef.current = rules;
  const depsRef = useRef(deps);
  depsRef.current = deps;
  // Cửa sổ tươi (staleness window, cùng mô hình React Query): dữ liệu của một query vừa
  // fetch xong được coi là tươi trong 1.5s — write hydration khi boot echo dữ liệu TỪ server
  // nên bump version trong pha boot không mang thông tin mới cho read model, bỏ qua refetch.
  // Nút "Tải lại" đặt forceNextFetchRef để luôn fetch thật.
  // cng-696w: cửa sổ chỉ áp cho lần tải THÀNH CÔNG ĐẦU TIÊN (pha boot); lần tải lỗi không được tính
  // là tươi — nếu không, thay đổi thật trong 1.5s sau đó bị nuốt và màn hình lỗi đứng yên.
  const lastSettledRef = useRef({ key: null, at: 0, version: -1, boot: false });
  const settledOnceRef = useRef(false);
  const schedulesSettledAtRef = useRef(0);
  const forceNextFetchRef = useRef(false);

  const bumpVersion = useCallback(() => {
    setVersion((value) => value + 1);
  }, []);

  const handleReloadData = useCallback(async () => {
    if (reloading) {
      return;
    }

    setReloading(true);

    try {
      await depsRef.current.refreshSharedKeys(refreshKeys);
      forceNextFetchRef.current = true;
      schedulesSettledAtRef.current = 0;
      bumpVersion();
      depsRef.current.toast.success?.("Đã tải lại dữ liệu báo cáo KPI mới nhất.");
    } catch (error) {
      console.error("Không thể tải lại dữ liệu báo cáo KPI", error);
      depsRef.current.toast.error?.(error?.message || "Không thể tải lại dữ liệu báo cáo. Vui lòng thử lại.");
    } finally {
      setReloading(false);
    }
  }, [bumpVersion, refreshKeys, reloading]);

  useEffect(() => {
    let cancelled = false;
    // Server hiểu ruleId rỗng là bộ đang áp dụng: chọn đúng bộ đó thì gửi rỗng, để lúc bộ quy tắc
    // tải xong sau (""→rule-v2) không sinh request /view thứ hai cùng dữ liệu (cng-vz4r).
    const effectiveRuleId = selectedRuleKey && selectedRuleKey !== activeRuleId ? selectedRuleId : "";
    // Chỉ so với bộ áp dụng khi đang xem một bộ khác hẳn; selectedRuleId còn rỗng (bộ quy tắc
    // chưa tải xong) nghĩa là đang xem bộ áp dụng — không bắn thêm request so sánh.
    const shouldLoadBaseline = Boolean(effectiveRuleId) && Boolean(activeRuleId);
    const queryKey = JSON.stringify([from, to, effectiveRuleId, shouldLoadBaseline ? activeRuleId : ""]);
    const forced = forceNextFetchRef.current;
    forceNextFetchRef.current = false;
    const settled = lastSettledRef.current;
    if (
      !forced
      && settled.key === queryKey
      && (settled.version === version || (settled.boot && Date.now() - settled.at < 1500))
    ) {
      // Cùng query với dữ liệu đang hiển thị: dep đổi mà query hiệu lực không đổi, hoặc bump
      // version pha boot (hydration echo từ server) — không có thông tin mới, giữ nguyên state.
      return undefined;
    }

    async function loadReportData() {
      const currentDeps = depsRef.current;
      const currentRules = rulesRef.current;
      setReportLoading(true);
      setReportError("");

      try {
        const query = {
          from,
          to,
          ruleId: effectiveRuleId,
          rows: false,
        };
        const [nextReport, nextBaseline] = await Promise.all([
          fetchViewModelDeduped(currentDeps, query, currentRules),
          shouldLoadBaseline
            ? fetchViewModelDeduped(
                currentDeps,
                {
                  from,
                  to,
                  ruleId: activeRuleId,
                  rows: false,
                },
                currentRules,
              )
            : Promise.resolve(null),
        ]);

        if (cancelled) {
          return;
        }

        setReport(nextReport);
        setBaselineSummary(nextBaseline);
        lastSettledRef.current = { key: queryKey, at: Date.now(), version, boot: !settledOnceRef.current };
        settledOnceRef.current = true;
      } catch (error) {
        if (cancelled) {
          return;
        }

        console.error("Không thể tải read-model báo cáo KPI", error);
        setReport(depsRef.current.createEmptyReportingViewModel({ from, to }, rulesRef.current));
        setBaselineSummary(null);
        setReportError(error?.message || "Không thể tải dữ liệu báo cáo KPI.");
        lastSettledRef.current = { key: null, at: 0, version: -1, boot: false };
      } finally {
        if (!cancelled) {
          setReportLoading(false);
        }
      }
    }

    loadReportData();

    return () => {
      cancelled = true;
    };
  }, [activeRuleId, from, selectedRuleId, selectedRuleKey, to, version]);

  useEffect(() => {
    if (!schedulesEnabled) {
      setScheduleReadModel(depsRef.current.createEmptyReportingSchedulesViewModel());
      return undefined;
    }
    let cancelled = false;
    const unsubscribe = depsRef.current.subscribeReportingSchedules((nextSchedules) => {
      if (!cancelled) {
        setScheduleReadModel(nextSchedules);
      }
    });

    async function loadScheduleReadModel() {
      // Bump version ngay sau khi vừa tải (hydration echo pha boot) không mang lịch mới;
      // thay đổi thật đến qua subscribeReportingSchedules ở trên (cng-79j9).
      if (Date.now() - schedulesSettledAtRef.current < 1500) {
        return;
      }
      try {
        const nextSchedules = await fetchSchedulesDeduped(depsRef.current);
        schedulesSettledAtRef.current = Date.now();

        if (cancelled) {
          return;
        }

        setScheduleReadModel(nextSchedules);
      } catch (error) {
        if (cancelled) {
          return;
        }

        console.error("Không thể tải read-model lịch báo cáo KPI", error);
        setScheduleReadModel(depsRef.current.createEmptyReportingSchedulesViewModel());
      }
    }

    loadScheduleReadModel();

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [schedulesEnabled, version]);

  return {
    baselineSummary,
    bumpVersion,
    handleReloadData,
    reloading,
    report,
    reportError,
    reportLoading,
    scheduleReadModel,
    version,
  };
}
