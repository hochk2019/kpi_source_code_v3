import { localIsoDate } from "@/shared/localIsoDate.js";
import React, { useMemo, useRef, useState } from "react";

import { TEAM_KEY, MST_KEY, MST_HISTORY_KEY } from "@/lib/storeRuntime.js";
import { refreshSharedKeys } from "@/lib/storageClient.js";
import { toast } from "@/shared/toast";
import { useAppDialog } from "@/hooks/useAppDialog";
import { buildRosterGroups, monthRanges, stripNumbers } from "./model/rosterView.js";
import { periodsOfMember } from "../../../packages/domain/src/teamTimeline.js";
import { normalizeName } from "@/lib/storeCoreHelpers.js";
import { readTeamRosterUrlState, writeTeamRosterUrlState } from "./model/urlState.js";
import { buildCompanyRows, buildDepartedRows, buildHistoryRows, buildMemberRows } from "./model/exportWorkbook.js";
import { loadXlsx } from "@/lib/loadXlsx.js";
import { getMSTMap } from "@/lib/storeRuntime.js";
import { useMonthStats } from "./useMonthStats.js";
import { useTeamOverview } from "./useTeamOverview.js";
import { createTeamRosterApi } from "./teamRosterApi.js";
import TeamNumbersStrip from "./TeamNumbersStrip.jsx";
import TeamRosterTable from "./TeamRosterTable.jsx";
import MemberPanel from "./MemberPanel.jsx";
import AttentionPanel from "./AttentionPanel.jsx";
import HistoryPanel from "./HistoryPanel.jsx";
import TeamToolbar from "./TeamToolbar.jsx";
import TeamDialog from "./dialogs/TeamDialog.jsx";
import LeadDialog from "./dialogs/LeadDialog.jsx";
import MemberDialog from "./dialogs/MemberDialog.jsx";
import MoveMemberDialog from "./dialogs/MoveMemberDialog.jsx";
import EditPeriodDateDialog from "./dialogs/EditPeriodDateDialog.jsx";
import LeaveMemberDialog from "./dialogs/LeaveMemberDialog.jsx";
import ReturnMemberDialog from "./dialogs/ReturnMemberDialog.jsx";
import { formatDisplayDate } from "../../../packages/domain/src/format.js";
import { DIALOGS, TEAM_MENU, TOOLBAR, fillCopy } from "./teamRosterCopy.js";

// Trang Tổ đội (design 6.1-6.3, hành động tổ của 6.6). runCommand là đường duy nhất chạy lệnh:
// gửi kèm revision của overview, thành công thì toast + tải lại overview + refresh shared keys;
// lỗi ném ra cho hộp thoại hiện trong role="alert". Không draft, không optimistic (design 6.9).

const attentionTotal = (attention) =>
  ["unknownStaff", "departedWithMst", "unknownMstStaff", "teamsWithoutLead", "membersWithoutAccount"].reduce(
    (sum, key) => sum + (Array.isArray(attention?.[key]) ? attention[key].length : 0),
    0,
  );

const errorText = (error) => error?.message || String(error || "");

export default function TeamRosterPage({ canEdit = false, currentUser = null }) {
  void currentUser; // giữ interface của design 6.9; đến C7 mới dùng cho quyền tài khoản.
  const overview = useTeamOverview();
  const today = overview.data?.today ?? null;
  const stats = useMonthStats(today);
  const { current: statsCurrent, previous: statsPrev } = stats;
  const [url, setUrl] = useState(() => readTeamRosterUrlState(window.location.search));
  const [dialog, setDialog] = useState(null);
  const apiRef = useRef(null);
  if (!apiRef.current) apiRef.current = createTeamRosterApi();
  const appDialog = useAppDialog();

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
  const teamCount = (roster?.teams ?? []).filter((team) => team.kind !== 'management').length;
  const departedCount = roster?.departed?.length ?? 0;
  const editAllowed = Boolean(canEdit) && overview.data?.canEdit !== false;
  const attentionCount = attentionTotal(overview.data?.attention);

  // Lệnh ghi duy nhất của trang: mọi hành động C3-C6 đi qua đây. Ném lỗi ra nguyên trạng để
  // hộp thoại tự hiện câu máy chủ; caller không bắt (hành động tức thì) thì toast lỗi.
  const runCommand = async (command) => {
    const revision = overview.data?.roster?.revision ?? 0;
    await apiRef.current.runCommand(revision, command);
    overview.reload();
    await refreshSharedKeys([TEAM_KEY, MST_KEY, MST_HISTORY_KEY]);
  };

  // Hành động tức thì không hộp thoại (design 6.6): lưu ngay, toast thành công; lỗi toast.
  const runImmediate = async (command, toastText) => {
    try {
      await runCommand(command);
      toast.success(toastText, { prefix: false });
    } catch (error) {
      toast.error(errorText(error), { prefix: false });
    }
  };

  const teamOf = (teamId) => roster?.teams?.find((team) => team.id === teamId) ?? null;
  const teamOfMember = (memberId) =>
    roster?.teams?.find((team) => (team.members ?? []).some((member) => member.id === memberId)) ?? null;

  const reorder = (group, direction) => {
    const ids = (roster?.teams ?? []).map((team) => team.id);
    const index = ids.indexOf(group.teamId);
    const swapWith = index + direction;
    if (index < 0 || swapWith < 0 || swapWith >= ids.length) return;
    const next = [...ids];
    [next[index], next[swapWith]] = [next[swapWith], next[index]];
    void runImmediate({ type: "reorderTeams", teamIds: next }, TEAM_MENU.reorderedToast);
  };

  const submitTeamDialog = async (name, kind) => {
    if (dialog?.type === "renameTeam") {
      await runCommand({ type: "renameTeam", teamId: dialog.team.id, name });
      toast.success(fillCopy(DIALOGS.renameTeam.toast, { name }), { prefix: false });
    } else {
      await runCommand({ type: "createTeam", name, ...(kind ? { kind } : {}) });
      toast.success(fillCopy(DIALOGS.addTeam.toast, { name }), { prefix: false });
    }
  };

  const submitLeadDialog = async (memberId) => {
    const team = dialog?.team;
    if (!team) return;
    await runCommand({ type: "setTeamLead", teamId: team.id, memberId });
    toast.success(fillCopy(DIALOGS.chooseLead.toast, { team: team.name }), { prefix: false });
  };

  const submitMoveDialog = async (command) => {
    const team = roster?.teams?.find((entry) => entry.id === command.toTeamId);
    const memberName = dialog?.member?.name ?? "";
    await runCommand(command);
    toast.success(
      fillCopy(DIALOGS.moveMember.toast, {
        name: memberName,
        toTeam: team?.name ?? "",
        date: command.from ? formatDisplayDate(command.from) : "",
      }),
      { prefix: false },
    );
  };

  const submitEditPeriodDate = async (command) => {
    await runCommand(command);
    const newDay = command.newFrom ?? command.newLeftOn;
    toast.success(fillCopy(DIALOGS.editPeriodDate.toast, { date: newDay ? formatDisplayDate(newDay) : "" }), { prefix: false });
  };

  // Lenh addMember/updateMember: chi gui truong co gia tri (them) hoac truong thay doi (sua),
  // theo dung hop dong design 4.1; dialog gui day du gia tri form, trang quyet dinh diff.
  const submitMemberDialog = async (values) => {
    if (dialog?.type === "editMember") {
      const member = dialog.member;
      const command = { type: "updateMember", memberId: member.id };
      if (values.name !== member.name) command.name = values.name;
      if (JSON.stringify(values.aliases) !== JSON.stringify((member.aliases ?? []).map((alias) => alias.trim()).filter(Boolean))) {
        command.aliases = values.aliases;
      }
      if (values.notes !== (member.notes ?? "")) command.notes = values.notes;
      await runCommand(command);
      toast.success(fillCopy(DIALOGS.editMember.toast, { name: values.name || member.name }), { prefix: false });
      return;
    }
    const command = { type: "addMember", teamId: values.teamId, name: values.name };
    if (values.aliases.length > 0) command.aliases = values.aliases;
    if (values.notes) command.notes = values.notes;
    await runCommand(command);
    const teamName = roster?.teams?.find((team) => team.id === values.teamId)?.name ?? "";
    toast.success(fillCopy(DIALOGS.addMember.toast, { name: values.name, team: teamName }), { prefix: false });
  };

  const removeMember = async (row) => {
    const confirmed = await appDialog.confirm(fillCopy(DIALOGS.removeMember.confirm, { name: row.name }), {
      confirmLabel: DIALOGS.removeMember.submit,
      variant: "destructive",
    });
    if (!confirmed) return;
    void runImmediate({ type: "removeMember", memberId: row.id }, fillCopy(DIALOGS.removeMember.toast, { name: row.name }));
  };

  const removeTeam = async (group) => {
    const confirmed = await appDialog.confirm(fillCopy(DIALOGS.removeTeam.confirm, { name: group.name }), {
      confirmLabel: DIALOGS.removeTeam.submit,
      variant: "destructive",
    });
    if (!confirmed) return;
    void runImmediate({ type: "removeTeam", teamId: group.teamId }, fillCopy(DIALOGS.removeTeam.toast, { name: group.name }));
  };

  const setLeadFromRow = (row, makeLead) => {
    const team = teamOfMember(row.id);
    if (!team) return;
    void runImmediate(
      { type: "setTeamLead", teamId: team.id, memberId: makeLead ? row.id : null },
      fillCopy(DIALOGS.chooseLead.toast, { team: team.name }),
    );
  };

  const handleAction = (type, target) => {
    if (type === "clearSearch") patchUrl({ q: "" });
    if (type === "openMember") patchUrl({ member: target.id });
    if (!editAllowed) return;
    if (type === "addTeam") setDialog({ type: "addTeam" });
    if (type === "teamRename") {
      const team = teamOf(target.teamId);
      if (team) setDialog({ type: "renameTeam", team });
    }
    if (type === "teamChooseLead") {
      const team = teamOf(target.teamId);
      if (team) setDialog({ type: "leadTeam", team });
    }
    if (type === "teamRemove") void removeTeam(target);
    if (type === "teamMoveUp") reorder(target, -1);
    if (type === "teamMoveDown") reorder(target, 1);
    if (type === "memberSetLead") setLeadFromRow(target, true);
    if (type === "memberUnsetLead") setLeadFromRow(target, false);
    if (type === "teamAddMember") setDialog({ type: "addMember", teamId: target.teamId });
    if (type === "memberEdit") setDialog({ type: "editMember", member: target });
    if (type === "memberMove") {
      const team = teamOfMember(target.id);
      if (team) setDialog({ type: "moveMember", member: target, fromTeam: team });
    }
    if (type === "memberRemove") void removeMember(target);
    if (type === "memberLeave") setDialog({ type: "leaveMember", member: target });
    if (type === "memberReturn") {
      const departed = (roster?.departed ?? []).find((entry) => entry.id === target.id);
      setDialog({ type: "returnMember", member: { ...target, leftOn: departed?.leftOn ?? null } });
    }
  };

  const submitLeaveDialog = async ({ from }) => {
    const member = dialog?.member;
    if (!member) return;
    await runCommand({ type: "leaveMember", memberId: member.id, from });
    toast.success(
      fillCopy(DIALOGS.leaveMember.toast, { name: member.name, date: from ? formatDisplayDate(from) : "" }),
      { prefix: false },
    );
  };

  const submitReturnDialog = async ({ teamId, from }) => {
    const member = dialog?.member;
    if (!member) return;
    await runCommand({ type: "returnMember", memberId: member.id, teamId, from });
    const teamName = roster?.teams?.find((team) => team.id === teamId)?.name ?? "";
    toast.success(fillCopy(DIALOGS.returnMember.toast, { name: member.name, team: teamName }), { prefix: false });
  };

  // Panel nhân viên (design 6.3): mở qua param member trên URL, tra trong danh sách đang làm
  // lẫn đã nghỉ. Đóng thì gỡ param và trả focus về nút tên trong bảng (design: Escape).
  const panelMember = useMemo(() => {
    if (!url.member || !roster) return null;
    for (const team of roster.teams ?? []) {
      const found = (team.members ?? []).find((member) => member.id === url.member);
      if (found) return { member: found, team, active: true };
    }
    const gone = (roster.departed ?? []).find((entry) => entry.id === url.member);
    if (gone) return { member: gone, team: null, active: false };
    return null;
  }, [url.member, roster]);

  const closePanel = () => {
    const memberId = url.member;
    patchUrl({ member: "" });
    if (memberId) {
      requestAnimationFrame(() => {
        document.querySelector(`[data-member-button="${memberId}"]`)?.focus();
      });
    }
  };

  const panelAction = (action) => {
    const target = panelMember?.member;
    if (!target) return;
    closePanel();
    handleAction(action, target);
  };

  // Nut but chi trong panel (design 5.2): dong panel roi mo dialog sua ngay voi entry da chon.
  const openEditDateDialog = (entry) => {
    const target = panelMember?.member;
    if (!target) return;
    closePanel();
    setDialog({ type: "editPeriodDate", member: target, entry });
  };

  // C8: panel Cần xử lý — các hành động ghi đóng panel rồi mở dialog tương ứng (cùng quyết định
  // với footer member panel). Gộp vào nhân viên gửi updateMember với aliases cũ cộng tên lạ.
  const closeSidePanel = () => patchUrl({ panel: "" });

  const attentionAddToTeam = (name) => {
    closeSidePanel();
    setDialog({ type: "addMember", initialName: name });
  };

  const attentionMergeSubmit = async ({ member, name }) => {
    const aliases = [...(member.aliases ?? []), name];
    await runCommand({ type: "updateMember", memberId: member.id, aliases });
    toast.success(fillCopy(DIALOGS.editMember.toast, { name: member.name }), { prefix: false });
  };

  const attentionChooseLead = (team) => {
    closeSidePanel();
    if (team?.id) setDialog({ type: "leadTeam", team });
  };

  // C9: Xuất Excel đúng design 6.7 — 4 sheet, file to-doi_<yyyy-mm-dd>.xlsx. Component gọi
  // loadXlsx (lazy), các builder thuần của C1 dựng dòng; Cong_ty dùng đúng dòng getMSTMap.
  const handleExportExcel = async () => {
    if (!roster) return;
    const XLSX = await loadXlsx();
    const book = XLSX.utils.book_new();
    const sheets = [
      ["Thanh_vien", buildMemberRows(roster)],
      ["Da_nghi", buildDepartedRows(roster)],
      ["Lich_su_to", buildHistoryRows(roster)],
      ["Cong_ty", buildCompanyRows({ roster, mstRows: getMSTMap() ?? [] })],
    ];
    for (const [name, rows] of sheets) {
      XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), name);
    }
    XLSX.writeFile(book, "to-doi_" + (today ?? localIsoDate()) + ".xlsx");
  };

  if (overview.error && !overview.data) {
    return (
      <div className="px-1 py-10 text-center">
        <p className="text-sm text-ds-destructive-text">{overview.error?.message ?? String(overview.error)}</p>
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
          onExport={() => { void handleExportExcel(); }}
          canEdit={editAllowed}
          onAddTeam={() => setDialog({ type: "addTeam" })}
          onAddMember={() => setDialog({ type: "addMember" })}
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
      {dialog?.type === "addTeam" || dialog?.type === "renameTeam" ? (
        <TeamDialog
          open
          mode={dialog.type === "renameTeam" ? "rename" : "create"}
          initialName={dialog.type === "renameTeam" ? dialog.team.name : ""}
          teamName={dialog.type === "renameTeam" ? dialog.team.name : ""}
          managementExists={(roster?.teams ?? []).some((team) => team.kind === 'management')}
          onClose={() => setDialog(null)}
          onSubmit={submitTeamDialog}
          onReload={overview.reload}
        />
      ) : null}
      {dialog?.type === "addMember" || dialog?.type === "editMember" ? (
        <MemberDialog
          open
          mode={dialog.type === "editMember" ? "edit" : "add"}
          member={dialog.type === "editMember" ? dialog.member : null}
          teams={roster?.teams ?? []}
          initialTeamId={dialog.type === "addMember" ? (dialog.teamId ?? "") : ""}
          initialName={dialog.type === "addMember" ? (dialog.initialName ?? "") : ""}
          onClose={() => setDialog(null)}
          onSubmit={submitMemberDialog}
          onReload={overview.reload}
        />
      ) : null}
      {dialog?.type === "moveMember" ? (
        <MoveMemberDialog
          open
          member={dialog.member}
          fromTeam={dialog.fromTeam}
          teams={roster?.teams ?? []}
          today={today}
          previewMove={(body) => apiRef.current.previewMove(body)}
          onClose={() => setDialog(null)}
          onSubmit={submitMoveDialog}
          onReload={overview.reload}
        />
      ) : null}
      {dialog?.type === "leaveMember" ? (
        <LeaveMemberDialog
          open
          member={dialog.member}
          today={today}
          mstCount={overview.data?.mstByMember?.[dialog.member.id] ?? 0}
          username={overview.data?.accountByMember?.[dialog.member.id] ?? null}
          onClose={() => setDialog(null)}
          onSubmit={submitLeaveDialog}
          onReload={overview.reload}
        />
      ) : null}
      {dialog?.type === "editPeriodDate" ? (
        <EditPeriodDateDialog
          open
          member={dialog.member}
          entry={dialog.entry}
          today={today}
          previewDateChange={(body) => apiRef.current.previewDateChange(body)}
          onClose={() => setDialog(null)}
          onSubmit={submitEditPeriodDate}
          onReload={overview.reload}
        />
      ) : null}
      {dialog?.type === "returnMember" ? (
        <ReturnMemberDialog
          open
          member={dialog.member}
          teams={roster?.teams ?? []}
          today={today}
          onClose={() => setDialog(null)}
          onSubmit={submitReturnDialog}
          onReload={overview.reload}
        />
      ) : null}
      {panelMember ? (
        <MemberPanel
          open
          member={panelMember.member}
          team={panelMember.team}
          isLead={Boolean(panelMember.team?.leadMemberId === panelMember.member.id)}
          account={overview.data?.accountByMember?.[panelMember.member.id] ?? null}
          accountVisible={overview.data?.accountByMember != null}
          periods={[...periodsOfMember(roster, panelMember.member.id)].reverse()}
          months={months}
          statsCurrent={statsCurrent?.byStaff?.[normalizeName(panelMember.member.name)] ?? null}
          statsPrevious={statsPrev?.byStaff?.[normalizeName(panelMember.member.name)] ?? null}
          mstCount={overview.data?.mstByMember?.[panelMember.member.id] ?? 0}
          canEdit={editAllowed}
          canEditDates={Boolean(overview.data?.canEditDates)}
          onClose={closePanel}
          onEdit={() => panelAction("memberEdit")}
          onMove={() => panelAction("memberMove")}
          onLeave={() => panelAction("memberLeave")}
          onReturn={() => panelAction("memberReturn")}
          onEditDate={openEditDateDialog}
        />
      ) : null}
      {url.panel === "attention" ? (
        <AttentionPanel
          open
          attention={overview.data?.attention ?? null}
          teams={roster?.teams ?? []}
          canEdit={editAllowed}
          onClose={closeSidePanel}
          onAddToTeam={attentionAddToTeam}
          onMergeSubmit={attentionMergeSubmit}
          onChooseLead={attentionChooseLead}
        />
      ) : null}
      {url.panel === "history" ? (
        <HistoryPanel open api={apiRef.current} onClose={closeSidePanel} />
      ) : null}
      {dialog?.type === "leadTeam" ? (
        <LeadDialog
          open
          team={dialog.team}
          onClose={() => setDialog(null)}
          onSubmit={submitLeadDialog}
          onReload={overview.reload}
        />
      ) : null}
    </div>
  );
}
