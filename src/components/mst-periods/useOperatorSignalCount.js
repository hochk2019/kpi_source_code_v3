import { useEffect, useState } from "react";
import { readOperatorSignals, SIGNALS_EVENT } from "./operatorSignalsApi.js";
import { SYNC_CHANGED_EVENT } from "@/components/declarations/useSyncInbox.js";

export function useOperatorSignalCount(username) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!username) return undefined;
    let active = true;
    let latest = 0;
    let pending = false;
    const load = () => {
      if (pending) return;
      pending = true;
      const loadId = ++latest;
      void readOperatorSignals(90, true).then(({ count }) => {
        if (active && latest === loadId) setResult({ username, count: Number(count) || 0 });
      }).catch(() => {}).finally(() => { pending = false; });
    };
    const onUpdate = (event) => {
      if (Number.isFinite(event.detail?.count)) {
        latest += 1;
        setResult({ username, count: event.detail.count });
      } else load();
    };
    load();
    const interval = window.setInterval(() => { if (!document.hidden) load(); }, 5 * 60 * 1000);
    window.addEventListener(SIGNALS_EVENT, onUpdate);
    window.addEventListener(SYNC_CHANGED_EVENT, load);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener(SIGNALS_EVENT, onUpdate);
      window.removeEventListener(SYNC_CHANGED_EVENT, load);
    };
  }, [username]);

  return username && result?.username === username ? result.count : 0;
}
