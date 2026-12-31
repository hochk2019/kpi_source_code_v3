// Model thuần so sánh hai bộ quy tắc KPI (design 7.3 của spec kpi-reconcile-and-rules).
// Mỗi dòng kết quả: { path, label, before, after } — before/after là chuỗi đã định dạng
// sẵn để hiển thị (số dùng dấu phẩy thập phân, ngày dd/mm/yyyy). Thứ tự mã không tạo khác biệt.

import { exceptionDiff } from "./licenseException.js";

function formatNumber(value) {
  if (value == null || value === "") return "";
  return String(value).replace(".", ",");
}

function formatApplyFrom(value) {
  if (!value) return "Ngay";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return String(value);
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function formatCodes(codes) {
  return [...(codes || [])].sort().join(", ");
}

function formatTiers(tiers) {
  return (tiers || []).map((tier) => `${tier.from}–${tier.to}: ${formatNumber(tier.add)}`).join("; ");
}

function formatCodePoints(codePoints) {
  return [...(codePoints || [])]
    .sort((a, b) => String(a.code).localeCompare(String(b.code)))
    .map((entry) => `${entry.code}=${formatNumber(entry.points)}`)
    .join("; ");
}

function formatAgencies(agencies) {
  return (agencies || [])
    .map((entry) => `${[entry.agency, entry.taxCode].filter(Boolean).join(" · ")}: ${[...(entry.codes || [])].sort().join(", ")}`)
    .join("; ");
}

function formatEnabled(value) {
  if (value == null) return "";
  return value ? "Có" : "Không";
}

function pushIfChanged(out, path, label, beforeText, afterText) {
  if (beforeText !== afterText) {
    out.push({ path, label, before: beforeText, after: afterText });
  }
}

const CHANNEL_FIELDS = [
  ["enabled", "Phân luồng · Bật", formatEnabled],
  ["xanh", "Phân luồng · Luồng xanh", formatNumber],
  ["vang", "Phân luồng · Luồng vàng", formatNumber],
  ["do", "Phân luồng · Luồng đỏ", formatNumber],
];

function readChannelConfig(rule) {
  const raw = rule?.bonuses?.channel || {};
  return {
    enabled: raw.enabled ?? true,
    xanh: raw.xanh ?? 0,
    vang: raw.vang ?? 0,
    do: raw.do ?? 0,
  };
}

const GROUP_FIELDS = [
  ["codes", "Mã loại hình", formatCodes],
  ["base", "Điểm cơ bản", formatNumber],
  ["perItem", "Điểm mỗi mục hàng", formatNumber],
  ["tiers", "Bậc", formatTiers],
];

export function diffRuleSets(before, after) {
  const out = [];
  const a = before || {};
  const b = after || {};

  pushIfChanged(out, "name", "Tên", a.name || "", b.name || "");
  pushIfChanged(out, "description", "Ghi chú", a.description || "", b.description || "");
  pushIfChanged(out, "applyFrom", "Áp dụng từ ngày", formatApplyFrom(a.applyFrom), formatApplyFrom(b.applyFrom));

  const groupKeys = [];
  for (const key of Object.keys(a.groups || {})) groupKeys.push(key);
  for (const key of Object.keys(b.groups || {})) {
    if (!groupKeys.includes(key)) groupKeys.push(key);
  }
  for (const key of groupKeys) {
    const groupA = (a.groups || {})[key] || {};
    const groupB = (b.groups || {})[key] || {};
    const title = groupB.title || groupA.title || key;
    for (const [field, label, format] of GROUP_FIELDS) {
      pushIfChanged(
        out,
        `groups.${key}.${field}`,
        `${title} · ${label}`,
        format(groupA[field]),
        format(groupB[field]),
      );
    }
  }

  const licenseA = a.license || {};
  const licenseB = b.license || {};
  pushIfChanged(
    out,
    "license.defaultPoints",
    "Giấy phép · Điểm mặc định",
    formatNumber(licenseA.defaultPoints),
    formatNumber(licenseB.defaultPoints),
  );
  pushIfChanged(
    out,
    "license.exclude.codes",
    "Giấy phép · Mã loại trừ",
    formatCodes(licenseA.exclude?.codes),
    formatCodes(licenseB.exclude?.codes),
  );
  pushIfChanged(
    out,
    "license.codePoints",
    "Giấy phép · Điểm theo mã",
    formatCodePoints(licenseA.codePoints),
    formatCodePoints(licenseB.codePoints),
  );
  pushIfChanged(
    out,
    "license.exclude.agencies",
    "Giấy phép · Loại trừ theo đại lý",
    formatAgencies(licenseA.exclude?.agencies),
    formatAgencies(licenseB.exclude?.agencies),
  );

  pushIfChanged(out, "license.exceptions", "Ngoại lệ giấy phép", exceptionDiff(licenseA.exceptions), exceptionDiff(licenseB.exceptions));
  const coA = a.bonuses?.co || {};
  const coB = b.bonuses?.co || {};
  pushIfChanged(out, "bonuses.co.enabled", "Thưởng C/O · Bật", formatEnabled(coA.enabled), formatEnabled(coB.enabled));
  pushIfChanged(out, "bonuses.co.points", "Thưởng C/O · Mỗi tờ khai", formatNumber(coA.points), formatNumber(coB.points));
  pushIfChanged(out, "bonuses.co.perLine", "Thưởng C/O · Mỗi dòng", formatNumber(coA.perLine), formatNumber(coB.perLine));

  const channelA = readChannelConfig(a);
  const channelB = readChannelConfig(b);
  for (const [field, label, format] of CHANNEL_FIELDS) {
    pushIfChanged(
      out,
      `bonuses.channel.${field}`,
      label,
      format(channelA[field]),
      format(channelB[field]),
    );
  }

  return out;
}
