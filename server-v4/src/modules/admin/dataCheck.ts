// admin-area-upgrade B4 (design 5.4): kiem tra du lieu ban dem luc 02:30 va khi
// bam "Kiem tra lai du lieu". Ket qua luu trong config_documents duoi khoa co dinh;
// overview chi doc ket qua da luu, khong bao gio chay kiem tra trong request.
//
// "Da nghi" = team_members.left_on da dat va khong sau hom nay (Asia/Ho_Chi_Minh).
// import_member_id/export_member_id/staff_member_id tro khoa chinh team_members.id.

import cron from 'node-cron';

import { normalizeName } from '../../../../packages/domain/src/reportingLegacySupport.js';
import type { Queryable } from './logSources/index.js';

export const DATA_CHECK_CONFIG_KEY = 'admin_data_check_v1';
export const DATA_CHECK_CRON = '30 2 * * *';
const SAMPLE_CAP = 10;

export type DataCheckFinding = {
  id: string;
  count: number;
  sample: string[];
};

export type DataCheckResult = {
  ranAt: string;
  findings: DataCheckFinding[];
};

type TimeOpts = {
  now?: () => number;
  vietnamToday?: () => string;
};

function defaultToday(): string {
  // Hom nay theo gio Viet Nam (server co the chay o mui gio khac).
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function todayOf(opts: TimeOpts): string {
  return opts.vietnamToday ? opts.vietnamToday() : defaultToday();
}

function shiftDays(ymd: string, days: number): string {
  const base = new Date(`${ymd}T00:00:00Z`).getTime();
  return new Date(base + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function asCount(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((entry) => `${entry ?? ''}`.trim()).filter(Boolean);
  }
  if (typeof value === 'string' && value.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(value);
      return asStringArray(parsed);
    } catch {
      return [];
    }
  }
  return [];
}

// ---------------------------------------------------------------------------
// check-mst-departed: cac dong MST dang hieu luc co nguoi phu trach (nhap hoac
// xuat) da nghi. Dem theo tax_code vi mot MST chi co mot dong current.
// ---------------------------------------------------------------------------

const CHECK_MST_DEPARTED_SQL =
  'SELECT count(DISTINCT ma.tax_code) AS count, ' +
  'array_agg(DISTINCT ma.tax_code ORDER BY ma.tax_code) AS sample ' +
  'FROM mst_assignments ma ' +
  'LEFT JOIN team_members im ON im.id = ma.import_member_id ' +
  'LEFT JOIN team_members em ON em.id = ma.export_member_id ' +
  'WHERE ma.valid_during @> $1::date ' +
  'AND ( ' +
  '  (im.left_on IS NOT NULL AND im.left_on <= $1::date) ' +
  '  OR (em.left_on IS NOT NULL AND em.left_on <= $1::date) ' +
  ')';

async function checkMstDeparted(pool: Queryable, today: string): Promise<DataCheckFinding> {
  const result = await pool.query(CHECK_MST_DEPARTED_SQL, [today]);
  const row = result.rows?.[0] ?? {};
  return {
    id: 'check-mst-departed',
    count: asCount(row.count),
    sample: asStringArray(row.sample).slice(0, SAMPLE_CAP),
  };
}

// ---------------------------------------------------------------------------
// check-decl-unknown-staff: to khai 90 ngay gan nhat co ten snapshot khong khop
// ten hay alias nao trong To doi (so khong phan biet dau, hoa thuong).
// Ten/alias la bang nho nen keo ve JS de dung normalizeName cua domain.
// ---------------------------------------------------------------------------

const READ_STAFF_NAMES_SQL = 'SELECT full_name, aliases FROM team_members';

const READ_DECL_STAFF_COUNTS_SQL =
  'SELECT staff_name_snapshot AS staff_name, count(*) AS n FROM declarations ' +
  'WHERE deleted_at IS NULL ' +
  "AND staff_name_snapshot IS NOT NULL AND btrim(staff_name_snapshot) <> '' " +
  'AND declared_at >= $1::date ' +
  'GROUP BY staff_name_snapshot';

async function checkDeclUnknownStaff(pool: Queryable, today: string): Promise<DataCheckFinding> {
  const since = shiftDays(today, -90);
  const [staffResult, declResult] = await Promise.all([
    pool.query(READ_STAFF_NAMES_SQL),
    pool.query(READ_DECL_STAFF_COUNTS_SQL, [since]),
  ]);

  const knownKeys = new Set<string>();
  for (const row of staffResult.rows ?? []) {
    const nameKey = normalizeName(`${row.full_name ?? ''}`);
    if (nameKey) {
      knownKeys.add(nameKey);
    }
    for (const alias of asStringArray(row.aliases)) {
      const aliasKey = normalizeName(alias);
      if (aliasKey) {
        knownKeys.add(aliasKey);
      }
    }
  }

  let count = 0;
  const sample: string[] = [];
  for (const row of declResult.rows ?? []) {
    const staffName = `${row.staff_name ?? ''}`.trim();
    if (!staffName) {
      continue;
    }
    if (knownKeys.has(normalizeName(staffName))) {
      continue;
    }
    count += asCount(row.n);
    if (!sample.includes(staffName) && sample.length < SAMPLE_CAP) {
      sample.push(staffName);
    }
  }
  return { id: 'check-decl-unknown-staff', count, sample };
}

// ---------------------------------------------------------------------------
// check-slips-departed: phieu diem cho duyet cua nhan vien da nghi.
// ---------------------------------------------------------------------------

const CHECK_SLIPS_DEPARTED_SQL =
  'SELECT count(*) AS count, ' +
  'array_agg(DISTINCT tm.full_name ORDER BY tm.full_name) AS sample ' +
  'FROM kpi_adjustments ka ' +
  'JOIN team_members tm ON tm.id = ka.staff_member_id ' +
  "WHERE ka.status = 'pending' AND ka.deleted_at IS NULL " +
  'AND tm.left_on IS NOT NULL AND tm.left_on <= $1::date';

async function checkSlipsDeparted(pool: Queryable, today: string): Promise<DataCheckFinding> {
  const result = await pool.query(CHECK_SLIPS_DEPARTED_SQL, [today]);
  const row = result.rows?.[0] ?? {};
  return {
    id: 'check-slips-departed',
    count: asCount(row.count),
    sample: asStringArray(row.sample).slice(0, SAMPLE_CAP),
  };
}

// ---------------------------------------------------------------------------
// Runner: chay ca 3 checks song song; mot check loi lam ca lan chay loi (de lich
// ghi nhan va ket qua cu duoc giu nguyen — khong ghi de bang ket qua thieu).
// ---------------------------------------------------------------------------

export async function runDataChecks(pool: Queryable, opts: TimeOpts = {}): Promise<DataCheckResult> {
  const today = todayOf(opts);
  const [mstDeparted, declUnknownStaff, slipsDeparted] = await Promise.all([
    checkMstDeparted(pool, today),
    checkDeclUnknownStaff(pool, today),
    checkSlipsDeparted(pool, today),
  ]);
  return {
    ranAt: new Date(opts.now ? opts.now() : Date.now()).toISOString(),
    findings: [mstDeparted, declUnknownStaff, slipsDeparted],
  };
}

// ---------------------------------------------------------------------------
// Luu/doc ket qua trong config_documents.
// ---------------------------------------------------------------------------

const UPSERT_DATA_CHECK_SQL =
  'INSERT INTO config_documents (config_key, document) ' +
  'VALUES ($1, $2::jsonb) ' +
  'ON CONFLICT (config_key) DO UPDATE SET document = EXCLUDED.document';

export async function writeStoredDataCheck(pool: Queryable, result: DataCheckResult): Promise<void> {
  await pool.query(UPSERT_DATA_CHECK_SQL, [DATA_CHECK_CONFIG_KEY, JSON.stringify(result)]);
}

const READ_DATA_CHECK_SQL = 'SELECT document FROM config_documents WHERE config_key = $1';

function parseStoredDocument(raw: unknown): DataCheckResult | null {
  let document = raw;
  if (typeof document === 'string') {
    try {
      document = JSON.parse(document);
    } catch {
      return null;
    }
  }
  if (!document || typeof document !== 'object') {
    return null;
  }
  const candidate = document as { ranAt?: unknown; findings?: unknown };
  if (typeof candidate.ranAt !== 'string' || !Array.isArray(candidate.findings)) {
    return null;
  }
  const findings: DataCheckFinding[] = [];
  for (const entry of candidate.findings) {
    if (!entry || typeof entry !== 'object') {
      return null;
    }
    const finding = entry as { id?: unknown; count?: unknown; sample?: unknown };
    if (typeof finding.id !== 'string' || !Number.isFinite(Number(finding.count))) {
      return null;
    }
    findings.push({
      id: finding.id,
      count: Number(finding.count),
      sample: asStringArray(finding.sample),
    });
  }
  return { ranAt: candidate.ranAt, findings };
}

export async function readStoredDataCheck(pool: Queryable): Promise<DataCheckResult | null> {
  const result = await pool.query(READ_DATA_CHECK_SQL, [DATA_CHECK_CONFIG_KEY]);
  const row = result.rows?.[0];
  if (!row) {
    return null;
  }
  return parseStoredDocument(row.document);
}

// ---------------------------------------------------------------------------
// Lich 02:30 hang ngay (node-cron, nhu backup). Tra ve handle co stop() cho dispose.
// ---------------------------------------------------------------------------

type CronLike = {
  schedule(expression: string, fn: () => void | Promise<void>): { stop(): void };
};

export type NightlyDataCheckHandle = {
  stop(): void;
  runNow(): Promise<void>;
};

export function createNightlyDataCheck(options: {
  pool: Queryable;
  cron?: CronLike;
  vietnamToday?: () => string;
  logError?: (message: string, error: unknown) => void;
}): NightlyDataCheckHandle {
  const run = async (): Promise<void> => {
    try {
      const result = await runDataChecks(options.pool, { vietnamToday: options.vietnamToday });
      await writeStoredDataCheck(options.pool, result);
    } catch (error) {
      const log = options.logError ?? ((message, err) => console.error(message, err));
      log('nightly data check failed', error);
    }
  };

  const cronLike: CronLike = options.cron ?? (cron as unknown as CronLike);
  const job = cronLike.schedule(DATA_CHECK_CRON, run);

  return {
    stop() {
      job?.stop();
    },
    runNow: run,
  };
}
