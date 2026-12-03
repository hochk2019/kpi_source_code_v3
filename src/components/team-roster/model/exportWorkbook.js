// Dựng các dòng của file Excel trang Tổ đội (design 6.7). Thuần: component gọi loadXlsx, đưa
// roster và mstRows vào; module này không đọc store, không đồng hồ.

import { normalizeStr, normalizeName } from "@/lib/storeCoreHelpers.js";
import { formatDisplayDate } from "../../../../packages/domain/src/format.js";
import { mapMemberNamesToTeams } from "../../../../packages/domain/src/reportingLegacySupport.js";
import { periodsOfMember } from "../../../../packages/domain/src/teamTimeline.js";
import { joinedLabel } from "./rosterView.js";

const MEMBER_COLUMNS = { "Tổ đội": "", "Nhân viên": "", "Tên gọi khác": "", "Trưởng tổ": "", "Vào tổ từ": "", "Ghi chú": "" };
const COMPANY_COLUMNS = { "Tổ đội": "", MST: "", "Công ty": "", "Người phụ trách Nhập": "", "Người phụ trách Xuất": "", "Áp dụng từ ngày": "" };

const dayOrEmpty = (ymd) => (ymd ? formatDisplayDate(ymd) : "");

/** Sheet Thanh_vien: một dòng mỗi nhân viên đang làm; tổ trống giữ một dòng giữ chỗ. */
export function buildMemberRows(roster) {
  const rows = [];
  for (const team of roster.teams ?? []) {
    const members = team.members ?? [];
    if (!members.length) {
      rows.push({ ...MEMBER_COLUMNS, "Tổ đội": team.name });
      continue;
    }
    for (const member of members) {
      const periods = periodsOfMember(roster, member.id);
      const current = periods[periods.length - 1] ?? { from: null };
      rows.push({
        "Tổ đội": team.name,
        "Nhân viên": member.name,
        "Tên gọi khác": (member.aliases ?? []).join(", "),
        "Trưởng tổ": team.leadMemberId === member.id ? "x" : "",
        "Vào tổ từ": joinedLabel(current),
        "Ghi chú": member.notes ?? "",
      });
    }
  }
  return rows.length ? rows : [{ ...MEMBER_COLUMNS }];
}

/** Sheet Da_nghi: một dòng mỗi người đã nghỉ. */
export function buildDepartedRows(roster) {
  const teamNameOf = (teamId) => {
    const all = [...(roster.teams ?? []), ...(roster.formerTeams ?? [])];
    return all.find((team) => team.id === teamId)?.name ?? "";
  };
  return (roster.departed ?? []).map((member) => ({
    "Nhân viên": member.name,
    "Tổ cuối": teamNameOf(member.lastTeamId),
    "Nghỉ từ ngày": dayOrEmpty(member.leftOn),
  }));
}

/** Sheet Lich_su_to: một dòng mỗi giai đoạn tổ của mọi người, cả đã nghỉ; mốc mở để trống. */
export function buildHistoryRows(roster) {
  const rows = [];
  const members = [];
  for (const team of roster.teams ?? []) {
    for (const member of team.members ?? []) members.push(member);
  }
  for (const member of roster.departed ?? []) members.push(member);
  for (const member of members) {
    for (const period of periodsOfMember(roster, member.id)) {
      rows.push({
        "Nhân viên": member.name,
        "Tổ": period.team,
        "Từ ngày": dayOrEmpty(period.from),
        "Đến ngày": dayOrEmpty(period.to),
      });
    }
  }
  return rows;
}

/** Sheet Cong_ty: logic của handleExportExcel hôm nay — khớp theo row.team, rồi tên/alias người phụ trách. */
export function buildCompanyRows({ roster, mstRows }) {
  const memberTeamMap = mapMemberNamesToTeams(roster);
  const resolveTeamForRow = (row) => {
    if (!row) return "";
    const direct = normalizeStr(row.team);
    if (direct) return direct;
    const importKey = normalizeName(row.person_import);
    if (importKey && memberTeamMap.has(importKey)) return memberTeamMap.get(importKey)?.team || "";
    const exportKey = normalizeName(row.person_export);
    if (exportKey && memberTeamMap.has(exportKey)) return memberTeamMap.get(exportKey)?.team || "";
    return "";
  };

  const rows = [];
  for (const team of roster.teams ?? []) {
    const teamName = normalizeStr(team?.name) || "";
    const teamKey = normalizeName(teamName);
    const rowsForTeam = (mstRows ?? [])
      .filter((row) => normalizeName(resolveTeamForRow(row)) === teamKey)
      .map((row) => ({
        "Tổ đội": teamName,
        MST: row?.mst ? normalizeStr(row.mst) : "",
        "Công ty": row?.company ? normalizeStr(row.company) : "",
        "Người phụ trách Nhập": row?.person_import ? normalizeStr(row.person_import) : "",
        "Người phụ trách Xuất": row?.person_export ? normalizeStr(row.person_export) : "",
        "Áp dụng từ ngày": row?.effective_from ? normalizeStr(row.effective_from) : "",
      }))
      .sort((a, b) => {
        const cmpCompany = a["Công ty"].localeCompare(b["Công ty"], "vi", { sensitivity: "base" });
        if (cmpCompany !== 0) return cmpCompany;
        return a.MST.localeCompare(b.MST);
      });
    if (!rowsForTeam.length) rowsForTeam.push({ ...COMPANY_COLUMNS, "Tổ đội": teamName });
    rows.push(...rowsForTeam);
  }
  return rows.length ? rows : [{ ...COMPANY_COLUMNS }];
}
