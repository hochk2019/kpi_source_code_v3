import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

import { ReportTooltipBox } from "@/components/reporting/shared/ReportTooltip.jsx";
import { useCountUp } from "@/components/reporting/shared/motion.js";

const TONE_CLASS = {
  up: "text-[color:var(--ds-success-text)]",
  down: "text-[color:var(--ds-destructive)]",
};

const CELL_BASE = "relative min-w-[150px] flex-1";
const CELL_BUTTON =
  "block h-full w-full px-4 py-2.5 text-left transition-colors hover:bg-[color:var(--ds-surface-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[color:var(--ds-accent)]";

// Đọc ngược một số đã định dạng vi-VN ("1.234", "272,5", "+18,0", "−3,5") về số.
// Trả null khi chuỗi không phải một con số (ô không tham gia đếm động).
function parseViNumber(text) {
  if (typeof text !== "string" || text.trim() === "") return null;
  let sign = 1;
  let body = text.trim();
  if (body.startsWith("+")) {
    body = body.slice(1);
  } else if (body.startsWith("−") || body.startsWith("-")) {
    sign = -1;
    body = body.slice(1);
  }
  if (!/^[\d.]+(,\d+)?$/.test(body)) return null;
  const numeric = Number(body.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(numeric) ? sign * numeric : null;
}

// Định dạng một giá trị đang đếm theo đúng kiểu của chuỗi cuối (số lẻ, dấu +/−).
function formatCountValue(value, decimals, signed) {
  const body = new Intl.NumberFormat("vi-VN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Math.abs(value));
  if (value < 0) return `−${body}`;
  if (signed && value > 0) return `+${body}`;
  return body;
}

// Số đếm động của strip (design 12): đếm từ 0 lên giá trị cuối khi vào trang.
// Phần tử mang aria-label giá trị cuối đã định dạng, text động aria-hidden; khi xong
// (hoặc không animate) hiển thị nguyên văn chuỗi cuối.
function CountUpValue({ text, animate }) {
  const numeric = useMemo(() => parseViNumber(text), [text]);
  const decimals = useMemo(() => {
    const comma = typeof text === "string" ? text.indexOf(",") : -1;
    return comma >= 0 ? text.length - comma - 1 : 0;
  }, [text]);
  const signed = typeof text === "string" && text.trim().startsWith("+");
  const counting = animate && numeric !== null;
  const value = useCountUp(numeric ?? 0, { animate: counting, decimals });

  if (numeric === null) return <>{text}</>;
  return (
    <span aria-label={text}>
      <span aria-hidden="true">
        {value === numeric ? text : formatCountValue(value, decimals, signed)}
      </span>
    </span>
  );
}

function CellContent({ cell, animate = false }) {
  return (
    <>
      <span className="block text-xs text-[color:var(--ds-text-muted)]">{cell.label}</span>
      <span className="block text-2xl font-semibold leading-[1.2] tabular-nums text-[color:var(--ds-text-primary)]">
        <CountUpValue text={cell.value} animate={animate} />
        {cell.subvalue ? (
          <small className="ml-1.5 text-sm font-medium text-[color:var(--ds-text-secondary)]">{cell.subvalue}</small>
        ) : null}
      </span>
      {cell.subtext ? (
        <small className={`block text-xs font-normal ${TONE_CLASS[cell.tone] || "text-[color:var(--ds-text-muted)]"}`}>
          {cell.subtext}
        </small>
      ) : null}
    </>
  );
}

// Khung của một ô: viền chia, tooltip khi rê chuột hoặc focus (nếu ô có tooltip).
function StripCellShell({ cell, index, children }) {
  const [tipOpen, setTipOpen] = useState(false);
  const tip = cell.tooltip
    ? {
        title: cell.tooltip.title,
        lines: cell.tooltip.lines.map((text, lineIndex) => ({ key: lineIndex, text })),
      }
    : null;

  return (
    <div
      data-strip-cell={cell.key}
      className={`${CELL_BASE} ${index > 0 ? "border-l border-[color:var(--ds-border-subtle)]" : ""}`}
      onMouseEnter={tip ? () => setTipOpen(true) : undefined}
      onMouseLeave={tip ? () => setTipOpen(false) : undefined}
      onFocus={tip ? () => setTipOpen(true) : undefined}
      onBlur={tip ? () => setTipOpen(false) : undefined}
    >
      {children}
      {tip && tipOpen ? (
        <div className="pointer-events-none absolute left-2 top-full z-30 mt-1">
          <ReportTooltipBox title={tip.title} lines={tip.lines} />
        </div>
      ) : null}
    </div>
  );
}

// Ô strip dạng button mở popover (spec ui-refresh-2026 task 2.5 — ô "Doanh nghiệp").
// Quản lý mở/đóng nội bộ: click toggle, Escape hoặc click ra ngoài thì đóng.
// Ô có `view` thì popover có thêm nút sang view đó (report-page-upgrade C1).
function InteractiveStripCell({ cell, index, onSwitchView, animate = false }) {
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
      data-strip-cell={cell.key}
      className={`${CELL_BASE} ${index > 0 ? "border-l border-[color:var(--ds-border-subtle)]" : ""}`}
    >
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={CELL_BUTTON}
      >
        <CellContent cell={cell} animate={animate} />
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
          {cell.view && onSwitchView ? (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onSwitchView(cell.view);
              }}
              className="block w-full border-t border-[color:var(--ds-border-subtle)] px-3 py-2 text-left text-xs font-medium text-[color:var(--ds-accent)] hover:bg-[color:var(--ds-surface-muted)]"
            >
              Xem tất cả doanh nghiệp
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

// Strip 5 ô số liệu đầu trang Tổng quan (spec ui-refresh-2026 task 2.3, design 4.1):
// MỘT dải có viền với đường chia giữa các ô — không phải 5 card rời.
// cells: [{ key, label, value, subvalue?, subtext, tone: "up" | "down" | null, popover?, href?, view?,
// tooltip? }] — build bởi buildStripCells trong overviewMath.js; component này chỉ trình bày.
// cell.popover: ô render thành button mở popover. cell.href: ô là liên kết thật. cell.view: ô là nút
// gọi onSwitchView(view). cell.tooltip: { title, lines: string[] } hiện khi rê chuột hoặc focus.
export function KeyNumbersStrip({ cells = [], onSwitchView, animate = false }) {
  return (
    <div
      data-testid="key-numbers-strip"
      className="flex flex-wrap rounded-[var(--ds-radius-lg,10px)] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)]"
    >
      {cells.map((cell, index) => {
        if (cell.popover) {
          return <InteractiveStripCell key={cell.key} cell={cell} index={index} onSwitchView={onSwitchView} animate={animate} />;
        }
        let body = <div className="px-4 py-2.5"><CellContent cell={cell} animate={animate} /></div>;
        if (cell.href) {
          body = (
            <a href={cell.href} className={CELL_BUTTON}>
              <CellContent cell={cell} animate={animate} />
            </a>
          );
        } else if (cell.view && onSwitchView) {
          body = (
            <button type="button" onClick={() => onSwitchView(cell.view)} className={CELL_BUTTON}>
              <CellContent cell={cell} animate={animate} />
            </button>
          );
        }
        return (
          <StripCellShell key={cell.key} cell={cell} index={index}>
            {body}
          </StripCellShell>
        );
      })}
    </div>
  );
}
