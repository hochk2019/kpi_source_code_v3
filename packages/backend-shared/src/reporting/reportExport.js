import ExcelJS from 'exceljs';

import { Buffer } from 'node:buffer';

import { applyWorkbookWatermark } from './reportWatermark.js';

import {
  cloneAdjustmentTotals,
  toAdjustmentTotalsArray,
} from '../../../../shared/kpiAdjustments.js';

import { computeLicenseSnapshot } from '../../../../shared/licenseSummary.js';

import { buildDailySeries, countLicensedDecls } from '../../../../shared/reportDaily.js';



// In-memory cache for generated report buffers. Reduces latency for repeated
// requests (e.g., user re-downloading the same report within 5 minutes).
// Eviction: TTL-based (5 min) + entry count cap (20) + byte size cap (100 MB).
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 phút

const MAX_CACHE_ENTRIES = 20;
const MAX_CACHE_BYTE_SIZE = 100 * 1024 * 1024; // 100 MB



const HEADER_LAST_COLUMN = 'M';

const HEADER_START_ROW = 1;



const reportCache = new Map();



const BRAND_PRIMARY = 'FF2563EB';

const BRAND_PRIMARY_DARK = 'FF1E3A8A';

const BRAND_PRIMARY_LIGHT = 'FFEFF6FF';

const BRAND_BORDER = 'FFA5B4FC';

const BRAND_TEXT_MUTED = 'FF334155';



function normalizeCacheValue(value) {

  if (value === null || value === undefined) {

    return null;

  }

  if (Array.isArray(value)) {

    return value.map((item) => normalizeCacheValue(item));

  }

  if (typeof value === 'object') {

    const normalized = {};

    const keys = Object.keys(value).sort();

    for (const key of keys) {

      normalized[key] = normalizeCacheValue(value[key]);

    }

    return normalized;

  }

  if (typeof value === 'number' && Number.isFinite(value)) {

    return Number(value);

  }

  if (typeof value === 'boolean') {

    return value;

  }

  return value.toString();

}



function buildCacheKey(kind, payload) {

  const normalizedPayload = normalizeCacheValue(payload || {});

  return JSON.stringify({ kind, payload: normalizedPayload });

}



function purgeExpiredEntries(now = Date.now()) {

  for (const [key, entry] of reportCache.entries()) {

    if (now - entry.timestamp > CACHE_TTL_MS) {

      reportCache.delete(key);

    }

  }

}



function rememberCacheEntry(key, result, timestamp) {

  if (!result || !Buffer.isBuffer(result.buffer) || !result.filename) {

    return;

  }

  if (reportCache.size >= MAX_CACHE_ENTRIES) {

    const oldestKey = reportCache.keys().next().value;

    if (oldestKey) {

      reportCache.delete(oldestKey);

    }

  }

  const newBuffer = Buffer.from(result.buffer);

  let totalBytes = newBuffer.length;

  for (const [, entry] of reportCache) {

    totalBytes += entry.buffer.length;

  }

  while (totalBytes > MAX_CACHE_BYTE_SIZE && reportCache.size > 0) {

    const oldestKey = reportCache.keys().next().value;

    if (!oldestKey) break;

    const removed = reportCache.get(oldestKey);

    totalBytes -= removed?.buffer?.length ?? 0;

    reportCache.delete(oldestKey);

  }

  reportCache.set(key, {

    buffer: newBuffer,

    filename: result.filename,

    signature: result.signature || null,

    timestamp,

  });

}



function readCacheEntry(key, now = Date.now()) {

  const entry = reportCache.get(key);

  if (!entry) {

    return null;

  }

  if (now - entry.timestamp > CACHE_TTL_MS) {

    reportCache.delete(key);

    return null;

  }

  return {

    buffer: Buffer.from(entry.buffer),

    filename: entry.filename,

    signature: entry.signature || null,

  };

}



export function clearReportCache() {

  reportCache.clear();

}



function normalizeStr(value) {

  return (value ?? '')

    .toString()

    .replace(/\s+/g, ' ')

    .trim();

}



export function slugify(value, fallback = 'bao-cao') {

  const normalized = normalizeStr(value)

    .normalize('NFD')

    .replace(/[\u0300-\u036f]/g, '')

    .replace(/đ/g, 'd')

    .replace(/Đ/g, 'D')

    .replace(/[^a-zA-Z0-9-]+/g, '-')

    .replace(/-{2,}/g, '-')

    .replace(/^-|-$/g, '')

    .toLowerCase();

  return normalized || fallback;

}



const DEFAULT_COLUMN_VISIBILITY = Object.freeze({

  items: true,

  licenses: true,

  co: true,

  coLines: true,

  licenseCodes: true,

});



function applyLicenseSnapshot(row, rules) {

  if (!row || typeof row !== 'object') {

    return row;

  }

  const snapshot = computeLicenseSnapshot(row, rules);

  const originalCount = Number(row?.licenses ?? row?.so_luong_gp ?? 0);

  const normalizedCount = Number.isFinite(snapshot.includedCount)

    ? snapshot.includedCount

    : Number.isFinite(originalCount)

    ? originalCount

    : snapshot.includedCodes.length;

  const next = {

    ...row,

    licenses: Number.isFinite(normalizedCount) ? normalizedCount : 0,

    licenseCodes: snapshot.includedCodes,

    licenseExcludedCodes: snapshot.excludedCodes,

    licenseSourceCodes: snapshot.sourceCodes,

  };

  if (snapshot.manualCount !== null && snapshot.manualCount !== undefined) {

    next.licenseManualCount = snapshot.manualCount;

  } else if (Object.prototype.hasOwnProperty.call(next, 'licenseManualCount')) {

    delete next.licenseManualCount;

  }

  return next;

}



function prepareRowsWithLicense(rows, rules) {

  if (!Array.isArray(rows)) {

    return [];

  }

  return rows.map((row) => applyLicenseSnapshot(row, rules));

}



function refreshStatsLicenseFields(statsInput, rows) {

  const stats = statsInput && typeof statsInput === 'object' ? { ...statsInput } : {};

  const licenseSet = new Set();

  let licenseTotal = 0;

  for (const row of rows) {

    if (!row) continue;

    const rowLicenseCount = Number(row.licenses || 0);

    if (Number.isFinite(rowLicenseCount)) {

      licenseTotal += rowLicenseCount;

    }

    const codes = Array.isArray(row.licenseCodes) ? row.licenseCodes : [];

    for (const code of codes) {

      const normalized = normalizeStr(code).toUpperCase();

      if (normalized) {

        licenseSet.add(normalized);

      }

    }

  }

  const licenseCodes = Array.from(licenseSet);

  stats.licenses = licenseTotal;

  stats.licenseCodes = licenseCodes;

  stats.licenseCount = licenseCodes.length;

  return stats;

}



function normalizeSection(sectionInput, rules) {

  if (!sectionInput || typeof sectionInput !== 'object') {

    return { rows: [], stats: {} };

  }

  const rows = prepareRowsWithLicense(sectionInput.rows || [], rules);

  return {

    ...sectionInput,

    rows,

    stats: refreshStatsLicenseFields(sectionInput.stats, rows),

  };

}



function normalizeSummaryStats(summaryInput, rows) {

  return refreshStatsLicenseFields(summaryInput, rows);

}



function sanitizeColumnVisibility(columns = {}) {

  const result = { ...DEFAULT_COLUMN_VISIBILITY };

  if (!columns || typeof columns !== 'object') {

    return result;

  }

  for (const key of Object.keys(DEFAULT_COLUMN_VISIBILITY)) {

    if (columns[key] === false) {

      result[key] = false;

    }

  }

  return result;

}



function buildCompanyHeaders({ includeStaff = false, includeTeam = false, visibleColumns = {} } = {}) {

  const columns = sanitizeColumnVisibility(visibleColumns);

  const headers = ['STT', 'Công ty', 'MST'];

  if (includeTeam) {

    headers.push('Tổ đội');

  }

  if (includeStaff) {

    headers.push('Nhân viên');

  }

  headers.push('Loại hình');

  headers.push('Nhập/Xuất');

  headers.push('Tờ khai');

  headers.push('Điểm KPI');

  if (columns.items) {

    headers.push('Mục hàng');

  }

  if (columns.licenses) {

    headers.push('Số GP');

  }

  if (columns.co) {

    headers.push('Tờ khai C/O');

  }

  if (columns.coLines) {

    headers.push('Dòng C/O');

  }

  if (columns.licenseCodes) {

    headers.push('Mã giấy phép');

  }

  return headers;

}



function buildDetailHeaders({ includeStaff = false, includeTeam = false, visibleColumns = {} } = {}) {

  const columns = sanitizeColumnVisibility(visibleColumns);

  const headers = ['STT', 'Ngày', 'Số tờ khai'];

  if (includeTeam) {

    headers.push('Tổ đội');

  }

  if (includeStaff) {

    headers.push('Nhân viên');

  }

  headers.push('Loại hình');

  headers.push('Nhập/Xuất');

  if (columns.items) {

    headers.push('Mục hàng');

  }

  if (columns.licenses) {

    headers.push('Số GP');

  }

  if (columns.co) {

    headers.push('C/O');

  }

  if (columns.coLines) {

    headers.push('Dòng C/O');

  }

  if (columns.licenseCodes) {

    headers.push('Mã giấy phép');

  }

  headers.push('Điểm KPI');

  headers.push('MST');

  headers.push('Công ty');

  return headers;

}












function isServiceRow(row) {
  return row?.isAdjustment === true && Boolean(row.adjustment?.serviceDate);
}

function aggregateByCompany(rows, options = {}) {

  const { includeStaff = false, includeTeam = false } = options;

  if (!Array.isArray(rows) || rows.length === 0) {

    return [];

  }



  const map = new Map();



  for (const row of rows) {

    if (!row || isServiceRow(row)) continue;

    const mst = normalizeStr(row.mst) || '';

    const company = normalizeStr(row.cong_ty) || '';

    const staffName = includeStaff ? normalizeStr(row.nhan_vien) || 'Chưa gán' : '';

    const teamName = includeTeam ? normalizeStr(row.team) || 'Chưa gán tổ đội' : '';



    const keyParts = [mst, company];

    if (includeTeam) keyParts.push(teamName);

    if (includeStaff) keyParts.push(staffName);

    const key = keyParts.join('|#|');



    if (!map.has(key)) {

      map.set(key, {

        mst: mst || row.mst || '',

        cong_ty: company || row.cong_ty || '',

        staff: includeStaff ? row.nhan_vien || 'Chưa gán' : undefined,

        team: includeTeam ? row.team || 'Chưa gán tổ đội' : undefined,

        decls: 0,

        items: 0,

        licenses: 0,

        kpi: 0,

        loai_hinh: new Set(),

        modes: new Set(),

        co: 0,

        coLines: 0,

        licenseCodes: new Set(),

        licenseExcluded: new Set(),

      });

    }



    const entry = map.get(key);

    entry.decls += 1;

    entry.items += Number(row.num_items || 0);

    entry.licenses += Number(row.licenses || 0);

    entry.kpi += Number(row.kpi || 0);



    if (row.loai_hinh) {

      entry.loai_hinh.add(row.loai_hinh);

    }

    if (row.isExport === true) {

      entry.modes.add('Xuất');

    } else if (row.isExport === false) {

      entry.modes.add('Nhập');

    }



    if (row.hasCO) {

      entry.co += 1;

    }

    const coLines = Number(row.coLineCount || row.co_line_count || 0);

    if (Number.isFinite(coLines)) {

      entry.coLines += coLines;

    }



    if (entry.licenseCodes instanceof Set) {

      const codes = Array.isArray(row.licenseCodes) ? row.licenseCodes : [];

      for (const code of codes) {

        const normalized = normalizeStr(code).toUpperCase();

        if (normalized) {

          entry.licenseCodes.add(normalized);

        }

      }

    }



    if (entry.licenseExcluded instanceof Set) {

      const excludedCodes = Array.isArray(row.licenseExcludedCodes) ? row.licenseExcludedCodes : [];

      for (const code of excludedCodes) {

        const normalized = normalizeStr(code).toUpperCase();

        if (normalized) {

          entry.licenseExcluded.add(normalized);

        }

      }

    }

  }



  return Array.from(map.values())

    .map((entry) => {

      const licenseCodes = Array.from(entry.licenseCodes || []);

      const licenseExcluded = Array.from(entry.licenseExcluded || []);

      const licenseSummary = licenseCodes.join(', ');

      const excludedSummary = licenseExcluded.join(', ');

      const tooltipParts = [];

      if (licenseSummary) {

        tooltipParts.push(`Áp dụng: ${licenseSummary}`);

      }

      if (excludedSummary) {

        tooltipParts.push(`Loại trừ: ${excludedSummary}`);

      }



      return {

        mst: entry.mst,

        cong_ty: entry.cong_ty,

        staff: entry.staff,

        team: entry.team,

        decls: entry.decls,

        items: entry.items,

        licenses: entry.licenses,

        kpi: Math.round(entry.kpi * 10) / 10,

        loai_hinh: Array.from(entry.loai_hinh).join(', ') || '—',

        modes: Array.from(entry.modes).join(', ') || '—',

        co: entry.co,

        coLines: entry.coLines,

        licenseSummary: licenseSummary || '—',

        licenseCodes,

        licenseExcluded,

        licenseTooltip: tooltipParts.join('\n') || '—',

      };

    })

    .sort((a, b) => {

      if (b.kpi !== a.kpi) return b.kpi - a.kpi;

      if (b.decls !== a.decls) return b.decls - a.decls;

      return (a.cong_ty || '').localeCompare(b.cong_ty || '', 'vi', { sensitivity: 'base' });

    });

}



function formatRangeLabel(range) {

  if (!range || (!range.from && !range.to)) {

    return 'Tất cả dữ liệu';

  }

  if (range.from && range.to) {

    return `${range.from} → ${range.to}`;

  }

  if (range.from) return `Từ ${range.from}`;

  if (range.to) return `Đến ${range.to}`;

  return 'Tất cả dữ liệu';

}





















const WEEKDAY_LABELS = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

const DAILY_HEADERS = ['STT', 'Ngày', 'Thứ', 'Tờ khai', 'Điểm KPI', '', '', '', ''];

const COUNT_ONLY_NOTE = 'Chỉ đếm số tờ, không tính điểm';


const UNASSIGNED_STAFF_KEY = '__unassigned_staff__';

const UNASSIGNED_TEAM_KEY = '__unassigned_team__';

const GRID_COLUMNS = 13;

const OVERFLOW_COLUMN_WIDTH = 18;

function isRanked(item, unassignedKey) {
  return item?.countOnly !== true && item?.key !== unassignedKey;
}

function rankPositions(items, unassignedKey) {
  let position = 0;
  return items.map((item) => (isRanked(item, unassignedKey) ? (position += 1) : ''));
}

function pointShares(items, unassignedKey) {
  const points = (item) => Number(item.stats?.kpi) || 0;
  const total = items.filter((item) => isRanked(item, unassignedKey)).reduce((sum, item) => sum + points(item), 0);
  return items.map((item) => {
    if (!isRanked(item, unassignedKey)) return '';
    return total > 0 ? Math.round((points(item) / total) * 1000) / 10 : 0;
  });
}


function buildDailyRows(rows, range) {
  const serviceDays = new Set((rows ?? []).filter(isServiceRow).map(row => row.adjustment.serviceDate));
  return buildDailySeries(rows, range || {})
    .filter((day) => day.decls > 0 || serviceDays.has(day.date))
    .map((day, idx) => {
      const [year, month, date] = day.date.split('-').map(Number);
      const weekday = WEEKDAY_LABELS[new Date(Date.UTC(year, month - 1, date)).getUTCDay()];
      return [idx + 1, `${String(date).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`, weekday, day.decls, day.kpi, '', '', '', ''];
    });
}


function buildCompanyRows(rows, options = {}) {

  const { includeStaff = false, includeTeam = false, visibleColumns = {} } = options;

  const columns = sanitizeColumnVisibility(visibleColumns);

  const aggregated = aggregateByCompany(rows, { includeStaff, includeTeam });

  return aggregated.map((item, idx) => {

    const base = [

      idx + 1,

      item.cong_ty || '',

      item.mst || '',

    ];



    if (includeTeam) {

      base.push(item.team || '');

    }

    if (includeStaff) {

      base.push(item.staff || '');

    }



    base.push(item.loai_hinh);

    base.push(item.modes);

    base.push(item.decls);

    base.push(item.kpi);

    if (columns.items) {

      base.push(item.items);

    }

    if (columns.licenses) {

      base.push(item.licenses);

    }

    if (columns.co) {

      base.push(item.co || 0);

    }

    if (columns.coLines) {

      base.push(item.coLines || 0);

    }

    if (columns.licenseCodes) {

      base.push(item.licenseSummary || '—');

    }



    return base;

  });

}



function buildDetailRows(rows, options = {}) {

  const { includeStaff = false, includeTeam = false, visibleColumns = {} } = options;

  const columns = sanitizeColumnVisibility(visibleColumns);

  return (Array.isArray(rows) ? rows : []).filter(row => !isServiceRow(row)).map((row, idx) => {

    const base = [idx + 1, row?.date || '', row?.so_tk || ''];



    if (includeTeam) {

      base.push(row?.team || '');

    }

    if (includeStaff) {

      base.push(row?.nhan_vien || '');

    }



    base.push(row?.loai_hinh || '');

    let modeLabel = '—';

    if (row?.isExport === true) {

      modeLabel = 'Xuất';

    } else if (row?.isExport === false) {

      modeLabel = 'Nhập';

    }

    base.push(modeLabel);



    if (columns.items) {

      base.push(Number(row?.num_items || 0));

    }

    if (columns.licenses) {

      base.push(Number(row?.licenses || 0));

    }



    let coLabel = '—';

    if (typeof row?.coLabel === 'string' && row.coLabel.trim()) {

      coLabel = row.coLabel;

    } else if (row?.hasCO === true) {

      coLabel = 'Có';

    } else if (row?.hasCO === false) {

      coLabel = 'Không';

    }

    if (columns.co) {

      base.push(coLabel);

    }



    if (columns.coLines) {

      const coLines = Number(row?.coLineCount || row?.co_line_count || 0);

      base.push(Number.isFinite(coLines) ? coLines : 0);

    }



    if (columns.licenseCodes) {

      const licenseCodes = Array.isArray(row?.licenseCodes) ? row.licenseCodes : [];

      const normalizedCodes = licenseCodes

        .map((code) => normalizeStr(code).toUpperCase())

        .filter(Boolean);

      base.push(normalizedCodes.join(', ') || '—');

    }

    base.push(Number(row?.kpi || 0));

    base.push(row?.mst || '');

    base.push(row?.cong_ty || '');



    return base;

  });

}



const TABLE_HEADER_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F3A5F' } };

const TABLE_HEADER_FONT = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };

const ZEBRA_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4F6F9' } };

const TITLE_FONT = { bold: true, size: 15, color: { argb: 'FF1F3A5F' } };

function tableBorders() {

  const side = { style: 'thin', color: { argb: 'FFD5DAE1' } };

  return { top: side, left: side, bottom: side, right: side };

}

function trimTableWidth(headers) {

  let width = headers.length;

  while (width > 0 && (headers[width - 1] === '' || headers[width - 1] === undefined || headers[width - 1] === null)) {

    width -= 1;

  }

  return width;

}

function formatExportedAt(date) {

  const pad = (value) => String(value).padStart(2, '0');

  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;

}

function countDistinctCompanies(rows) {

  const keys = new Set();

  (rows || []).forEach((row) => {

    const key = row?.mst || row?.cong_ty;

    if (key) keys.add(key);

  });

  return keys.size;

}

function buildOverviewMetrics(stats, totalsInput, rows, extras = {}) {

  const source = stats || {};

  const totals = toAdjustmentTotalsArray(cloneAdjustmentTotals(totalsInput));

  const adjustPoints = totals.reduce((sum, item) => sum + (item.points || 0), 0);

  const kpi = source.kpi || 0;

  const decls = source.decls || 0;

  // stats.kpi của read model ĐÃ bao gồm điểm điều chỉnh (reportingLegacyMath cộng
  // totalPoints của phiếu approved vào stats.kpi) — khớp ngữ nghĩa trang báo cáo:
  // Tổng sau cộng trừ = stats.kpi; Điểm KPI thuần = stats.kpi − điều chỉnh.
  const totalAfter = Math.round(kpi * 100) / 100;

  const kpiPure = Math.round((kpi - adjustPoints) * 100) / 100;

  const average = decls ? Math.round((totalAfter / decls) * 10) / 10 : '—';

  const licenseCount = source.licenseCount ?? (source.licenseCodes || []).length;

  const metrics = [

    ['Tổng số tờ khai', decls],

    ['Tờ khai nhập', source.import || 0],

    ['Tờ khai xuất', source.export || 0],

    ['Tổng điểm KPI', kpiPure],

    ['Điểm cộng trừ', adjustPoints],

    ['Tổng điểm sau cộng trừ', totalAfter],

  ];

  if (extras.rank) metrics.push(['Hạng trong kỳ', extras.rank]);

  metrics.push(['Trung bình điểm/tờ khai', average]);

  metrics.push(['Tổng mục hàng', source.items || 0]);

  (extras.afterItems || []).forEach((entry) => metrics.push(entry));

  metrics.push(['Số giấy phép hợp lệ', source.licenses || 0]);

  metrics.push(['Mã giấy phép (khác nhau)', licenseCount]);

  metrics.push(['Tờ khai có giấy phép', countLicensedDecls(rows)]);

  metrics.push(['Tờ khai có C/O', source.co || 0]);

  metrics.push(['Tổng dòng áp C/O', source.coLines || 0]);

  totals

    .filter((item) => (item.quantity || 0) > 0)

    .forEach((item) => metrics.push([`Điều chỉnh – ${item.label} (${item.quantity} lượt)`, item.points || 0]));

  return metrics;

}

function writeOverviewSheet(workbook, { title, infoLines, metrics, note }) {

  const sheet = workbook.addWorksheet('Tổng quan');

  sheet.columns = [{ width: 36 }, { width: 58 }];

  const titleCell = sheet.getCell('A1');

  titleCell.value = title;

  titleCell.font = TITLE_FONT;

  let rowNumber = 3;

  infoLines.forEach(([label, value]) => {

    const row = sheet.getRow(rowNumber);

    const labelCell = row.getCell(1);

    labelCell.value = label;

    labelCell.font = { bold: true };

    row.getCell(2).value = value == null ? '' : value;

    rowNumber += 1;

  });

  rowNumber += 1;

  const headerRow = sheet.getRow(rowNumber);

  ['Chỉ tiêu', 'Giá trị'].forEach((text, index) => {

    const cell = headerRow.getCell(index + 1);

    cell.value = text;

    cell.fill = TABLE_HEADER_FILL;

    cell.font = TABLE_HEADER_FONT;

    cell.border = tableBorders();

  });

  rowNumber += 1;

  metrics.forEach(([label, value]) => {

    const row = sheet.getRow(rowNumber);

    row.getCell(1).value = label;

    const valueCell = row.getCell(2);

    valueCell.value = value == null ? '' : value;

    if (typeof value === 'number') {

      valueCell.numFmt = Number.isInteger(value) ? '#,##0' : '#,##0.0';

    }

    row.getCell(1).border = { bottom: { style: 'hair', color: { argb: 'FFD5DAE1' } } };

    valueCell.border = { bottom: { style: 'hair', color: { argb: 'FFD5DAE1' } } };

    rowNumber += 1;

  });

  if (note) {

    rowNumber += 1;

    const noteCell = sheet.getRow(rowNumber).getCell(1);

    noteCell.value = note;

    noteCell.font = { italic: true };

  }

  sheet.pageSetup = { paperSize: 9, orientation: 'landscape', fitToWidth: 1, fitToHeight: 0, fitToPage: true };

  return sheet;

}

function writeTableSheet(workbook, name, headersInput, rowsInput) {

  const width = trimTableWidth(headersInput);

  const headers = headersInput.slice(0, width);

  let rows = (rowsInput || []).map((row) => row.slice(0, width));

  if (!rows.length) {

    rows = [headers.map((_, index) => (index === 1 ? 'Không có dữ liệu' : ''))];

  }

  const sheet = workbook.addWorksheet(name);

  const widths = headers.map((header, columnIndex) => {

    let max = String(header == null ? '' : header).length;

    rows.forEach((row) => {

      const value = row[columnIndex];

      const length = value == null ? 0 : String(value).length;

      if (length > max) max = length;

    });

    return Math.min(Math.max(max + 2, 9), 44);

  });

  sheet.columns = widths.map((columnWidth) => ({ width: columnWidth }));

  const headerRow = sheet.getRow(1);

  headers.forEach((header, index) => {

    const cell = headerRow.getCell(index + 1);

    cell.value = header;

    cell.fill = TABLE_HEADER_FILL;

    cell.font = TABLE_HEADER_FONT;

    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

    cell.border = tableBorders();

  });

  headerRow.height = 22;

  rows.forEach((row, rowIndex) => {

    const excelRow = sheet.getRow(rowIndex + 2);

    row.forEach((value, columnIndex) => {

      const cell = excelRow.getCell(columnIndex + 1);

      cell.value = value == null ? '' : value;

      if (typeof value === 'number') {

        cell.numFmt = Number.isInteger(value) ? '#,##0' : '#,##0.0';

      }

      cell.border = tableBorders();

      if (rowIndex % 2 === 1) cell.fill = ZEBRA_FILL;

    });

  });

  sheet.views = [{ state: 'frozen', ySplit: 1 }];

  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: width } };

  sheet.pageSetup = {

    paperSize: 9,

    orientation: 'landscape',

    fitToWidth: 1,

    fitToHeight: 0,

    fitToPage: true,

    printTitlesRow: '1:1',

  };

  return sheet;

}

function writeCompanySheet(workbook, rows, columnVisibility, options) {

  const headers = buildCompanyHeaders({ ...options, visibleColumns: columnVisibility });

  const data = buildCompanyRows(rows, { ...options, visibleColumns: columnVisibility });

  writeTableSheet(workbook, 'Công ty', headers, data);

}

function writeDetailSheet(workbook, rows, columnVisibility, options) {

  const headers = buildDetailHeaders({ ...options, visibleColumns: columnVisibility });

  const data = buildDetailRows(rows, { ...options, visibleColumns: columnVisibility });

  writeTableSheet(workbook, 'Tờ khai', headers, data);

  const serviceRows = (rows ?? []).filter(isServiceRow);
  const hasBeneficiary = serviceRows.some(row => row.adjustment.beneficiaryTaxCode);
  const services = serviceRows.map(row => {
    const slip = row.adjustment;
    return [slip.serviceDate, slip.customerName, slip.customerTaxCode,
      ...(hasBeneficiary ? [slip.beneficiaryName ?? '', slip.beneficiaryTaxCode ?? ''] : []),
      row.nhan_vien, row.team, slip.label,
      Number(row.kpi) || 0, (slip.references ?? []).join(', ')];
  });
  if (services.length) {
    writeTableSheet(workbook, 'Phiếu dịch vụ',
      ['Ngày thực hiện','Bên thuê dịch vụ','MST bên thuê',
        ...(hasBeneficiary ? ['Doanh nghiệp được phục vụ', 'MST doanh nghiệp được phục vụ'] : []),
        'Nhân viên','Tổ đội','Loại phiếu','Điểm','Số tờ liên quan'], services);
  }

}

function writeDailySheet(workbook, rows, range) {

  const dailyRows = buildDailyRows(rows, range);

  if (dailyRows.length) {

    writeTableSheet(workbook, 'Theo ngày', DAILY_HEADERS, dailyRows);

  }

}

function periodInfoLines(range, rules) {

  return [

    ['Kỳ báo cáo', formatRangeLabel(range)],

    ['Bộ quy tắc', rules?.name || 'Chưa đặt tên'],

    ['Áp dụng', rules?.applyFrom ? `Từ ${rules.applyFrom}` : 'Ngay'],

    ['Xuất lúc', formatExportedAt(new Date())],

  ];

}

async function finalizeWorkbook(workbook, options = {}) {

  const watermarkOptions = options?.watermark;

  const watermark = watermarkOptions ? applyWorkbookWatermark(workbook, watermarkOptions) : null;

  const buffer = await workbook.xlsx.writeBuffer();

  const normalizedBuffer = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);

  return {

    buffer: normalizedBuffer,

    watermark,

    signature: watermark?.signature || null,

  };

}



export async function generateStaffReport(payload = {}, options = {}) {

  const { staff = {}, staffList = [], range = {}, rules = {}, columns = {} } = payload;

  const staffData = normalizeSection(staff, rules);

  const columnVisibility = sanitizeColumnVisibility(columns);

  const workbook = new ExcelJS.Workbook();

  const infoLines = [

    ['Nhân viên', staffData.name || 'Chưa gán'],

    ['Tổ đội', staffData.teamLabel || 'Chưa gán tổ đội'],

    ...periodInfoLines(range, rules),

  ];

  let rankText;

  if (Array.isArray(staffList) && staffList.length > 0) {

    const normalizedList = staffList.map((item) => normalizeSection(item, rules));

    const ranks = rankPositions(normalizedList, UNASSIGNED_STAFF_KEY);

    const selfIndex = normalizedList.findIndex((item) => item.key === staffData.key);

    const totalRanked = ranks.filter((rank) => rank !== '').length;

    if (selfIndex >= 0 && ranks[selfIndex] !== '') {

      rankText = `${ranks[selfIndex]} / ${totalRanked}`;

    }

  }



  const metrics = buildOverviewMetrics(staffData.stats, staffData.adjustmentSummary, staffData.rows, {

    rank: rankText,

    afterItems: [['Số doanh nghiệp phục vụ', countDistinctCompanies(staffData.rows)]],

  });

  writeOverviewSheet(workbook, {

    title: 'BÁO CÁO KPI – NHÂN VIÊN',

    infoLines,

    metrics,

    note: staffData.countOnly === true ? COUNT_ONLY_NOTE : undefined,

  });

  writeDailySheet(workbook, staffData.rows, range);

  writeCompanySheet(workbook, staffData.rows, columnVisibility, { includeStaff: false, includeTeam: false });

  writeDetailSheet(workbook, staffData.rows, columnVisibility, { includeStaff: false, includeTeam: false });

  const filename = `bao-cao-kpi-nhan-vien-${slugify(staffData.name || 'chua-gan')}.xlsx`;

  const { buffer, watermark, signature } = await finalizeWorkbook(workbook, options);

  return { buffer, filename, watermark, signature };

}

export async function generateTeamReport(payload = {}, options = {}) {

  const { team = {}, range = {}, rules = {}, columns = {} } = payload;

  const teamData = normalizeSection(team, rules);

  const columnVisibility = sanitizeColumnVisibility(columns);

  const workbook = new ExcelJS.Workbook();

  const infoLines = [

    ['Tổ đội', teamData.name || 'Chưa gán tổ đội'],

    ['Thành viên', teamData.memberNames?.length ? teamData.memberNames.join(', ') : 'Chưa có'],

    ...periodInfoLines(range, rules),

  ];

  const metrics = buildOverviewMetrics(teamData.stats, teamData.adjustmentSummary, teamData.rows, {

    afterItems: [['Số doanh nghiệp phục vụ', countDistinctCompanies(teamData.rows)]],

  });

  writeOverviewSheet(workbook, {

    title: 'BÁO CÁO KPI – TỔ ĐỘI',

    infoLines,

    metrics,

    note: teamData.countOnly === true ? COUNT_ONLY_NOTE : undefined,

  });

  writeDailySheet(workbook, teamData.rows, range);

  writeCompanySheet(workbook, teamData.rows, columnVisibility, { includeStaff: true, includeTeam: false });

  writeDetailSheet(workbook, teamData.rows, columnVisibility, { includeStaff: true, includeTeam: false });

  const filename = `bao-cao-kpi-to-doi-${slugify(teamData.name || 'chua-gan')}.xlsx`;

  const { buffer, watermark, signature } = await finalizeWorkbook(workbook, options);

  return { buffer, filename, watermark, signature };

}

export async function generateAllStaffReport(payload = {}, options = {}) {

  const { staffList = [], summary = {}, range = {}, rules = {}, columns = {} } = payload;

  const normalizedStaffList = Array.isArray(staffList)

    ? staffList.map((item) => normalizeSection(item, rules))

    : [];

  const allRows = normalizedStaffList.flatMap((item) => item.rows || []);

  const summaryStats = normalizeSummaryStats(summary, allRows);

  const columnVisibility = sanitizeColumnVisibility(columns);

  const workbook = new ExcelJS.Workbook();

  const activeStaff = normalizedStaffList.filter((item) => (item.stats?.decls || 0) > 0).length;

  const metrics = buildOverviewMetrics(summaryStats, summaryStats.adjustmentTotals, allRows, {

    afterItems: [

      ['Số doanh nghiệp', countDistinctCompanies(allRows)],

      ['Số nhân viên có tờ khai', activeStaff],

    ],

  });

  writeOverviewSheet(workbook, {

    title: 'BÁO CÁO KPI – TỔNG HỢP NHÂN VIÊN',

    infoLines: periodInfoLines(range, rules),

    metrics,

  });

  const staffHeaders = [

    'STT',

    'Hạng',

    'Nhân viên',

    'Tổ đội',

    'Tờ khai',

    'Điểm KPI',

    'Nhập',

    'Xuất',

  ];

  if (columnVisibility.items) {

    staffHeaders.push('Mục hàng');

  }

  if (columnVisibility.licenses) {

    staffHeaders.push('Số GP', 'Tờ khai có giấy phép');

  }

  if (columnVisibility.co) {

    staffHeaders.push('Tờ khai C/O');

  }

  if (columnVisibility.coLines) {

    staffHeaders.push('Dòng C/O');

  }

  if (columnVisibility.licenseCodes) {

    staffHeaders.push('Mã giấy phép');

  }

  staffHeaders.push('Ghi chú');

  const staffRanks = rankPositions(normalizedStaffList, UNASSIGNED_STAFF_KEY);

  const staffRows = normalizedStaffList.map((item, idx) => {

    const row = [

      idx + 1,

      staffRanks[idx],

      item.name,

      item.teamLabel,

      item.stats?.decls || 0,

      item.stats?.kpi || 0,

      item.stats?.import || 0,

      item.stats?.export || 0,

    ];

    if (columnVisibility.items) {

      row.push(item.stats?.items || 0);

    }

    if (columnVisibility.licenses) {

      row.push(item.stats?.licenses || 0, countLicensedDecls(item.rows));

    }

    if (columnVisibility.co) {

      row.push(item.stats?.co || 0);

    }

    if (columnVisibility.coLines) {

      row.push(item.stats?.coLines || 0);

    }

    if (columnVisibility.licenseCodes) {

      row.push((item.stats?.licenseCodes || []).join(', ') || '—');

    }

    row.push(item.countOnly === true ? COUNT_ONLY_NOTE : '');

    return row;

  });

  writeTableSheet(workbook, 'Nhân viên', staffHeaders, staffRows);

  writeCompanySheet(workbook, allRows, columnVisibility, { includeStaff: true, includeTeam: false });

  const { buffer, watermark, signature } = await finalizeWorkbook(workbook, options);

  return { buffer, filename: 'bao-cao-kpi-nhan-vien-tong-hop.xlsx', watermark, signature };

}

export async function generateAllTeamReport(payload = {}, options = {}) {

  const { teamList = [], summary = {}, range = {}, rules = {}, columns = {} } = payload;

  const normalizedTeamList = Array.isArray(teamList)

    ? teamList.map((item) => normalizeSection(item, rules))

    : [];

  const allRows = normalizedTeamList.flatMap((item) => item.rows || []);

  const summaryStats = normalizeSummaryStats(summary, allRows);

  const columnVisibility = sanitizeColumnVisibility(columns);

  const workbook = new ExcelJS.Workbook();

  const metrics = buildOverviewMetrics(summaryStats, summaryStats.adjustmentTotals, allRows, {

    afterItems: [['Số doanh nghiệp', countDistinctCompanies(allRows)]],

  });

  writeOverviewSheet(workbook, {

    title: 'BÁO CÁO KPI – TỔNG HỢP TỔ ĐỘI',

    infoLines: periodInfoLines(range, rules),

    metrics,

  });

  const teamHeaders = [

    'STT',

    'Tổ đội',

    'Thành viên',

    'Tờ khai',

    'Điểm KPI',

    'Tỷ trọng điểm (%)',

    'Nhập',

    'Xuất',

  ];

  if (columnVisibility.items) {

    teamHeaders.push('Mục hàng');

  }

  if (columnVisibility.licenses) {

    teamHeaders.push('Số GP', 'Tờ khai có giấy phép');

  }

  if (columnVisibility.co) {

    teamHeaders.push('Tờ khai C/O');

  }

  if (columnVisibility.coLines) {

    teamHeaders.push('Dòng C/O');

  }

  if (columnVisibility.licenseCodes) {

    teamHeaders.push('Mã giấy phép');

  }

  teamHeaders.push('Ghi chú');

  const teamShares = pointShares(normalizedTeamList, UNASSIGNED_TEAM_KEY);

  const teamRows = normalizedTeamList.map((item, idx) => {

    const row = [

      idx + 1,

      item.name,

      item.memberNames?.join(', ') || '',

      item.stats?.decls || 0,

      item.stats?.kpi || 0,

      teamShares[idx],

      item.stats?.import || 0,

      item.stats?.export || 0,

    ];

    if (columnVisibility.items) {

      row.push(item.stats?.items || 0);

    }

    if (columnVisibility.licenses) {

      row.push(item.stats?.licenses || 0, countLicensedDecls(item.rows));

    }

    if (columnVisibility.co) {

      row.push(item.stats?.co || 0);

    }

    if (columnVisibility.coLines) {

      row.push(item.stats?.coLines || 0);

    }

    if (columnVisibility.licenseCodes) {

      row.push((item.stats?.licenseCodes || []).join(', ') || '—');

    }

    row.push(item.countOnly === true ? COUNT_ONLY_NOTE : '');

    return row;

  });

  writeTableSheet(workbook, 'Tổ đội', teamHeaders, teamRows);

  writeCompanySheet(workbook, allRows, columnVisibility, { includeStaff: true, includeTeam: true });

  const { buffer, watermark, signature } = await finalizeWorkbook(workbook, options);

  return { buffer, filename: 'bao-cao-kpi-to-doi-tong-hop.xlsx', watermark, signature };

}

const REPORT_GENERATORS = {

  staff: generateStaffReport,

  team: generateTeamReport,

  allStaff: generateAllStaffReport,

  allTeam: generateAllTeamReport,

};



export async function generateReport(kind, payload, options = {}) {

  const generator = REPORT_GENERATORS[kind];

  if (!generator) {

    throw new Error('Loại báo cáo không hợp lệ');

  }



  const shouldUseCache = !options?.watermark;

  if (!shouldUseCache) {

    return generator(payload, options);

  }



  const cacheKey = buildCacheKey(kind, payload);

  const now = Date.now();

  purgeExpiredEntries(now);



  const cached = readCacheEntry(cacheKey, now);

  if (cached) {

    return cached;

  }



  const result = await generator(payload, options);

  rememberCacheEntry(cacheKey, result, now);

  return result;

}



export default {

  generateReport,

  generateStaffReport,

  generateTeamReport,

  generateAllStaffReport,

  generateAllTeamReport,

  clearReportCache,

};



