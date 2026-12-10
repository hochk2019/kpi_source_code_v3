// Pure helpers cho view "Điểm cộng trừ" trong Báo cáo KPI
// (spec ui-refresh-2026 task 2.9a). Không import React, không mutate input.

import { normalizeName } from "@/lib/store.js";
import { writeQueryParam } from "@/components/reporting/reportViews.js";

export const ADJUSTMENT_TABLE_SORT_KEYS = [
  "dateRaw",
  "staffName",
  "teamName",
  "reason",
  "points",
  "status",
  "approver",
];
export const DEFAULT_ADJUSTMENTS_SORT = { key: "dateRaw", direction: "desc" };
export const ADJUSTMENT_STATUS_OPTIONS = [
  { value: "all", label: "Tất cả trạng thái" },
  { value: "pending", label: "Chờ duyệt" },
  { value: "approved", label: "Đã duyệt" },
  { value: "rejected", label: "Đã từ chối" },
];

const ADJUSTMENT_STATUS_VALUES = new Set(["pending", "approved", "rejected"]);

function text(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function firstText(...values) {
  for (const value of values) {
    const normalized = text(value);
    if (normalized) return normalized;
  }
  return "";
}

function finiteNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function roundPoints(value) {
  return Math.round(value * 10000) / 10000;
}

function normalizeSearchText(value) {
  // normalizeName của repo bỏ dấu thanh nhưng không đổi đ/Đ; search tiếng Việt
  // không dấu cần cả hai biến đổi.
  return normalizeName(value).replace(/[đĐ]/g, "d");
}

function pad2(value) {
  return String(value).padStart(2, "0");
}

function formatLocalDate(timestamp) {
  const date = new Date(timestamp);
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()}`;
}

function resolveDate(createdAtValue, monthValue) {
  const createdAt = text(createdAtValue);
  if (createdAt) {
    const dateOnly = createdAt.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (dateOnly) {
      const year = Number(dateOnly[1]);
      const month = Number(dateOnly[2]);
      const day = Number(dateOnly[3]);
      return {
        date: `${pad2(day)}/${pad2(month)}/${year}`,
        dateRaw: Date.UTC(year, month - 1, day),
      };
    }

    const timestamp = Date.parse(createdAt);
    if (Number.isFinite(timestamp)) {
      return {
        date: formatLocalDate(timestamp),
        dateRaw: timestamp,
      };
    }
  }

  const month = text(monthValue);
  const monthOnly = month.match(/^(\d{4})-(\d{2})$/);
  if (monthOnly) {
    const year = Number(monthOnly[1]);
    const monthNumber = Number(monthOnly[2]);
    if (monthNumber >= 1 && monthNumber <= 12) {
      return {
        date: `${pad2(monthNumber)}/${year}`,
        dateRaw: Date.UTC(year, monthNumber - 1, 1),
      };
    }
  }

  return { date: "", dateRaw: null };
}

function normalizeStatus(value) {
  const status = text(value).toLowerCase();
  return status === "approved" || status === "rejected" ? status : "pending";
}

function resolveApprover(item, status) {
  if (status === "rejected") {
    return firstText(
      item?.rejectedBy,
      item?.rejected_by,
      item?.reviewedBy,
      item?.reviewed_by,
      item?.approvedBy,
      item?.approved_by,
    );
  }

  return firstText(
    item?.approvedBy,
    item?.approved_by,
    item?.reviewedBy,
    item?.reviewed_by,
  );
}

// Normalize một adjustment của read model thành row phẳng cho bảng.
// `date` là text hiển thị; `dateRaw` là timestamp/number để sortRows so sánh đúng theo ngày.
export function buildAdjustmentRows(list) {
  const safeList = Array.isArray(list) ? list : [];

  return safeList
    .filter((item) => item && typeof item === "object")
    .map((item, index) => {
      const status = normalizeStatus(item.status);
      const month = text(item.month ?? item.period);
      const { date, dateRaw } = resolveDate(item.createdAt ?? item.created_at, month);
      const categoryLabel = firstText(item.categoryLabel, item.category_label, item.label, item.category);
      const staffName = firstText(item.staffName, item.staff_name, item.staff, item.nhan_vien);
      const teamName = firstText(item.teamName, item.team_name, item.team);

      return {
        id: firstText(item.id) || `adjustment-${index + 1}`,
        date,
        dateRaw,
        staffName,
        teamName,
        reason: firstText(item.note, item.reason, item.description, categoryLabel),
        points: finiteNumber(item.totalPoints ?? item.total_points ?? item.points ?? item.kpi),
        status,
        approver: resolveApprover(item, status),
        categoryLabel,
        companyName: firstText(item.companyName, item.company_name, item.company, item.cong_ty),
      };
    });
}

function matchesQuery(row, query) {
  const needle = normalizeSearchText(query);
  if (!needle) return true;

  return [row?.staffName, row?.reason, row?.companyName, row?.categoryLabel]
    .some((candidate) => normalizeSearchText(candidate).includes(needle));
}

function matchesStatus(row, status) {
  const normalizedStatus = text(status).toLowerCase();
  if (!normalizedStatus || normalizedStatus === "all") return true;
  return row?.status === normalizedStatus;
}

function matchesTeam(row, team) {
  const rawTeam = text(team);
  if (!rawTeam || rawTeam === "all") return true;
  const rowTeam = text(row?.teamName);
  return rowTeam === rawTeam || normalizeSearchText(rowTeam) === normalizeSearchText(rawTeam);
}

// Lọc trên rows đã normalize. Search không dấu, case-insensitive trên đúng
// các trường người dùng hiểu là nội dung phiếu: nhân viên/lý do/công ty/hạng mục.
export function filterAdjustmentRows(rows, { query = "", status = "all", team = "all" } = {}) {
  const safeRows = Array.isArray(rows) ? rows : [];
  return safeRows.filter((row) => (
    matchesQuery(row, query) && matchesStatus(row, status) && matchesTeam(row, team)
  ));
}

// Strip tính từ toàn bộ rows của kỳ (không theo filter). totalNegative là trị
// tuyệt đối của tổng điểm âm approved; UI tự thêm dấu − khi hiển thị.
export function buildAdjustmentStrip(rows) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const totals = safeRows.reduce(
    (sum, row) => {
      const points = finiteNumber(row?.points);
      if (row?.status === "approved") {
        sum.approvedCount += 1;
        if (points > 0) sum.totalPositive += points;
        if (points < 0) sum.totalNegative += Math.abs(points);
      } else if (row?.status === "pending") {
        sum.pendingCount += 1;
      }
      return sum;
    },
    { totalPositive: 0, totalNegative: 0, approvedCount: 0, pendingCount: 0 },
  );

  return {
    totalPositive: roundPoints(totals.totalPositive),
    totalNegative: roundPoints(totals.totalNegative),
    approvedCount: totals.approvedCount,
    pendingCount: totals.pendingCount,
  };
}

function normalizeSort(sort) {
  if (
    sort &&
    ADJUSTMENT_TABLE_SORT_KEYS.includes(sort.key) &&
    (sort.direction === "asc" || sort.direction === "desc")
  ) {
    return { key: sort.key, direction: sort.direction };
  }
  return { ...DEFAULT_ADJUSTMENTS_SORT };
}

function parseSortParam(raw) {
  if (typeof raw === "string" && raw.includes(":")) {
    const [key, direction] = raw.split(":");
    return normalizeSort({ key, direction });
  }
  return { ...DEFAULT_ADJUSTMENTS_SORT };
}

function serializeSort(sort) {
  const normalized = normalizeSort(sort);
  if (
    normalized.key === DEFAULT_ADJUSTMENTS_SORT.key &&
    normalized.direction === DEFAULT_ADJUSTMENTS_SORT.direction
  ) {
    return null;
  }
  return `${normalized.key}:${normalized.direction}`;
}

function parseStatusParam(raw) {
  const status = text(raw).toLowerCase();
  return ADJUSTMENT_STATUS_VALUES.has(status) ? status : "all";
}

function serializeStatus(value) {
  const status = parseStatusParam(value);
  return status === "all" ? null : status;
}

function serializeTextParam(value, fallback = "") {
  const normalized = text(value);
  return normalized === fallback ? null : normalized;
}

// Đọc trạng thái filter/sort của view adjustments từ query string hiện tại.
// Tên param giữ pattern 2.7/2.8: q/status/team/sort, scope theo view=adjustments.
export function parseAdjustmentsParams(search) {
  const params = new URLSearchParams(typeof search === "string" ? search.replace(/^\?/, "") : "");
  return {
    query: text(params.get("q")),
    status: parseStatusParam(params.get("status")),
    team: text(params.get("team")) || "all",
    sort: parseSortParam(params.get("sort")),
    errBy: text(params.get("errBy")) === "team" ? "team" : "staff",
  };
}

// Ghi trạng thái adjustments lên query string, giữ mọi param khác. Giá trị mặc
// định được xoá để URL sạch (sort mặc định: ngày mới nhất trước).
export function writeAdjustmentsParams(search, state = {}) {
  const sort = normalizeSort(state.sort);
  let next = writeQueryParam(search, "q", serializeTextParam(state.query));
  next = writeQueryParam(next, "status", serializeStatus(state.status));
  next = writeQueryParam(next, "team", serializeTextParam(state.team, "all"));
  next = writeQueryParam(next, "sort", serializeSort(sort));
  next = writeQueryParam(next, "errBy", serializeTextParam(state.errBy, "staff"));
  return next;
}
