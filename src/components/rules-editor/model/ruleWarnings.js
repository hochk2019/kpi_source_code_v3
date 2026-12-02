// Model thuần tìm các cảnh báo cấu hình của một bộ quy tắc KPI (design 7.3 + R8.4).
// declarationTypeCodeCounts: Map mã loại hình -> số tờ khai đang dùng mã đó.
// systemAgencyKeys: Set tên đại lý hệ thống biết (đã chuẩn hóa bằng normalizeAgencyKey);
// không truyền thì không cảnh báo agency_unknown (tương thích D1).

import { normalizeAgencyKey } from "../../../../packages/domain/src/licenseSummary.js";

function joinVietnameseList(items) {
  if (items.length <= 2) return items.join(" và ");
  return `${items.slice(0, -1).join(", ")} và ${items[items.length - 1]}`;
}

export function findRuleWarnings(rule, declarationTypeCodeCounts, systemAgencyKeys) {
  const warnings = [];
  const groups = Object.values(rule?.groups || {});

  const groupsOfCode = new Map();
  for (const group of groups) {
    for (const code of new Set(group.codes || [])) {
      if (!groupsOfCode.has(code)) groupsOfCode.set(code, []);
      const titles = groupsOfCode.get(code);
      const title = group.title || group.key;
      if (!titles.includes(title)) titles.push(title);
    }
  }
  for (const [code, titles] of groupsOfCode) {
    if (titles.length > 1) {
      warnings.push({
        kind: "code_in_two_groups",
        message: `Mã loại hình ${code} nằm ở cả ${joinVietnameseList(titles)}.`,
      });
    }
  }

  for (const group of groups) {
    if ((group.tiers || []).length > 0 && (Number(group.perItem) || 0) !== 0) {
      warnings.push({
        kind: "tiers_ignored",
        message: `${group.title || group.key} có bậc cộng điểm nhưng "Mỗi mục hàng" khác 0 — bậc sẽ bị bỏ qua.`,
      });
    }
  }

  const groupedCodes = new Set(groupsOfCode.keys());
  for (const [code, count] of declarationTypeCodeCounts || new Map()) {
    if (!groupedCodes.has(code)) {
      warnings.push({
        kind: "code_without_group",
        message: `Mã loại hình ${code} có trong ${count} tờ khai nhưng chưa thuộc nhóm nào (0 điểm).`,
      });
    }
  }

  const license = rule?.license || {};
  const excludedCodes = new Set(license.exclude?.codes || []);
  for (const entry of license.codePoints || []) {
    if (excludedCodes.has(entry.code)) {
      warnings.push({
        kind: "excluded_and_scored",
        message: `Mã giấy phép ${entry.code} vừa bị loại trừ vừa có điểm riêng; mã này sẽ không được tính điểm.`,
      });
    }
  }

  for (const agencyEntry of license.exclude?.agencies || []) {
    if (!agencyEntry.codes || agencyEntry.codes.length === 0) {
      warnings.push({
        kind: "agency_without_codes",
        message: `Đại lý ${agencyEntry.agency} chưa có mã giấy phép loại trừ nào.`,
      });
    }
  }

  // R8.4: tên đại lý trong danh sách loại trừ không khớp đại lý nào hệ thống biết.
  if (systemAgencyKeys) {
    for (const agencyEntry of license.exclude?.agencies || []) {
      const name = String(agencyEntry?.agency || "").trim();
      if (!name || systemAgencyKeys.has(normalizeAgencyKey(name))) continue;
      warnings.push({
        kind: "agency_unknown",
        message: `Đại lý ${name} chưa khớp đại lý nào trong hệ thống. Kiểm tra lại tên ở Gán MST và Đại lý.`,
      });
    }
  }

  return warnings;
}
