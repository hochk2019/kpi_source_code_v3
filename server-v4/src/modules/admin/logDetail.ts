// admin-area-upgrade B2 (design 6.3): chi tiet mot muc nhat ky.
// fetchLogDetail doc lai row goc theo id '<source>:<row id>', dung lai mapRow
// cua tung nguon de dung LogItem, roi them changes/facts theo luat 6.3.
// Visibility L10: caller khong co accountManage (includeMachineFacts = false)
// khong xem duoc sys auth/access (tra null → 404) va khong co fact May/Trinh duyet.

import { describeUserAgent } from '../../http/clientNetwork.js';
import type { LogItem } from './logMerge.js';
import type { Queryable } from './logSources/index.js';
import { mapDeclRow } from './logSources/declSource.js';
import { mapMstRow, mstFieldLabel } from './logSources/mstSource.js';
import { mapAgencyRow } from './logSources/agencySource.js';
import { mapTeamRow } from './logSources/teamSource.js';
import { mapRuleRow } from './logSources/ruleSource.js';
import { mapSlipElement, vietnamMonthOf } from './logSources/slipSource.js';
import { mapJobRow } from './logSources/jobSource.js';
import { mapExportEntry, EXPORT_AUDIT_PROJECTION_KEY } from './logSources/exportSource.js';
import { mapSysRow } from './logSources/sysSource.js';

export type LogChange = { label: string; before: string; after: string };
export type LogFact = { label: string; value: string };
export type LogDetail = { item: LogItem; changes: LogChange[]; facts: LogFact[] };

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function asList(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value) ? value.filter((entry) => entry && typeof entry === 'object') as Array<Record<string, unknown>> : [];
}

// design 3.1: nhan quyen tieng Viet (ban server; adminPermissions.js cua client la C1+).
const PERMISSION_LABELS: Record<string, string> = {
  importUpload: 'Tải file Excel tờ khai',
  importEdit: 'Sửa và gán tờ khai',
  syncManage: 'Đồng bộ ECUS',
  alertsManage: 'Rà soát tờ khai và xử lý cảnh báo',
  mstEdit: 'Sửa gán MST và đại lý',
  teamsEdit: 'Sửa tổ đội',
  rulesEdit: 'Sửa quy tắc KPI',
  adjustSubmit: 'Gửi phiếu điểm',
  adjustApprove: 'Duyệt phiếu điểm',
  adjustOverridePoints: 'Ghi đè điểm chuẩn',
  reportsExport: 'Xuất báo cáo',
  reportsSchedule: 'Đặt lịch gửi báo cáo',
  dataHealthView: 'Xem tình trạng hệ thống',
  auditView: 'Xem nhật ký',
  dataOverride: 'Thao tác dữ liệu nâng cao',
  dataHealthManage: 'Sao lưu và khôi phục dữ liệu',
  accountManage: 'Quản lý tài khoản và phân quyền',
};

// design 6.3: cac truong to khai da biet dich sang tieng Viet; truong la giu nguyen ten goc.
const DECLARATION_FIELD_LABELS: Record<string, string> = {
  nhan_vien: 'Nhân viên',
  team: 'Tổ đội',
  agency: 'Đại lý',
  mst: 'MST',
  cong_ty: 'Doanh nghiệp',
  loai_hinh: 'Loại hình',
  date: 'Ngày tờ khai',
  licenses: 'Số giấy phép',
};

function fieldLabel(field: string): string {
  return DECLARATION_FIELD_LABELS[field] ?? field;
}

/** changes tu payload.changes — decl dung {field, before, after}, team dung {field, from, to}. */
function changesFromPayload(payload: Record<string, unknown>): LogChange[] {
  const changes: LogChange[] = [];
  for (const entry of asList(payload.changes)) {
    changes.push({
      label: fieldLabel(text(entry.field)),
      before: text(entry.before ?? entry.from),
      after: text(entry.after ?? entry.to),
    });
  }
  return changes;
}

/** changes tu cap from/to cua payload voi nhan cho truoc (mst, agency, lead, move). */
function changeFromTo(label: string, before: unknown, after: unknown): LogChange[] {
  return [{ label, before: text(before), after: text(after) }];
}

function capitalize(value: string): string {
  return value.length > 0 ? value[0].toUpperCase() + value.slice(1) : value;
}

async function fetchOne(
  pool: Queryable,
  sql: string,
  values: unknown[],
): Promise<Record<string, unknown> | null> {
  const result = await pool.query(sql, values);
  return result.rows.length > 0 ? result.rows[0] : null;
}

async function declDetail(pool: Queryable, rowId: string, names: ReadonlyMap<string, string>): Promise<LogDetail | null> {
  const row = await fetchOne(
    pool,
    `SELECT e.id, e.declaration_id, e.event_type, e.payload, e.actor_username, e.occurred_at, d.declaration_no
     FROM declaration_events e
     LEFT JOIN declarations d ON d.id = e.declaration_id
     WHERE e.id::text = $1`,
    [rowId],
  );
  if (!row) {
    return null;
  }
  const payload = asObject(row.payload);
  const facts: LogFact[] = [];
  const eventType = text(row.event_type);
  if ((eventType === 'delete.soft' || eventType === 'delete.hard') && text(payload.reason)) {
    facts.push({ label: 'Lý do xóa', value: text(payload.reason) });
  }
  return { item: mapDeclRow(row, names), changes: changesFromPayload(payload), facts };
}

async function mstDetail(pool: Queryable, rowId: string, names: ReadonlyMap<string, string>): Promise<LogDetail | null> {
  const row = await fetchOne(
    pool,
    'SELECT id, assignment_id, tax_code, event_type, payload, actor_username, occurred_at FROM mst_assignment_events WHERE id::text = $1',
    [rowId],
  );
  if (!row) {
    return null;
  }
  const payload = asObject(row.payload);
  const changes =
    'from' in payload || 'to' in payload
      ? changeFromTo(capitalize(mstFieldLabel(text(payload.field))), payload.from, payload.to)
      : [];
  return { item: mapMstRow(row, names), changes, facts: [] };
}

async function agencyDetail(pool: Queryable, rowId: string, names: ReadonlyMap<string, string>): Promise<LogDetail | null> {
  const row = await fetchOne(
    pool,
    'SELECT id, binding_id, tax_code, event_type, payload, actor_username, occurred_at FROM tax_code_agency_binding_events WHERE id::text = $1',
    [rowId],
  );
  if (!row) {
    return null;
  }
  const payload = asObject(row.payload);
  const changes =
    'from' in payload || 'to' in payload ? changeFromTo('Đại lý hải quan', payload.from, payload.to) : [];
  return { item: mapAgencyRow(row, names), changes, facts: [] };
}

async function teamDetail(pool: Queryable, rowId: string, names: ReadonlyMap<string, string>): Promise<LogDetail | null> {
  const row = await fetchOne(
    pool,
    'SELECT id, event_type, payload, actor_username, occurred_at FROM team_events WHERE id::text = $1',
    [rowId],
  );
  if (!row) {
    return null;
  }
  const payload = asObject(row.payload);
  const eventType = text(row.event_type);
  let changes: LogChange[] = [];
  if (eventType === 'lead_changed') {
    changes = changeFromTo('Trưởng tổ', payload.from, payload.to);
  } else if (eventType === 'member_moved') {
    changes = changeFromTo('Tổ', payload.fromTeam, payload.toTeam);
  } else {
    changes = changesFromPayload(payload);
  }
  return { item: mapTeamRow(row, names), changes, facts: [] };
}

async function ruleDetail(pool: Queryable, rowId: string, names: ReadonlyMap<string, string>): Promise<LogDetail | null> {
  const row = await fetchOne(
    pool,
    'SELECT id, rule_key, rule_version, name, action, actor_username, saved_at FROM kpi_rule_set_history WHERE id::text = $1',
    [rowId],
  );
  if (!row) {
    return null;
  }
  const facts: LogFact[] = [];
  if (text(row.name)) {
    facts.push({ label: 'Bộ quy tắc', value: text(row.name) });
  }
  if (typeof row.rule_version === 'number' || text(row.rule_version)) {
    facts.push({ label: 'Phiên bản', value: String(row.rule_version) });
  }
  return { item: mapRuleRow(row, names), changes: [], facts };
}

async function slipDetail(pool: Queryable, rest: string, names: ReadonlyMap<string, string>): Promise<LogDetail | null> {
  const separator = rest.indexOf(':');
  if (separator <= 0) {
    return null;
  }
  const adjustmentId = rest.slice(0, separator);
  const historyId = rest.slice(separator + 1);
  const row = await fetchOne(
    pool,
    'SELECT id, month_start, staff_name_snapshot, history_jsonb FROM kpi_adjustments WHERE id::text = $1',
    [adjustmentId],
  );
  if (!row) {
    return null;
  }
  const history = Array.isArray(row.history_jsonb) ? row.history_jsonb : [];
  const element = history.find(
    (entry) => entry && typeof entry === 'object' && text((entry as Record<string, unknown>).id) === historyId,
  ) as Record<string, unknown> | undefined;
  if (!element) {
    return null;
  }
  const month = vietnamMonthOf(row.month_start);
  const facts: LogFact[] = month.mmyyyy ? [{ label: 'Tháng', value: month.mmyyyy }] : [];
  return {
    item: mapSlipElement(text(row.id), row.month_start, text(row.staff_name_snapshot), element, names),
    changes: [],
    facts,
  };
}

function vietnamDayMonthYear(isoish: string): string {
  const date = new Date(isoish);
  if (Number.isNaN(date.getTime())) {
    return isoish;
  }
  const vn = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const dd = String(vn.getUTCDate()).padStart(2, '0');
  const mm = String(vn.getUTCMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${vn.getUTCFullYear()}`;
}

async function jobDetail(pool: Queryable, rowId: string, names: ReadonlyMap<string, string>): Promise<LogDetail | null> {
  const row = await fetchOne(
    pool,
    `SELECT id, status, actor, source, file_name, range_from, range_to, started_at, finished_at, updated_at, result_jsonb, error_jsonb
     FROM import_jobs
     WHERE id::text = $1 AND status IN ('completed', 'failed')`,
    [rowId],
  );
  if (!row) {
    return null;
  }
  const facts: LogFact[] = [];
  if (text(row.range_from)) {
    facts.push({ label: 'Từ ngày', value: vietnamDayMonthYear(text(row.range_from)) });
  }
  if (text(row.range_to)) {
    facts.push({ label: 'Đến ngày', value: vietnamDayMonthYear(text(row.range_to)) });
  }
  if (text(row.status) === 'completed') {
    const result = asObject(row.result_jsonb);
    facts.push({ label: 'Thêm mới', value: String(typeof result.imported === 'number' ? result.imported : 0) });
    facts.push({ label: 'Cập nhật', value: String(typeof result.updated === 'number' ? result.updated : 0) });
  }
  return { item: mapJobRow(row, names), changes: [], facts };
}

async function exportDetail(
  pool: Queryable,
  rowId: string,
  names: ReadonlyMap<string, string>,
  includeMachineFacts: boolean,
): Promise<LogDetail | null> {
  const result = await pool.query('SELECT payload FROM reporting_projections WHERE projection_key = $1', [
    EXPORT_AUDIT_PROJECTION_KEY,
  ]);
  for (const row of result.rows) {
    const entries = asObject(row.payload).entries;
    for (const entry of asList(entries)) {
      if (text(entry.id) === rowId) {
        const facts: LogFact[] = [];
        if (text(entry.shortSignature)) {
          facts.push({ label: 'Mã xác thực file', value: text(entry.shortSignature) });
        }
        if (includeMachineFacts && text(entry.ipAddress)) {
          facts.push({ label: 'Máy', value: text(entry.ipAddress) });
        }
        return { item: mapExportEntry(entry, names), changes: [], facts };
      }
    }
  }
  return null;
}

/** changes tu payload.added/removed cua su kien sys account/permissions (nhan 3.1). */
function sysPermissionChanges(payload: Record<string, unknown>): LogChange[] {
  const changes: LogChange[] = [];
  for (const key of Array.isArray(payload.added) ? payload.added : []) {
    const name = text(key);
    changes.push({ label: PERMISSION_LABELS[name] ?? name, before: 'Không', after: 'Có' });
  }
  for (const key of Array.isArray(payload.removed) ? payload.removed : []) {
    const name = text(key);
    changes.push({ label: PERMISSION_LABELS[name] ?? name, before: 'Có', after: 'Không' });
  }
  return changes;
}

async function sysDetail(
  pool: Queryable,
  rowId: string,
  names: ReadonlyMap<string, string>,
  includeAuthAccess: boolean,
): Promise<LogDetail | null> {
  const row = await fetchOne(
    pool,
    'SELECT id, occurred_at, area, action, actor_username, subject, summary, payload, ip, machine_name, user_agent FROM system_events WHERE id::text = $1',
    [rowId],
  );
  if (!row) {
    return null;
  }
  // L10: sys auth/access an voi caller khong co accountManage — detail tra null (404).
  const area = text(row.area);
  if (!includeAuthAccess && (area === 'auth' || area === 'access')) {
    return null;
  }
  const facts: LogFact[] = [];
  if (includeAuthAccess) {
    const machine = text(row.machine_name) || text(row.ip);
    if (machine) {
      facts.push({ label: 'Máy', value: machine });
    }
    const browser = describeUserAgent(text(row.user_agent));
    if (text(row.user_agent) && browser !== 'Không rõ') {
      facts.push({ label: 'Trình duyệt', value: browser });
    }
  }
  return { item: mapSysRow(row, names), changes: sysPermissionChanges(asObject(row.payload)), facts };
}

export type LogDetailOptions = {
  accountNames?: ReadonlyMap<string, string>;
  /** true khi caller co accountManage: mo sys auth/access + fact May/Trinh duyet. */
  includeAuthAccess: boolean;
};

export async function fetchLogDetail(pool: Queryable, id: string, options: LogDetailOptions): Promise<LogDetail | null> {
  const names = options.accountNames ?? new Map<string, string>();
  const separator = id.indexOf(':');
  if (separator <= 0) {
    return null;
  }
  const source = id.slice(0, separator);
  const rest = id.slice(separator + 1);
  if (!rest) {
    return null;
  }
  switch (source) {
    case 'decl':
      return declDetail(pool, rest, names);
    case 'mst':
      return mstDetail(pool, rest, names);
    case 'agency':
      return agencyDetail(pool, rest, names);
    case 'team':
      return teamDetail(pool, rest, names);
    case 'rule':
      return ruleDetail(pool, rest, names);
    case 'slip':
      return slipDetail(pool, rest, names);
    case 'job':
      return jobDetail(pool, rest, names);
    case 'export':
      return exportDetail(pool, rest, names, options.includeAuthAccess);
    case 'sys':
      return sysDetail(pool, rest, names, options.includeAuthAccess);
    default:
      return null;
  }
}
