/**
 * Lịch áp dụng quy tắc KPI (spec kpi-date-effective-scoring, design mục 3).
 *
 * Một mốc (entry) là bản chụp bộ quy tắc đang áp dụng kèm ngày bắt đầu; mốc gốc có
 * `effectiveFrom: null` và phủ mọi ngày trước mốc có ngày đầu tiên. Đây là nơi duy nhất so ngày
 * của các mốc (T1): máy chủ (báo cáo, đối chiếu) và trình duyệt đều gọi các hàm này.
 * Hàm thuần: không đọc đồng hồ, không sửa đầu vào.
 */

const YMD_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Ngày thật dạng yyyy-mm-dd (2026-02-30 là sai).
 * @param {unknown} value
 * @returns {value is string}
 */
export function isYmd(value) {
  if (typeof value !== 'string') return false;
  const match = YMD_PATTERN.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/**
 * Ngày yyyy-mm-dd của `now` theo giờ Việt Nam (UTC+7, không có giờ mùa hè).
 * @param {Date} now
 * @returns {string} '' khi `now` không phải thời điểm hợp lệ
 */
export function vietnamYmd(now) {
  const time = now instanceof Date ? now.getTime() : Number.NaN;
  if (!Number.isFinite(time)) return '';
  return new Date(time + VIETNAM_OFFSET_MS).toISOString().slice(0, 10);
}

function isValidEntry(entry) {
  if (!entry || typeof entry !== 'object') return false;
  const { rules, effectiveFrom } = entry;
  if (!rules || typeof rules !== 'object' || Array.isArray(rules)) return false;
  return effectiveFrom === null || isYmd(effectiveFrom);
}

function savedAtTime(entry) {
  const time = Date.parse(typeof entry.savedAt === 'string' ? entry.savedAt : '');
  return Number.isFinite(time) ? time : Number.NEGATIVE_INFINITY;
}

function numericId(entry) {
  const value = Number(entry.id);
  return Number.isFinite(value) ? value : Number.NEGATIVE_INFINITY;
}

/** Mốc `candidate` thắng mốc `current` cùng ngày bắt đầu: lưu sau, rồi id lớn hơn. */
function wins(candidate, current) {
  const bySavedAt = savedAtTime(candidate) - savedAtTime(current);
  if (bySavedAt !== 0) return bySavedAt > 0;
  return numericId(candidate) > numericId(current);
}

function compareStart(a, b) {
  if (a.effectiveFrom === b.effectiveFrom) return 0;
  if (a.effectiveFrom === null) return -1;
  if (b.effectiveFrom === null) return 1;
  return a.effectiveFrom < b.effectiveFrom ? -1 : 1;
}

/**
 * Lịch hợp lệ: bỏ mốc thiếu quy tắc hoặc sai ngày, mỗi ngày bắt đầu (và mốc gốc) giữ một mốc,
 * sắp theo ngày bắt đầu, mốc gốc trước.
 * @param {unknown} input
 * @returns {Array<import('./ruleTimeline').RuleTimelineEntry>}
 */
export function normalizeRuleTimeline(input) {
  if (!Array.isArray(input)) return [];
  const byStart = new Map();
  for (const entry of input) {
    if (!isValidEntry(entry)) continue;
    const key = entry.effectiveFrom === null ? '' : entry.effectiveFrom;
    const current = byStart.get(key);
    if (!current || wins(entry, current)) {
      byStart.set(key, entry);
    }
  }
  return [...byStart.values()].sort(compareStart);
}

/**
 * Mốc áp dụng cho ngày `ymd` (R1.2): mốc có ngày bắt đầu muộn nhất mà không sau `ymd`; không có thì
 * mốc gốc; không có mốc gốc thì mốc sớm nhất; lịch rỗng hoặc ngày sai thì null.
 * @param {Array<import('./ruleTimeline').RuleTimelineEntry>} timeline lịch đã chuẩn hóa
 * @param {unknown} ymd
 */
export function resolveRuleEntry(timeline, ymd) {
  if (!isYmd(ymd) || !Array.isArray(timeline) || timeline.length === 0) return null;
  let dated = null;
  let baseline = null;
  let earliest = null;
  for (const entry of timeline) {
    if (entry.effectiveFrom === null) {
      baseline = entry;
      continue;
    }
    if (!earliest || entry.effectiveFrom < earliest.effectiveFrom) earliest = entry;
    if (entry.effectiveFrom <= ymd && (!dated || entry.effectiveFrom > dated.effectiveFrom)) {
      dated = entry;
    }
  }
  return dated ?? baseline ?? earliest;
}

/**
 * Quy tắc của ngày `ymd`, hoặc `fallbackRule` khi không có mốc.
 * @template F
 * @param {Array<import('./ruleTimeline').RuleTimelineEntry>} timeline
 * @param {unknown} ymd
 * @param {F} fallbackRule
 */
export function resolveRuleForDate(timeline, ymd, fallbackRule) {
  const entry = resolveRuleEntry(timeline, ymd);
  return entry ? rulesWithLaterCodes(timeline, entry) : fallbackRule;
}

const laterCodesCache = new WeakMap();

function startOf(entry) {
  return entry.effectiveFrom === null ? '' : entry.effectiveFrom;
}

function normalizedCode(value) {
  return value == null ? '' : String(value).trim().toUpperCase();
}

function groupCodesOf(rules) {
  const codes = new Set();
  for (const group of Object.values(rules?.groups || {})) {
    for (const code of Array.isArray(group?.codes) ? group.codes : []) {
      const normalized = normalizedCode(code);
      if (normalized) codes.add(normalized);
    }
  }
  return codes;
}

/**
 * Bộ quy tắc của mốc `entry` cộng thêm các mã loại hình mà mọi mốc từ `entry` trở về trước chưa từng
 * biết nhưng một mốc sau đã xếp vào nhóm (spec unknown-type-codes R3, design mục 2): mỗi mã lấy nhóm
 * của mốc sau sớm nhất có mã đó. Mã một mốc cũ đã biết rồi bị bỏ thì không được thêm (R3.2).
 * Không có mã nào được thêm thì trả lại chính `entry.rules`.
 * @param {Array<import('./ruleTimeline').RuleTimelineEntry>} timeline
 * @param {import('./ruleTimeline').RuleTimelineEntry} entry
 */
export function rulesWithLaterCodes(timeline, entry) {
  if (!entry || !Array.isArray(timeline)) return entry?.rules;
  let byEntry = laterCodesCache.get(timeline);
  if (!byEntry) {
    byEntry = new WeakMap();
    laterCodesCache.set(timeline, byEntry);
  }
  if (byEntry.has(entry)) return byEntry.get(entry);

  const from = startOf(entry);
  const known = new Set();
  for (const item of timeline) {
    if (item === entry || startOf(item) <= from) {
      for (const code of groupCodesOf(item.rules)) known.add(code);
    }
  }
  const later = timeline.filter((item) => item !== entry && startOf(item) > from).sort(compareStart);

  const added = {};
  for (const item of later) {
    for (const [groupKey, group] of Object.entries(item.rules?.groups || {})) {
      const taken = [];
      for (const code of Array.isArray(group?.codes) ? group.codes : []) {
        const normalized = normalizedCode(code);
        if (!normalized || known.has(normalized)) continue;
        known.add(normalized);
        taken.push(code);
      }
      if (taken.length) added[`later:${item.effectiveFrom}:${groupKey}`] = { ...group, codes: taken };
    }
  }

  const result = Object.keys(added).length
    ? { ...entry.rules, groups: { ...(entry.rules?.groups || {}), ...added } }
    : entry.rules;
  byEntry.set(entry, result);
  return result;
}

/**
 * Id các mốc bị thay khi lưu từ ngày `effectiveFrom` (R1.3, T2): mọi mốc có ngày bắt đầu từ ngày đó
 * trở đi. Mốc gốc không bao giờ bị thay.
 * @param {Array<import('./ruleTimeline').RuleTimelineEntry>} timeline
 * @param {unknown} effectiveFrom
 * @returns {string[]}
 */
export function planSupersede(timeline, effectiveFrom) {
  if (!isYmd(effectiveFrom) || !Array.isArray(timeline)) return [];
  return timeline
    .filter((entry) => entry.effectiveFrom !== null && entry.effectiveFrom >= effectiveFrom)
    .map((entry) => String(entry.id));
}

/**
 * Lịch sau khi lưu `entry` (xem trước phía trình duyệt): bỏ các mốc bị thay, thêm mốc mới.
 * @param {Array<import('./ruleTimeline').RuleTimelineEntry>} timeline
 * @param {import('./ruleTimeline').RuleTimelineEntry} entry
 */
export function applyPlannedEntry(timeline, entry) {
  const superseded = new Set(planSupersede(timeline, entry?.effectiveFrom));
  const kept = (Array.isArray(timeline) ? timeline : []).filter((item) => !superseded.has(String(item.id)));
  return normalizeRuleTimeline([...kept, entry]);
}

/**
 * Khóa đổi mỗi khi lịch đổi (bộ đệm báo cáo tháng): id các mốc theo thứ tự lịch.
 * @param {Array<import('./ruleTimeline').RuleTimelineEntry>} timeline
 */
export function ruleTimelineKey(timeline) {
  if (!Array.isArray(timeline)) return '';
  return timeline.map((entry) => String(entry.id)).join(',');
}

function dayBefore(ymd) {
  const [year, month, day] = ymd.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day) - DAY_MS).toISOString().slice(0, 10);
}

/**
 * Các khoảng hiệu lực để hiển thị: `to` là ngày trước mốc kế tiếp, null cho mốc cuối.
 * @param {Array<import('./ruleTimeline').RuleTimelineEntry>} timeline lịch đã chuẩn hóa
 */
export function timelinePeriods(timeline) {
  if (!Array.isArray(timeline)) return [];
  return timeline.map((entry, index) => {
    const next = timeline[index + 1];
    return {
      from: entry.effectiveFrom,
      to: next && next.effectiveFrom !== null ? dayBefore(next.effectiveFrom) : null,
      entry,
    };
  });
}
