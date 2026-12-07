import React, { useEffect, useId, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ECUS_MACHINES_COPY, fillMachinesCopy } from "./ecusMachinesCopy.js";
import { refetchSteps } from "./model/machineModel.js";

const copy = ECUS_MACHINES_COPY.refetch;

/**
 * "Lấy lại thông tin máy" (design 6.4): trình duyệt gọi /refetch cho từng bước 7 ngày, hiện
 * "Đang lấy 3/9…", dừng ở lỗi đầu tiên với câu của máy chủ, tổng kết khi xong.
 */
export default function RefetchDialog({ open, api, onClose, onFinished }) {
  const fromId = useId();
  const toId = useId();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [status, setStatus] = useState("");
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (open) {
      setFrom("");
      setTo("");
      setStatus("");
      setRunning(false);
    }
  }, [open]);

  const start = async (event) => {
    event.preventDefault();
    const steps = refetchSteps(from, to);
    if (!steps.length) {
      setStatus(copy.invalidRange);
      return;
    }
    setRunning(true);
    const total = { fetched: 0, stored: 0, machines: 0 };
    for (let i = 0; i < steps.length; i += 1) {
      setStatus(fillMachinesCopy(copy.progress, { i: i + 1, n: steps.length }));
      try {
        const result = await api.refetch(steps[i]);
        total.fetched += Number(result?.fetched) || 0;
        total.stored += Number(result?.stored) || 0;
        total.machines += Number(result?.machinesAdded) || 0;
      } catch (error) {
        setStatus(fillMachinesCopy(copy.stopped, { i: i + 1, n: steps.length, reason: error?.message || String(error || "") }));
        setRunning(false);
        onFinished?.();
        return;
      }
    }
    setStatus(fillMachinesCopy(copy.done, total));
    setRunning(false);
    onFinished?.();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && !running) onClose?.(); }}>
      <DialogContent className="border-ds-border-subtle bg-ds-surface-overlay text-ds-text-primary shadow-[var(--ds-shadow-lg)] sm:max-w-md">
        <form onSubmit={(event) => void start(event)} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">{copy.title}</DialogTitle>
            <DialogDescription className="text-sm text-ds-text-secondary">{copy.hint}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={fromId} className="text-sm font-medium">{copy.from}</label>
              <Input id={fromId} type="date" name="refetchFrom" value={from} onChange={(e) => setFrom(e.target.value)} disabled={running} className="h-9 w-44" />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={toId} className="text-sm font-medium">{copy.to}</label>
              <Input id={toId} type="date" name="refetchTo" value={to} onChange={(e) => setTo(e.target.value)} disabled={running} className="h-9 w-44" />
            </div>
          </div>
          <p className="min-h-5 text-sm text-ds-text-secondary" aria-live="polite" data-testid="refetch-status">
            {status}
          </p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onClose?.()} disabled={running}>
              {copy.close}
            </Button>
            <Button type="submit" disabled={running}>
              {copy.start}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
