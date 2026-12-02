// Model thuần tìm các cảnh báo cấu hình của một bộ quy tắc KPI (design 7.3).
// declarationTypeCodeCounts: Map mã loại hình -> số tờ khai đang dùng mã đó.

function joinVietnameseList(items) {
  if (items.length <= 2) return items.join(" và ");
  return `${items.slice(0, -1).join(", ")} và ${items[items.length - 1]}`;
}

export function findRuleWarnings(rule, declarationTypeCodeCounts) {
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

  return warnings;
}
