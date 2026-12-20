import React, { forwardRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { declarationsHref } from "@/components/reporting/shared/reportLinks.js";
import { SegmentedControl } from "@/components/reporting/shared/SegmentedControl.jsx";

const intFmt = new Intl.NumberFormat("vi-VN");

const NAV_BUTTON_CLASS =
  "inline-flex items-center gap-0.5 rounded border border-[color:var(--ds-border-subtle)] px-2 py-1 text-xs font-medium text-[color:var(--ds-text-secondary)] transition-colors hover:bg-[color:var(--ds-surface-muted)] hover:text-[color:var(--ds-text-primary)]";

// Thanh chuyển tổ dính đầu vùng chi tiết (spec report-page-upgrade design mục 8):
// chỉ render khi có tổ được chọn; tên các tổ theo thứ tự bảng (quá 8 tổ thì dùng <select>);
// "Tổ trước"/"Tổ sau" quay vòng; bên phải là link sang trang Tờ khai, nút xuất Excel và nút đóng.
// Sticky top là chiều cao phần shell giữ cố định phía trên — đo trong trình duyệt (biến CSS
// --report-switcher-top, mặc định 0), KHÔNG đo bằng JavaScript.
export const TeamSwitcher = forwardRef(function TeamSwitcher(
  {
    teams = [],
    selectedKey,
    onSelectTeam,
    onClose,
    from,
    to,
    canExport,
    exporting,
    onExportTeam,
  },
  ref,
) {
  const list = Array.isArray(teams) ? teams : [];
  if (!selectedKey) return null;
  const index = list.findIndex((team) => team?.key === selectedKey);
  if (index < 0) return null;
  const selected = list[index];

  const go = (step) => {
    if (!list.length) return;
    const next = list[(index + step + list.length) % list.length];
    if (next?.key) onSelectTeam?.(next.key);
  };

  const declsCount = Number(selected?.stats?.decls) || 0;

  return (
    <div
      ref={ref}
      data-testid="team-switcher"
      className="sticky z-20 -mx-1 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-base)] px-1 py-2"
      style={{ top: "var(--report-switcher-top, 0px)" }}
    >
      <span className="text-sm font-semibold text-[color:var(--ds-text-primary)]">Chi tiết tổ</span>

      {list.length > 8 ? (
        <select
          aria-label="Chọn tổ"
          value={selectedKey}
          onChange={(event) => onSelectTeam?.(event.target.value)}
          className="rounded border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-2 py-1 text-sm text-[color:var(--ds-text-primary)] focus:border-[color:var(--ds-border-strong)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ds-accent-ring)]"
        >
          {list.map((team) => (
            <option key={team?.key} value={team?.key}>
              {team?.name}
            </option>
          ))}
        </select>
      ) : (
        <SegmentedControl
          label="Chọn tổ"
          value={selectedKey}
          onChange={(key) => onSelectTeam?.(key)}
          options={list.map((team) => ({ value: team?.key, label: team?.name }))}
        />
      )}

      <span className="inline-flex items-center gap-1">
        <button type="button" onClick={() => go(-1)} className={NAV_BUTTON_CLASS}>
          <ChevronLeft size={13} aria-hidden="true" />
          Tổ trước
        </button>
        <button type="button" onClick={() => go(1)} className={NAV_BUTTON_CLASS}>
          Tổ sau
          <ChevronRight size={13} aria-hidden="true" />
        </button>
      </span>

      <span className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1">
        <a
          href={declarationsHref({ from, to, team: selected?.name })}
          className="text-xs font-medium text-[color:var(--ds-accent)] hover:underline"
        >
          Xem {intFmt.format(declsCount)} tờ khai của tổ
        </a>
        <button
          type="button"
          onClick={() => onExportTeam?.(selected)}
          disabled={!canExport || exporting}
          className="inline-flex items-center rounded-full border border-[color:var(--ds-border-strong)] bg-[color:var(--ds-accent)] px-3 py-1 text-xs font-semibold text-[color:var(--ds-text-inverse)] transition-colors hover:bg-[color:var(--ds-accent-strong)] disabled:cursor-not-allowed disabled:border-[color:var(--ds-border-subtle)] disabled:bg-[color:var(--ds-surface-muted)] disabled:text-[color:var(--ds-text-muted-soft)]"
        >
          {exporting ? "Đang xuất..." : "Xuất Excel tổ này"}
        </button>
        <button
          type="button"
          onClick={() => onClose?.()}
          className="rounded border border-[color:var(--ds-border-subtle)] px-2 py-1 text-xs font-medium text-[color:var(--ds-text-secondary)] transition-colors hover:bg-[color:var(--ds-surface-muted)] hover:text-[color:var(--ds-text-primary)]"
        >
          Đóng chi tiết
        </button>
      </span>
    </div>
  );
});

export default TeamSwitcher;
