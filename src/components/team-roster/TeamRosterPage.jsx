import React, { useMemo, useState } from "react";

import { buildRosterGroups, monthRanges, stripNumbers } from "./model/rosterView.js";
import { readTeamRosterUrlState, writeTeamRosterUrlState } from "./model/urlState.js";
import { useMonthStats } from "./useMonthStats.js";
import { useTeamOverview } from "./useTeamOverview.js";
import TeamNumbersStrip from "./TeamNumbersStrip.jsx";
import TeamRosterTable from "./TeamRosterTable.jsx";
import TeamToolbar from "./TeamToolbar.jsx";
import { TOOLBAR } from "./teamRosterCopy.js";

// Trang Tổ đội (design 6.1-6.3): dải số, toolbar, bảng hai tháng. Ở C2 trang chỉ đọc: menu
// phát onAction nhưng trang bỏ qua mọi hành động ghi cho tới C3 — chỉ xử lý trạng thái xem
// (tìm kiếm, người đã nghỉ, xóa tìm kiếm) vì chúng không đụng dữ liệu.

const attentionTotal = (attention) =>
  ["unknownStaff", "departedWithMst", "unknownMstStaff", "teamsWithoutLead", "membersWithoutAccount"].reduce(
    (sum, key) => sum + (Array.isArray(attention?.[key]) ? attention[key].length : 0),
    0,
  );

export default function TeamRosterPage({ canEdit = false, currentUser = null }) {
  void currentUser; // giữ interface của design 6.9; đến C7 mới dùng cho quyền tài khoản.
  const overview = useTeamOverview();
  const today = overview.data?.today ?? null;
  const stats = useMonthStats(today);
  const { current: statsCurrent, previous: statsPrev } = stats;
  const [url, setUrl] = useState(() => readTeamRosterUrlState(window.location.search));

  const patchUrl = (patch) => setUrl(writeTeamRosterUrlState(patch));

  const roster = overview.data?.roster ?? null;
  const ranges = useMemo(() => (today ? monthRanges(today) : null), [today]);
  const months = useMemo(
    () => (ranges ? { prev: ranges.previous.month, cur: ranges.current.month } : { prev: 0, cur: 0 }),
    [ranges],
  );

  const groups = useMemo(() => {
    if (!roster) return [];
    return buildRosterGroups({
      roster,
      mstByMember: overview.data?.mstByMember ?? {},
      stats: statsCurrent,
      prevStats: statsPrev,
      accountByMember: overview.data?.accountByMember ?? null,
      query: url.q,
      showDeparted: url.left,
    });
  }, [roster, overview.data, statsCurrent, statsPrev, url.q, url.left]);

  const totals = useMemo(() => stripNumbers(groups), [groups]);
  const teamCount = roster?.teams?.length ?? 0;
  const departedCount = roster?.departed?.length ?? 0;
  const editAllowed = Boolean(canEdit) && overview.data?.canEdit !== false;
  const attentionCount = attentionTotal(overview.data?.attention);

  const handleAction = (type) => {
    if (type === "clearSearch") patchUrl({ q: "" });
    // Mọi hành động ghi (menu, thêm, chuyển tổ...) được nối từ C3 trở đi.
  };

  if (overview.error && !overview.data) {
    return (
      <div className="px-1 py-10 text-center">
        <p className="text-sm text-ds-danger-text">{overview.error?.message ?? String(overview.error)}</p>
        <button type="button" onClick={overview.reload} className="mt-3 text-sm text-ds-accent hover:underline underline-offset-2">
          {TOOLBAR.reloadStats}
        </button>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3" data-testid="team-roster-page">
      <TeamNumbersStrip
        teamCount={teamCount}
        totals={totals}
        months={months}
        attentionCount={attentionCount}
        onOpenAttention={() => patchUrl({ panel: "attention" })}
      />
      <div>
        <TeamToolbar
          query={url.q}
          onQueryChange={(q) => patchUrl({ q })}
          departedCount={departedCount}
          showDeparted={url.left}
          onToggleDeparted={(on) => patchUrl({ left: on })}
          onOpenHistory={() => patchUrl({ panel: "history" })}
          onExport={() => {}}
          canEdit={editAllowed}
          onAddTeam={() => {}}
          onAddMember={() => {}}
        />
        {stats.error && !stats.loading ? (
          <p className="mt-1.5 flex items-center gap-2 text-xs text-ds-text-secondary">
            {TOOLBAR.statsFailed}
            <button type="button" onClick={stats.reload} className="text-ds-accent hover:underline underline-offset-2">
              {TOOLBAR.reloadStats}
            </button>
          </p>
        ) : null}
      </div>
      {overview.loading && !roster ? (
        <div className="flex flex-col gap-2 py-2" aria-label="Đang tải">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="h-8 animate-pulse rounded bg-ds-surface-muted" />
          ))}
        </div>
      ) : (
        <TeamRosterTable
          groups={groups}
          months={months}
          accountVisible={overview.data?.accountByMember != null}
          canEdit={editAllowed}
          statsLoading={stats.loading}
          query={url.q}
          onAction={handleAction}
        />
      )}
    </div>
  );
}
