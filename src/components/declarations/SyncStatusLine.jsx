import React from "react";

import { createDeclarationsApi } from "./declarationsApi.js";
import { fillCopy, SYNC } from "./declarationsCopy.js";
import { useSyncStatus } from "./useSyncStatus.js";

function pad2(value) {
  return String(value).padStart(2, "0");
}

/** ISO → "hh:mm" theo giờ địa phương; rỗng/không hợp lệ → "—". */
function formatHm(iso) {
  if (!iso) {
    return "—";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/** ISO → "hh:mm dd/mm" theo giờ địa phương; rỗng/không hợp lệ → "—". */
function formatHmDm(iso) {
  if (!iso) {
    return "—";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())} ${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}`;
}

const DOT_COLOR = {
  ok: "var(--ds-success, #15803d)",
  running: "var(--ds-accent, #1d4ed8)",
  failing: "var(--ds-danger, #b91c1c)",
  off: "var(--ds-text-subtle, #6b7280)",
  never: "var(--ds-warning, #b45309)",
  unsupported: "var(--ds-text-subtle, #6b7280)",
};

/** Câu trạng thái theo health (copy 7.8); running thắng mọi health. */
function sentenceFor(status, canSync) {
  if (!status) {
    return "";
  }
  if (status.running === true) {
    return SYNC.running;
  }
  switch (status.health) {
    case "ok":
      return fillCopy(SYNC.ok, {
        last: formatHmDm(status.lastSuccessAt),
        next: formatHm(status.nextRunAt),
      });
    case "failing": {
      const base = fillCopy(SYNC.failing, {
        n: status.consecutiveFailures ?? 0,
        last: formatHmDm(status.lastSuccessAt),
      });
      if (canSync && status.lastError) {
        return `${base} ${status.lastError}`;
      }
      return base;
    }
    case "off":
      return SYNC.off;
    case "never":
      return SYNC.never;
    case "unsupported":
      return SYNC.unsupported;
    default:
      return "";
  }
}

/**
 * Dải trạng thái đồng bộ ECUS — một câu + nút "Đồng bộ ngay" (design 7.7).
 * R5.3: nằm trên hàng tab chung của workspace Tờ khai (trước nằm giữa strip và toolbar).
 */
export default function SyncStatusLine({ api = null, canSync = false, onFinished }) {
  const apiRef = React.useMemo(() => api ?? createDeclarationsApi(), [api]);
  const { status, runNow } = useSyncStatus({ api: apiRef, onFinished });

  if (!status) {
    return null;
  }

  const health = status.running === true ? "running" : status.health;
  const sentence = sentenceFor(status, canSync);
  const showEnableLink = canSync === true && health === "off" && status.running !== true;
  const showRunButton = canSync === true && status.supported === true;

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ds-text-muted">
      <span
        aria-hidden="true"
        className="inline-block h-2 w-2 shrink-0 rounded-full"
        style={{ backgroundColor: DOT_COLOR[health] ?? DOT_COLOR.off }}
      />
      {/* R5.3: câu nằm trên hàng tab chung của workspace — lỗi máy chủ dài thì cắt ellipsis, title giữ nguyên văn. */}
      <span className="max-w-[30rem] truncate" title={sentence}>{sentence}</span>
      {showEnableLink ? (
        <a className="text-ds-accent underline" href="?tab=import&importTab=settings">
          {SYNC.offLink}
        </a>
      ) : null}
      {showRunButton ? (
        <button
          type="button"
          className="rounded-md border border-ds-border-subtle bg-ds-surface-card px-2.5 py-1 text-[13px] font-medium text-ds-text-primary hover:bg-ds-surface-muted disabled:cursor-not-allowed disabled:opacity-50"
          disabled={status.running === true}
          onClick={() => {
            void runNow();
          }}
        >
          {SYNC.run}
        </button>
      ) : null}
    </div>
  );
}
