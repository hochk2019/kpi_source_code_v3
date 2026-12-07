import { useCallback, useEffect, useRef, useState } from "react";

// Nạp danh sách máy một lần khi mở tab, tải lại theo yêu cầu; thay một máy sau khi lưu mà không tải lại cả bảng.
export default function useMachines(api) {
  const [machines, setMachines] = useState([]);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const alive = useRef(true);

  const reload = useCallback(async () => {
    setStatus((current) => (current === "ready" ? "refreshing" : "loading"));
    try {
      const list = await api.listMachines();
      if (!alive.current) return;
      setMachines(list);
      setError("");
      setStatus("ready");
    } catch (err) {
      if (!alive.current) return;
      setError(err?.message || String(err || ""));
      setStatus("error");
    }
  }, [api]);

  useEffect(() => {
    alive.current = true;
    void reload();
    return () => {
      alive.current = false;
    };
  }, [reload]);

  const replaceMachine = useCallback((machine) => {
    if (!machine?.pcName) return;
    setMachines((list) => {
      const index = list.findIndex((item) => item.pcName === machine.pcName);
      if (index < 0) return [...list, machine];
      const next = list.slice();
      next[index] = machine;
      return next;
    });
  }, []);

  return { machines, status, error, reload, replaceMachine };
}
