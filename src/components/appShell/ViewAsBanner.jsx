import React, { useState } from "react";

import { Button } from "@/components/ui/button";
import { toast } from "@/shared/toast";
import { adminApi } from "../admin/adminApi.js";
import { SHELL_STATES as copy, fillCopy } from "../admin/adminCopy.js";
import { loadSession } from "@/auth/localAuth.js";

// admin-area-upgrade D4 (design 4.6, 10.9): banner xem thu — hien phia tren khung trang khi
// phien dang la xem-thu. Nut Thoat goi POST view-as/stop roi tai lai phien (cookie xem-thu
// da bi xoa phia may chu, phien moi la tai khoan that cua quan tri vien).

export default function ViewAsBanner({ viewAs, onExited }) {
  const [busy, setBusy] = useState(false);
  if (!viewAs) return null;

  const exit = () => {
    if (busy) return;
    setBusy(true);
    adminApi
      .stopViewAs()
      .then(() => loadSession())
      .then(() => {
        toast.success(copy.viewAsExitToast, { prefix: false });
        onExited?.();
      })
      .catch(() => {
        setBusy(false);
        toast.error(copy.viewAsExitError, { prefix: false });
      });
  };

  return (
    <div
      role="status"
      data-testid="view-as-banner"
      className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-ds-warning-text/40 bg-ds-warning-soft px-4 py-2 text-sm text-ds-warning-text"
    >
      <span>{fillCopy(copy.viewAsBanner, { "họ tên": viewAs.name || viewAs.username })}</span>
      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={exit}>
        {copy.viewAsExit}
      </Button>
    </div>
  );
}
