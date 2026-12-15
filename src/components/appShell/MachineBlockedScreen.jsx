import React from "react";

import { SHELL_STATES as copy } from "../admin/adminCopy.js";

// admin-area-upgrade D4 (design 7.6, 10.9): man hinh thay TOAN BO shell khi may chu tra 403
// machine_blocked — nguoi dung khong lam gi duoc nua tren may nay cho toi khi duoc bo chan.

export default function MachineBlockedScreen() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-ds-surface-base px-6 text-center">
      <h1 className="text-xl font-semibold text-ds-text-primary">{copy.blockedTitle}</h1>
      <p className="max-w-md text-sm text-ds-text-secondary">{copy.blockedBody}</p>
    </div>
  );
}
