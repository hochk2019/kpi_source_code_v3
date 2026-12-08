import React from "react";

import { MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { MEMBER_MENU, TABLE as copy, TEAM_MENU, TOOLBAR, fillCopy } from "./teamRosterCopy.js";

// Bảng Tổ đội semantic (design 6.2): header hai tầng cho hai tháng, một dòng đầu mỗi tổ với
// tổng của tổ trong báo cáo, dòng nhân viên 36-40px. Không fetch, không phân trang — mọi dữ
// liệu đi vào qua props; menu chỉ phát onAction(type, target).

const fmtInt = new Intl.NumberFormat("vi-VN");
const fmtPoint = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const num = (value, point) => {
  if (value === null || value === undefined) return "—";
  return point ? fmtPoint.format(value) : fmtInt.format(value);
};

const staffHref = (name) => `?tab=mst-hq&mstTab=mst&staff=${encodeURIComponent(name)}`;
const reportHref = (name) => `?tab=reports&view=staff&q=${encodeURIComponent(name)}`;

const NUMBER_CELL = "px-3 py-1.5 text-right align-middle text-[13px] tabular-nums";
const MONTH_EDGE = "border-l border-ds-border-subtle";

function NumberCells({ row, loading }) {
  if (row.countOnly) {
    return [0, 1, 2, 3].map((index) => (
      <td key={index} className={cn(NUMBER_CELL, index % 2 === 0 ? MONTH_EDGE : '')}>
        <span title={copy.countOnlyTitle}>—</span>
      </td>
    ));
  }
  if (loading) {
    return [0, 1, 2, 3].map((index) => (
      <td key={index} className={cn(NUMBER_CELL, index % 2 === 0 ? MONTH_EDGE : "")}>
        <span className="inline-block h-3 w-8 animate-pulse rounded bg-ds-surface-muted" aria-hidden="true" />
      </td>
    ));
  }
  return (
    <>
      <td className={cn(NUMBER_CELL, MONTH_EDGE)}>{num(row.prevDecls)}</td>
      <td className={NUMBER_CELL}>{num(row.prevKpi, true)}</td>
      <td className={cn(NUMBER_CELL, MONTH_EDGE)}>
        {row.decls === null || row.decls === undefined ? "—" : row.linkName ? (
          <a className="text-inherit hover:text-ds-accent hover:underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ds-accent-ring" href={reportHref(row.linkName)}>{num(row.decls)}</a>
        ) : (
          num(row.decls)
        )}
      </td>
      <td className={NUMBER_CELL}>
        {row.kpi === null || row.kpi === undefined ? "—" : row.linkName ? (
          <a className="text-inherit hover:text-ds-accent hover:underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ds-accent-ring" href={reportHref(row.linkName)}>{num(row.kpi, true)}</a>
        ) : (
          num(row.kpi, true)
        )}
      </td>
    </>
  );
}

function RowMenu({ label, items }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-ds-text-muted transition-[color,background-color,transform] duration-(--ds-duration-press) hover:bg-ds-surface-muted hover:text-ds-text-primary active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {items.map((item) => (
          <DropdownMenuItem key={item.type} disabled={Boolean(item.disabled)} onSelect={() => item.onSelect()}>
            {item.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default function TeamRosterTable({ groups, months, accountVisible = false, canEdit = false, statsLoading = false, query = "", onAction = () => {} }) {
  const columnCount = accountVisible ? 9 : 8;

  // Thu tu to tinh theo cac nhom to (bo nhom Da nghi): Dua len vo hieu o to dau, Dua xuong o to cuoi.
  const teamGroups = groups.filter((group) => !group.departed);
  const teamMenuItems = (group) => {
    if (group.kind === 'management') {
      return [
        { type: 'teamAddMember', label: TEAM_MENU.addMember, onSelect: () => onAction('teamAddMember', group) },
        { type: 'teamRename', label: TEAM_MENU.rename, onSelect: () => onAction('teamRename', group) },
        { type: 'teamRemove', label: TEAM_MENU.remove, onSelect: () => onAction('teamRemove', group) },
      ];
    }
    const position = teamGroups.findIndex((entry) => entry.teamId === group.teamId);
    return [
      { type: "teamAddMember", label: TEAM_MENU.addMember, onSelect: () => onAction("teamAddMember", group) },
      { type: "teamRename", label: TEAM_MENU.rename, onSelect: () => onAction("teamRename", group) },
      { type: "teamChooseLead", label: TEAM_MENU.chooseLead, onSelect: () => onAction("teamChooseLead", group) },
      { type: "teamMoveUp", label: TEAM_MENU.moveUp, disabled: position <= 0, onSelect: () => onAction("teamMoveUp", group) },
      { type: "teamMoveDown", label: TEAM_MENU.moveDown, disabled: position < 0 || position >= teamGroups.length - 1, onSelect: () => onAction("teamMoveDown", group) },
      { type: "teamRemove", label: TEAM_MENU.remove, onSelect: () => onAction("teamRemove", group) },
    ];
  };

  const memberMenuItems = (row) => [
    { type: "memberEdit", label: MEMBER_MENU.edit, onSelect: () => onAction("memberEdit", row) },
    { type: "memberMove", label: MEMBER_MENU.move, onSelect: () => onAction("memberMove", row) },
    row.isLead
      ? { type: "memberUnsetLead", label: MEMBER_MENU.unsetLead, onSelect: () => onAction("memberUnsetLead", row) }
      : { type: "memberSetLead", label: MEMBER_MENU.setLead, onSelect: () => onAction("memberSetLead", row) },
    { type: "memberLeave", label: MEMBER_MENU.leave, onSelect: () => onAction("memberLeave", row) },
    { type: "memberRemove", label: MEMBER_MENU.remove, onSelect: () => onAction("memberRemove", row) },
  ];

  const renderMemberRow = (row, departed, countOnly = false) => (
    <tr key={row.id} className="border-t border-ds-border-subtle transition-colors duration-(--ds-duration-fast) hover:bg-ds-surface-muted/60">
      <td className="max-w-0 px-3 py-1.5 align-middle">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            data-member-button={row.id}
            onClick={() => onAction("openMember", row)}
            className="truncate text-left text-[13px] font-medium text-ds-text-primary transition-colors hover:text-ds-accent focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
          >
            {row.name}
          </button>
          {row.aliases?.length ? <span className="truncate text-xs text-ds-text-muted">({row.aliases.join(", ")})</span> : null}
          {row.isLead ? (
            <span className="shrink-0 rounded border border-ds-border-subtle px-1.5 py-px text-[11px] font-medium text-ds-text-secondary">{copy.leadBadge}</span>
          ) : null}
          {countOnly ? (
            <span className="shrink-0 rounded border border-ds-border-subtle px-1.5 py-px text-[11px] font-medium text-ds-text-secondary">{copy.managerBadge}</span>
          ) : null}
        </div>
      </td>
      <td className="whitespace-nowrap px-3 py-1.5 align-middle text-[13px] text-ds-text-secondary">
        {departed ? fillCopy(copy.leftSince, { date: row.leftOn }) : row.joined}
      </td>
      <td className={cn(NUMBER_CELL, departed && row.mst > 0 && "text-ds-warning-text")}>
        {row.mst > 0 ? (
          <a className="text-inherit hover:text-ds-accent hover:underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ds-accent-ring" href={staffHref(row.name)}>{num(row.mst)}</a>
        ) : (
          num(row.mst)
        )}
      </td>
      <NumberCells row={{ ...row, countOnly, linkName: departed ? null : row.name }} loading={statsLoading} />
      {accountVisible ? (
        <td className="px-3 py-1.5 align-middle text-[13px] text-ds-text-secondary">{row.account || copy.noAccount}</td>
      ) : null}
      <td className="max-w-40 px-3 py-1.5 align-middle text-[13px] text-ds-text-secondary">
        {departed ? (
          <span className="block truncate" title={fillCopy(copy.lastTeamNote, { team: row.lastTeam })}>{fillCopy(copy.lastTeamNote, { team: row.lastTeam })}</span>
        ) : (
          <span className="block truncate" title={row.notes}>{row.notes}</span>
        )}
      </td>
      <td className="w-10 px-1 py-1 align-middle text-right">
        {canEdit ? (
          <RowMenu
            label={fillCopy(copy.rowActionsLabel, { name: row.name })}
            items={departed
              ? [{ type: "memberReturn", label: MEMBER_MENU.return, onSelect: () => onAction("memberReturn", row) }]
              : memberMenuItems(row)}
          />
        ) : null}
      </td>
    </tr>
  );

  return (
    <div className="overflow-x-auto rounded-md border border-ds-border-subtle bg-ds-surface-card [contain:layout_inline-size]" data-testid="team-roster-table">
      <table className="w-full min-w-[920px] table-fixed border-collapse text-left">
        {/* Bố cục cố định: cột số/ngày hẹp đúng nội dung, cột tên nhận phần rộng còn lại.
            Không có colgroup trình duyệt tự chia đều theo chữ trong tiêu đề — cột "MST đang giữ"
            rộng tới 211px cho một chữ số trong khi tên nhân viên bị chật (Lan góp ý 2026-12-05). */}
        <colgroup>
          <col />
          <col className="w-24" />
          <col className="w-24" />
          <col className="w-20" />
          <col className="w-20" />
          <col className="w-20" />
          <col className="w-20" />
          {accountVisible ? <col className="w-28" /> : null}
          <col className="w-40" />
          <col className="w-10" />
        </colgroup>
        <thead>
          <tr className="border-b border-ds-border-strong bg-ds-surface-muted">
            <th rowSpan={2} scope="col" className="px-3 py-1.5 text-xs font-medium text-ds-text-secondary">{copy.colMember}</th>
            <th rowSpan={2} scope="col" className="px-3 py-1.5 text-xs font-medium text-ds-text-secondary">{copy.colJoined}</th>
            <th rowSpan={2} scope="col" className="px-3 py-1.5 text-right text-xs font-medium text-ds-text-secondary">{copy.colMst}</th>
            <th colSpan={2} scope="colgroup" className={cn("px-3 py-1.5 text-center text-xs font-medium text-ds-text-secondary", MONTH_EDGE)}>
              {fillCopy(copy.monthHeader, { m: months.prev })}
            </th>
            <th colSpan={2} scope="colgroup" className={cn("px-3 py-1.5 text-center text-xs font-medium text-ds-text-secondary", MONTH_EDGE)}>
              {fillCopy(copy.monthHeader, { m: months.cur })}
            </th>
            {accountVisible ? (
              <th rowSpan={2} scope="col" className="px-3 py-1.5 text-xs font-medium text-ds-text-secondary">{copy.colAccount}</th>
            ) : null}
            <th rowSpan={2} scope="col" className="px-3 py-1.5 text-xs font-medium text-ds-text-secondary">{copy.colNotes}</th>
            <th rowSpan={2} scope="col" className="w-10 px-1 py-1.5"><span className="sr-only">Thao tác</span></th>
          </tr>
          <tr className="border-b border-ds-border-strong bg-ds-surface-muted">
            <th scope="col" className={cn("px-3 py-1 text-right text-xs font-medium text-ds-text-muted", MONTH_EDGE)}>{copy.colDecls}</th>
            <th scope="col" className="px-3 py-1 text-right text-xs font-medium text-ds-text-muted">{copy.colKpi}</th>
            <th scope="col" className={cn("px-3 py-1 text-right text-xs font-medium text-ds-text-muted", MONTH_EDGE)}>{copy.colDecls}</th>
            <th scope="col" className="px-3 py-1 text-right text-xs font-medium text-ds-text-muted">{copy.colKpi}</th>
          </tr>
        </thead>
        <tbody>
          {groups.map((group) =>
            group.departed ? (
              <React.Fragment key="departed">
                <tr className="border-y-2 border-ds-border-strong bg-ds-surface-muted">
                  <th scope="rowgroup" colSpan={columnCount} className="px-3 py-2 text-left align-middle">
                    <span className="text-base font-semibold text-ds-text-primary">{copy.departedGroup}</span>
                  </th>
                </tr>
                {group.rows.map((row) => renderMemberRow(row, true))}
              </React.Fragment>
            ) : (
              <React.Fragment key={group.teamId}>
                <tr className="border-y-2 border-ds-border-strong bg-ds-surface-muted" aria-label={group.name}>
                  <th scope="rowgroup" colSpan={3} className="px-3 py-2 text-left align-middle">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                      <span className="text-base font-semibold text-ds-text-primary">{group.name}</span>
                      {group.kind === 'management' ? (
                        <span className="shrink-0 rounded border border-ds-border-subtle px-1.5 py-px text-[11px] font-medium text-ds-text-secondary">{copy.managerBadge}</span>
                      ) : null}
                      {group.kind === 'management' ? (
                        <span className="text-xs text-ds-text-secondary">{copy.countOnlyNote}</span>
                      ) : group.leadName ? (
                        <span className="text-xs text-ds-text-secondary">{fillCopy(copy.leadOfTeam, { name: group.leadName })}</span>
                      ) : canEdit ? (
                        <button
                          type="button"
                          onClick={() => onAction("teamChooseLead", group)}
                          className="text-xs text-ds-accent hover:underline underline-offset-2"
                        >
                          {copy.chooseLead}
                        </button>
                      ) : null}
                      <span className="text-xs text-ds-text-muted">{fillCopy(copy.memberCount, { n: group.memberCount })}</span>
                    </div>
                  </th>
                  <NumberCells row={group} loading={statsLoading} />
                  {accountVisible ? <td /> : null}
                  <td className="px-3 py-1.5" />
                  <td className="w-10 px-1 py-1 align-middle text-right">
                    {canEdit ? <RowMenu label={`Thao tác với tổ ${group.name}`} items={teamMenuItems(group)} /> : null}
                  </td>
                </tr>
                {group.rows.map((row) => renderMemberRow(row, false, group.kind === 'management'))}
              </React.Fragment>
            ),
          )}
        </tbody>
      </table>
      {groups.length === 0 ? (
        <div className="px-3 py-10 text-center">
          {query ? (
            <>
              <p className="text-sm text-ds-text-secondary">{fillCopy(copy.searchEmpty, { q: query })}</p>
              <button type="button" onClick={() => onAction("clearSearch")} className="mt-3 text-sm text-ds-accent hover:underline underline-offset-2">
                {copy.clearSearch}
              </button>
            </>
          ) : (
            <>
              <p className="text-sm text-ds-text-secondary">{copy.noTeams}</p>
              {canEdit ? (
                <button type="button" onClick={() => onAction("addTeam")} className="mt-3 text-sm text-ds-accent hover:underline underline-offset-2">
                  {TOOLBAR.addTeam}
                </button>
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
