import React, { useMemo } from "react";

import { usePointSlipsPage } from "./usePointSlipsPage.js";
import SlipNumbersStrip from "./SlipNumbersStrip.jsx";
import SlipToolbar from "./SlipToolbar.jsx";
import SlipTable from "./SlipTable.jsx";
import { filterSlips, monthNumbers, nearestEarlierMonth, shiftMonth, monthLabel } from "./model/slipView.js";
import { STRIP, TABLE as tableCopy, fillCopy } from "./pointSlipsCopy.js";
import { formatDisplayDate } from "../../../packages/domain/src/format.js";

// Vỏ trang Điểm cộng trừ (design 5.2–5.4): dòng chỉ-đọc của khách, dải số, dòng duyệt tự động,
// thanh công cụ, bảng. Các nút của tính năng task sau (C3+) vẫn render và gọi handler rỗng ở đây.
// Shell truyền currentUser/onNavigate nhưng trang đọc viewer từ GET /page nên bỏ qua props.

const REPORT_HREF = "?tab=reports&view=adjustments";
const noop = () => {};

export default function PointSlipsPage({ currentUser = null, onNavigate = null } = {}) {
  void currentUser; // trang đọc viewer từ GET /page (design 5); props của shell chỉ giữ interface chung.
  void onNavigate;
  const { url, patchUrl, data, loading, error, reload } = usePointSlipsPage();

  const viewer = useMemo(
    () => data?.viewer ?? { kind: "", username: "", staffName: "" },
    [data],
  );
  const isGuest = viewer.kind === "guest";
  const isApprover = viewer.kind === "approver";
  const canWrite = isApprover || viewer.kind === "submitter";
  const noLinkedMember = viewer.kind === "submitter" && !viewer.staffName;

  const month = data?.month ?? url.month;
  const items = useMemo(() => (Array.isArray(data?.items) ? data.items : []), [data]);
  const rows = useMemo(() => filterSlips(items, url, viewer), [items, url, viewer]);
  const numbers = useMemo(() => (data ? monthNumbers(items) : null), [data, items]);
  const isCurrentMonth = Boolean(data?.today && month && month >= String(data.today).slice(0, 7));

  const emptyMonthState = useMemo(() => {
    if (!data || items.length > 0 || error) return null;
    const jumpMonth = nearestEarlierMonth(data.monthCounts ?? {}, month);
    return {
      text: fillCopy(tableCopy.emptyMonth, { monthLabel: monthLabel(month) }),
      onAddSlip: canWrite && !noLinkedMember ? noop : null,
      jump: jumpMonth
        ? {
            label: fillCopy(tableCopy.emptyMonthJump, {
              monthLabel: monthLabel(jumpMonth),
              n: data.monthCounts[jumpMonth],
            }),
            onJump: () => patchUrl({ month: jumpMonth }),
          }
        : null,
    };
  }, [data, items.length, error, month, patchUrl, canWrite, noLinkedMember]);

  const clearFilters = () => patchUrl({ q: "", status: "", team: "", group: "", staff: "", mine: true });

  const autoApprove = data?.autoApprove ?? { enabled: false };
  const autoApproveLine =
    autoApprove.enabled && !isGuest
      ? fillCopy(STRIP.autoApproveLine, {
          actor: autoApprove.updatedBy ?? "",
          at: autoApprove.updatedAt ? formatDisplayDate(String(autoApprove.updatedAt).slice(0, 10)) : "",
        })
      : null;

  return (
    <div className="flex flex-col gap-4" data-testid="point-slips-page">
      {isGuest ? <p className="text-sm text-ds-text-secondary">{STRIP.guestReadOnly}</p> : null}
      <SlipNumbersStrip
        month={month}
        isCurrentMonth={isCurrentMonth}
        onShiftMonth={(delta) => patchUrl({ month: shiftMonth(month, delta) })}
        numbers={numbers}
        pendingActive={url.status === "pending"}
        onTogglePending={() => patchUrl({ status: url.status === "pending" ? "" : "pending" })}
        reportHref={REPORT_HREF}
      />
      {autoApproveLine ? (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-ds-warning-border bg-ds-warning-surface px-3 py-2">
          <span className="text-sm text-ds-warning-text">{autoApproveLine}</span>
          {isApprover ? (
            <button
              type="button"
              onClick={noop}
              className="ml-auto text-sm font-medium text-ds-warning-text underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
            >
              {STRIP.autoApproveOff}
            </button>
          ) : null}
        </div>
      ) : null}
      <SlipToolbar
        query={url.q}
        onQueryChange={(value) => patchUrl({ q: value })}
        status={url.status}
        onStatusChange={(value) => patchUrl({ status: value })}
        team={url.team}
        onTeamChange={(value) => patchUrl({ team: value })}
        group={url.group}
        onGroupChange={(value) => patchUrl({ group: value })}
        teams={data?.teams ?? []}
        staff={url.staff}
        onClearStaff={() => patchUrl({ staff: "" })}
        showMine={viewer.kind === "submitter" && Boolean(viewer.staffName)}
        mine={url.mine}
        onMineChange={(value) => patchUrl({ mine: value })}
        canWrite={canWrite}
        isApprover={isApprover}
        noLinkedMember={noLinkedMember}
        autoApproveEnabled={Boolean(autoApprove.enabled)}
        onImportExcel={noop}
        onExportExcel={noop}
        onOpenRates={noop}
        onToggleAutoApprove={noop}
        onGradeTeam={noop}
        onAddSlip={noop}
      />
      <SlipTable
        rows={rows}
        monthCount={items.length}
        types={data?.types ?? []}
        isApprover={isApprover}
        loading={loading && !data}
        error={data ? null : error}
        onReload={reload}
        emptyMonth={emptyMonthState}
        filteredEmpty={rows.length === 0 && items.length > 0}
        onClearFilters={clearFilters}
        onOpenSlip={(row) => patchUrl({ slip: row.id })}
        onBulkApprove={noop}
        onBulkReject={noop}
      />
    </div>
  );
}
