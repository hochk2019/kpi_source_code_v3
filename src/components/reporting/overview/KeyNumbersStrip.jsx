import React, { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

const TONE_CLASS = {
  up: "text-[color:var(--ds-success-text)]",
  down: "text-[color:var(--ds-destructive)]",
};

function CellContent({ cell }) {
  return (
    <>
      <span className="block text-xs text-[color:var(--ds-text-muted)]">{cell.label}</span>
      <span className="block text-2xl font-semibold leading-[1.2] tabular-nums text-[color:var(--ds-text-primary)]">
        {cell.value}
        {cell.subtext ? (
          <small className={`ml-1.5 text-xs font-normal ${TONE_CLASS[cell.tone] || "text-[color:var(--ds-text-muted)]"}`}>
            {cell.subtext}
          </small>
        ) : null}
      </span>
    </>
  );
}

// Ô strip dạng button mở popover (spec ui-refresh-2026 task 2.5 — ô "Doanh nghiệp").
// Quản lý mở/đóng nội bộ: click toggle, Escape hoặc click ra ngoài thì đóng.
function InteractiveStripCell({ cell, index }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    const handlePointerDown = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className={`relative min-w-[150px] flex-1 ${index > 0 ? "border-l border-[color:var(--ds-border-subtle)]" : ""}`}
    >
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="block h-full w-full px-4 py-2.5 text-left transition-colors hover:bg-[color:var(--ds-surface-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[color:var(--ds-accent)]"
      >
        <CellContent cell={cell} />
        <ChevronDown
          aria-hidden="true"
          size={14}
          className={`absolute right-2.5 top-2.5 text-[color:var(--ds-text-muted)] transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label={`${cell.label} — chi tiết`}
          className="absolute left-0 top-full z-30 mt-1 rounded-[var(--ds-radius-lg,10px)] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] shadow-[var(--ds-shadow-lg)]"
        >
          {cell.popover}
        </div>
      ) : null}
    </div>
  );
}

// Strip 5 ô số liệu đầu trang Tổng quan (spec ui-refresh-2026 task 2.3, design 4.1):
// MỘT dải có viền với đường chia giữa các ô — không phải 5 card rời.
// cells: [{ key, label, value, subtext, tone: "up" | "down" | null, popover? }] — build bởi
// buildStripCells trong overviewMath.js; component này chỉ trình bày.
// cell.popover (task 2.5): khi có, ô render thành button mở popover với nội dung đó.
export function KeyNumbersStrip({ cells = [] }) {
  return (
    <div
      data-testid="key-numbers-strip"
      className="flex flex-wrap rounded-[var(--ds-radius-lg,10px)] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)]"
    >
      {cells.map((cell, index) => (
        cell.popover ? (
          <InteractiveStripCell key={cell.key} cell={cell} index={index} />
        ) : (
          <div
            key={cell.key}
            className={`min-w-[150px] flex-1 px-4 py-2.5 ${index > 0 ? "border-l border-[color:var(--ds-border-subtle)]" : ""}`}
          >
            <CellContent cell={cell} />
          </div>
        )
      ))}
    </div>
  );
}
