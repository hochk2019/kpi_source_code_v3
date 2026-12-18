// Model thuần của trang Tổ đội (design 6.9). Không React, không đồng hồ: ngày tháng đi vào qua
// tham số. Số liệu tháng lấy theo khóa normalizeName của tên nhân viên/tên tổ.

import { normalizeName } from "@/lib/storeCoreHelpers.js";
import { formatDisplayDate } from "../../../../packages/domain/src/format.js";
import { periodsOfMember } from "../../../../packages/domain/src/teamTimeline.js";

const pad = (n) => String(n).padStart(2, "0");

/**
 * Khoảng ngày của tháng này (01 tới hôm nay) và tháng trước (trọn tháng) cho một ngày yyyy-mm-dd.
 */
export function monthRanges(today) {
  const [year, month] = String(today).split("-").map(Number);
  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  const lastDay = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
  const currentLastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    // Khớp kỳ "Tháng này" của trang Báo cáo (01 → cuối tháng) để dùng chung cache read-model.
    current: { from: `${year}-${pad(month)}-01`, to: `${year}-${pad(month)}-${pad(currentLastDay)}`, month },
    previous: { from: `${prevYear}-${pad(prevMonth)}-01`, to: `${prevYear}-${pad(prevMonth)}-${pad(lastDay)}`, month: prevMonth },
  };
}

/** Nhãn "Vào tổ từ" của một giai đoạn: không có mốc bắt đầu thì là "Từ đầu". */
export function joinedLabel(period) {
  return period?.from ? formatDisplayDate(period.from) : "Từ đầu";
}

const statOf = (stats, key) => {
  if (!stats) return { decls: null, kpi: null };
  const hit = stats.byStaff?.[key];
  return { decls: hit?.decls ?? 0, kpi: hit?.kpi ?? 0 };
};

const matchesQuery = (query, member) => {
  if (!query) return true;
  if (normalizeName(member.name).includes(query)) return true;
  return (member.aliases ?? []).some((alias) => normalizeName(alias).includes(query));
};

const byName = (a, b) => String(a.name).localeCompare(String(b.name), "vi");

const teamNameOf = (roster, teamId) => {
  const all = [...(roster.teams ?? []), ...(roster.formerTeams ?? [])];
  return all.find((team) => team.id === teamId)?.name ?? "";
};

/**
 * Các nhóm dòng của bảng Tổ đội (design 6.2/6.9). Số của đầu tổ là tổng của tổ trong báo cáo
 * (không phải cộng các dòng con), vì người chuyển tổ giữa tháng tính cho tổ của thời điểm đó.
 */
export function buildRosterGroups({ roster, mstByMember, stats, prevStats, accountByMember, query, showDeparted }) {
  const q = normalizeName(query ?? "");
  const groups = [];

  for (const team of roster.teams ?? []) {
    const members = [...(team.members ?? [])].sort(byName);
    const rows = members.filter((member) => matchesQuery(q, member));
    if (q && rows.length === 0) continue;

    const teamKey = normalizeName(team.name);
    const teamStats = stats ? (stats.byTeam?.[teamKey] ?? { decls: 0, kpi: 0 }) : null;
    const teamPrev = prevStats ? (prevStats.byTeam?.[teamKey] ?? { decls: 0, kpi: 0 }) : null;
    const lead = team.leadMemberId ? members.find((member) => member.id === team.leadMemberId) : null;

    groups.push({
      teamId: team.id,
      name: team.name,
      kind: team.kind ?? 'team',
      leadName: lead?.name ?? null,
      memberCount: members.length,
      mst: members.reduce((sum, member) => sum + (mstByMember?.[member.id] ?? 0), 0),
      decls: teamStats ? teamStats.decls ?? 0 : null,
      kpi: teamStats ? teamStats.kpi ?? 0 : null,
      prevDecls: teamPrev ? teamPrev.decls ?? 0 : null,
      prevKpi: teamPrev ? teamPrev.kpi ?? 0 : null,
      rows: rows.map((member) => {
        const periods = periodsOfMember(roster, member.id);
        const current = periods[periods.length - 1] ?? { from: null, to: null };
        const staffStats = statOf(stats, normalizeName(member.name));
        const staffPrev = statOf(prevStats, normalizeName(member.name));
        const row = {
          id: member.id,
          name: member.name,
          aliases: member.aliases ?? [],
          notes: member.notes ?? "",
          isLead: team.leadMemberId === member.id,
          joined: joinedLabel(current),
          mst: mstByMember?.[member.id] ?? 0,
          decls: staffStats.decls,
          kpi: staffStats.kpi,
          prevDecls: staffPrev.decls,
          prevKpi: staffPrev.kpi,
        };
        if (accountByMember) row.account = accountByMember[member.id] ?? "";
        return row;
      }),
    });
  }

  if (showDeparted) {
    const left = [...(roster.departed ?? [])].sort(byName).filter((member) => matchesQuery(q, member));
    if (left.length > 0) {
      groups.push({
        departed: true,
        rows: left.map((member) => {
          const staffStats = statOf(stats, normalizeName(member.name));
          const staffPrev = statOf(prevStats, normalizeName(member.name));
          return {
            id: member.id,
            name: member.name,
            aliases: member.aliases ?? [],
            leftOn: formatDisplayDate(member.leftOn),
            lastTeam: teamNameOf(roster, member.lastTeamId),
            mst: mstByMember?.[member.id] ?? 0,
            decls: staffStats.decls,
            kpi: staffStats.kpi,
            prevDecls: staffPrev.decls,
            prevKpi: staffPrev.kpi,
          };
        }),
      });
    }
  }

  return groups;
}

/** Tổng cộng của các nhóm tổ cho dải số đầu trang; một trường null khi tháng đó tải lỗi. */
export function stripNumbers(groups) {
  const totals = { memberCount: 0, managerCount: 0, mst: 0, decls: 0, kpi: 0, prevDecls: 0, prevKpi: 0 };
  const broken = { decls: false, kpi: false, prevDecls: false, prevKpi: false };
  for (const group of groups) {
    if (group.departed) continue;
    if (group.kind === 'management') {
      totals.managerCount += group.memberCount ?? 0;
    } else {
      totals.memberCount += group.memberCount ?? 0;
    }
    totals.mst += group.mst ?? 0;
    for (const key of Object.keys(broken)) {
      if (group[key] === null || group[key] === undefined) broken[key] = true;
      else totals[key] += group[key];
    }
  }
  for (const key of Object.keys(broken)) if (broken[key]) totals[key] = null;
  return totals;
}

/** Bản đồ normalizeName(tên tổ) → tên trưởng tổ, cho báo cáo "Theo tổ đội" (design 6.9). */
export function leadNamesByTeam(roster) {
  const leads = {};
  for (const team of roster.teams ?? []) {
    if (!team.leadMemberId) continue;
    const lead = (team.members ?? []).find((member) => member.id === team.leadMemberId);
    if (lead) leads[normalizeName(team.name)] = lead.name;
  }
  return leads;
}

const shiftDay = (ymd, days) => {
  const [year, month, day] = String(ymd).split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
};

/**
 * Các ngày của một nhân viên mà quản trị viên được sửa (design 5.2 spec team-roster-manager-dates).
 * Đầu vào là periods dạng client `[{teamId, team, from, to}]` cũ nhất trước; đầu ra
 * `[{kind, date, team, fromTeam}]` xếp theo ngày: mỗi giai đoạn có mốc bắt đầu cho start/move/return,
 * mỗi giai đoạn kết thúc rồi hở một khoảng (hoặc kết thúc vì nghỉ việc) cho leave ở ngày sau `to`.
 */
export function correctableDates(periods, leftOn) {
  const list = periods ?? [];
  const out = [];
  list.forEach((period, index) => {
    const previous = list[index - 1] ?? null;
    const next = list[index + 1] ?? null;
    if (period.from) {
      let kind = "start";
      let fromTeam = "";
      if (previous) {
        kind = previous.to && previous.to === shiftDay(period.from, -1) ? "move" : "return";
        fromTeam = previous.team ?? "";
      }
      out.push({ kind, date: period.from, team: period.team ?? "", fromTeam });
    }
    const endsInGap = Boolean(period.to && next && next.from && next.from !== shiftDay(period.to, 1));
    const endsAtLeftOn = Boolean(period.to && !next && leftOn);
    if (endsInGap || endsAtLeftOn) {
      out.push({ kind: "leave", date: shiftDay(period.to, 1), team: period.team ?? "", fromTeam: "" });
    }
  });
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
