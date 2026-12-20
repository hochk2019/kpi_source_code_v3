import { useEffect, useRef, useState } from "react";

import {
  createEmptyReportingSchedulesViewModel,
  fetchReportingSchedules,
  subscribeReportingSchedules,
} from "../../../packages/api-client/src/reportingClient.js";

const defaultDeps = {
  createEmptyReportingSchedulesViewModel,
  fetchReportingSchedules,
  subscribeReportingSchedules,
};

// Lịch gửi báo cáo: StrictMode mount hai lần chỉ đi một request (cng-79j9).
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

export default function useReportingSchedules({
  enabled = true,
  version = 0,
  reloadNonce = 0,
  deps = defaultDeps,
} = {}) {
  const resolvedDeps = { ...defaultDeps, ...deps };
  const [scheduleReadModel, setScheduleReadModel] = useState(() =>
    resolvedDeps.createEmptyReportingSchedulesViewModel(),
  );
  const depsRef = useRef(resolvedDeps);
  depsRef.current = resolvedDeps;
  const schedulesSettledAtRef = useRef(0);

  useEffect(() => {
    schedulesSettledAtRef.current = 0;
  }, [reloadNonce]);

  useEffect(() => {
    if (!enabled) {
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
  }, [enabled, version, reloadNonce]);

  return scheduleReadModel;
}
