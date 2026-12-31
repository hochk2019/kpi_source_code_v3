import { existsSync } from 'node:fs';

import Database from 'better-sqlite3';
import cron from 'node-cron';
import cronstrue from 'cronstrue';
import 'cronstrue/locales/vi.js';

import { openSecret, sealSecret } from '../../config/secretBox.js';
import { normalizeMst, normalizeStr } from '../../legacy/legacy-normalizers.js';

export type EcusScheduleMode = 'minutes' | 'hours' | 'daily' | 'custom';

export type EcusSchedulePreset = {
  mode: EcusScheduleMode;
  value: number;
  time: string;
  cron: string;
};

export type EcusSyncConnectionConfig = {
  server?: string;
  database?: string;
  user?: string;
  password?: string;
  port?: number;
  connectionTimeout?: number;
  requestTimeout?: number;
  hasPassword?: boolean;
  options: {
    encrypt: boolean;
    trustServerCertificate: boolean;
    enableArithAbort: boolean;
    [key: string]: unknown;
  };
  pool?: Record<string, unknown>;
  [key: string]: unknown;
};

export type EcusConnectionProfile = {
  id: string;
  name: string;
  connection: EcusSyncConnectionConfig;
  updatedAt: string | null;
  updatedBy: string | null;
};

export type EcusProfileView = {
  id: string;
  name: string;
  isActive: boolean;
  connection: EcusSyncConnectionConfig;
  updatedAt: string | null;
  updatedBy: string | null;
};

export const MAX_ECUS_CONNECTION_PROFILES = 10;

export type EcusAutoSyncConfig = {
  everyMinutes: number;
  workStart: string;
  workEnd: string;
  workDays: number[];
  nightlyTime: string;
  dayWindowDays: number;
  nightWindowDays: number;
  inventoryMonths: number;
  lateGraceDays: number;
  lateTrackingSince: string;
};

export type EcusSyncConfigDocument = {
  enabled: boolean;
  schedule: string;
  schedulePreset: EcusSchedulePreset;
  rangeDays: number;
  preferMonthFirst: boolean;
  batchSize: number;
  includeTaxCodes: string[];
  excludeTaxCodes: string[];
  connection: EcusSyncConnectionConfig;
  profiles: EcusConnectionProfile[];
  activeProfileId: string;
  query: string;
  auto: EcusAutoSyncConfig;
  updatedAt?: string | null;
  updatedBy?: string | null;
  [key: string]: unknown;
};

export const DEFAULT_ECUS_AUTO_SYNC: EcusAutoSyncConfig = Object.freeze({
  everyMinutes: 30,
  workStart: '07:00',
  workEnd: '19:00',
  workDays: [1, 2, 3, 4, 5, 6],
  nightlyTime: '03:00',
  dayWindowDays: 2,
  nightWindowDays: 7,
  inventoryMonths: 13,
  lateGraceDays: 3,
  lateTrackingSince: '',
}) as EcusAutoSyncConfig;

export const ECUS_SYNC_CONFIG_STORAGE_KEY = 'ecus_sync_config_v1';

export const DEFAULT_ECUS_SCHEDULE_PRESET: EcusSchedulePreset = Object.freeze({
  mode: 'daily',
  value: 1,
  time: '03:00',
  cron: '0 3 * * *',
});

export const DEFAULT_REQUEST_TIMEOUT = 120;
export const MIN_REQUEST_TIMEOUT = 10;
export const MAX_REQUEST_TIMEOUT = 600;

export const DEFAULT_ECUS_CONNECTION = Object.freeze({
  server: 'Server',
  database: 'ECUS5VNACCS',
  user: 'sa',
  password: '',
  requestTimeout: DEFAULT_REQUEST_TIMEOUT,
  options: {
    encrypt: false,
    trustServerCertificate: true,
    enableArithAbort: true,
  },
}) satisfies EcusSyncConnectionConfig;

const SCHEDULE_VALUE_LIMITS = Object.freeze({
  minutes: { min: 1, max: 60 },
  hours: { min: 1, max: 24 },
  daily: { min: 1, max: 31 },
});

const ECUS_LINE_CODE3_EXPR =
  'LEFT(UPPER(LTRIM(RTRIM(CAST(h.TS_XNK_MA_BT AS nvarchar(10))))), 3)';

const DEFAULT_ECUS_CO_BLACKLIST = Object.freeze(['B01', 'B02', 'B03', 'B30']);

function normalizeEcusCoCodeForSql(value: unknown): string {
  const normalized = String(value ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/gu, '');
  if (!normalized) {
    return '';
  }
  return normalized.slice(0, 3);
}

function normalizeEcusCoCodeSqlList(input: unknown): string[] {
  if (!Array.isArray(input)) {
    return [];
  }

  const seen = new Set<string>();
  const codes: string[] = [];
  for (const entry of input) {
    const code = normalizeEcusCoCodeForSql(entry);
    if (!code || seen.has(code)) {
      continue;
    }
    seen.add(code);
    codes.push(code);
  }
  return codes;
}

function formatEcusCoSqlInList(codes: readonly string[]): string {
  return codes.map((code) => `'${code}'`).join(', ');
}

function buildEcusCoCountNumSql(coCodes?: { whitelist?: unknown; blacklist?: unknown } | null): string[] {
  const whitelist = normalizeEcusCoCodeSqlList(coCodes?.whitelist);
  if (whitelist.length > 0) {
    return [
      `    SUM(CASE WHEN ${ECUS_LINE_CODE3_EXPR} IN (${formatEcusCoSqlInList(whitelist)}) THEN 1 ELSE 0 END) AS co_count_num`,
    ];
  }

  let blacklist = normalizeEcusCoCodeSqlList(coCodes?.blacklist);
  if (blacklist.length === 0) {
    blacklist = [...DEFAULT_ECUS_CO_BLACKLIST];
  }

  return [
    `    SUM(CASE WHEN ${ECUS_LINE_CODE3_EXPR} LIKE 'B%'`,
    `              AND ${ECUS_LINE_CODE3_EXPR} NOT IN (${formatEcusCoSqlInList(blacklist)})`,
    '             THEN 1 ELSE 0 END) AS co_count_num',
  ];
}

type BuildDefaultEcusQueryOptions = {
  includePhanLuong?: boolean;
  includeSourceId?: boolean;
};

export function buildDefaultEcusQuery(
  coCodes?: { whitelist?: unknown; blacklist?: unknown } | null,
  options: BuildDefaultEcusQueryOptions = {},
): string {
  const includePhanLuong = options.includePhanLuong !== false;
  const coCountLines = buildEcusCoCountNumSql(coCodes);
  const mdBasePluongLine = "    LTRIM(RTRIM(md.PLUONG)) AS pluong_seed";
  const lpBaseTail = includePhanLuong ? "    CAST(N'' AS nvarchar(50)) AS pluong_seed" : null;
  const tenHqOuterLine = includePhanLuong
    ? "  ISNULL(LTRIM(RTRIM(md.TEN_HQ)), N'') AS ten_hq,"
    : "  ISNULL(LTRIM(RTRIM(md.TEN_HQ)), N'') AS ten_hq";
  const phanLuongOuterLine = includePhanLuong
    ? "  ISNULL(LTRIM(RTRIM(md.PLUONG)), N'') AS phan_luong"
    : null;
  return [
    'WITH base AS (',
    '  SELECT',
    '    lp._DTokhaiMDID AS md_id,',
    '    CAST(lp.So_TK AS nvarchar(50)) AS so_tk,',
    '    CAST(lp.Ngay_DK AS date) AS ngay_dang_ky,',
    '    LTRIM(RTRIM(lp.Ma_LH)) AS loai_hinh,',
    '    LTRIM(RTRIM(lp.Ma_DN)) AS mst,',
    ...(lpBaseTail ? ['    LTRIM(RTRIM(lp.TEN_DV)) AS cong_ty,', lpBaseTail] : ['    LTRIM(RTRIM(lp.TEN_DV)) AS cong_ty']),
    '  FROM dbo.DTBLP AS lp',
    '  WHERE lp.Ngay_DK >= @from AND lp.Ngay_DK <= @to',
    '  UNION ALL',
    '  SELECT',
    '    md._DToKhaiMDID AS md_id,',
    '    CAST(md.SOTK AS nvarchar(50)) AS so_tk,',
    '    CAST(md.NGAY_DK AS date) AS ngay_dang_ky,',
    '    LTRIM(RTRIM(md.MA_LH)) AS loai_hinh,',
    '    LTRIM(RTRIM(md.MA_DV)) AS mst,',
    ...(includePhanLuong
      ? [
          "    LTRIM(RTRIM(COALESCE(NULLIF(md.[_Ten_DV_L1], ''), NULLIF(md.[_Ten_DV_L2], ''), NULLIF(md.[_Ten_DV_L3], ''), NULLIF(md.TEN_HQ, ''), md.MA_DV))) AS cong_ty,",
          mdBasePluongLine,
        ]
      : [
          "    LTRIM(RTRIM(COALESCE(NULLIF(md.[_Ten_DV_L1], ''), NULLIF(md.[_Ten_DV_L2], ''), NULLIF(md.[_Ten_DV_L3], ''), NULLIF(md.TEN_HQ, ''), md.MA_DV))) AS cong_ty",
        ]),
    '  FROM dbo.DTOKHAIMD AS md',
    '  LEFT HASH JOIN (SELECT DISTINCT lp2._DTokhaiMDID AS md_id FROM dbo.DTBLP AS lp2) AS lpx ON lpx.md_id = md._DToKhaiMDID',
    '  WHERE md.NGAY_DK >= @from AND md.NGAY_DK <= @to',
    '    AND lpx.md_id IS NULL',
    '), item_agg AS (',
    '  SELECT',
    '    h._DToKhaiMDID AS md_id,',
    '    COUNT(*) AS muc_hang,',
    ...coCountLines,
    '  FROM (SELECT DISTINCT b.md_id FROM base AS b) AS ids',
    '  INNER HASH JOIN dbo.DHANGMDDK AS h ON h._DToKhaiMDID = ids.md_id',
    '  GROUP BY h._DToKhaiMDID',
    ')',
    'SELECT',
    ...(options.includeSourceId !== false ? ['  md._DToKhaiMDID AS ecus_source_id,'] : []),
    '  src.so_tk,',
    '  src.ngay_dang_ky,',
    '  src.loai_hinh,',
    '  src.mst,',
    "  LTRIM(RTRIM(COALESCE(src.cong_ty, NULLIF(md.[_Ten_DV_L1], ''), NULLIF(md.[_Ten_DV_L2], ''), NULLIF(md.[_Ten_DV_L3], ''), NULLIF(md.TEN_HQ, ''), md.MA_DV))) AS cong_ty,",
    '  ISNULL(items.muc_hang, 0) AS muc_hang,',
    '  ISNULL(licenses.license_count, 0) AS license_count,',
    "  ISNULL(licenses.license_codes, N'') AS license_codes,",
    '  ISNULL(items.co_count_num, 0) AS co_count_num,',
    '  ISNULL(LTRIM(RTRIM(md.MA_HQ)), N\'\') AS ma_hq,',
    tenHqOuterLine,
    ...(phanLuongOuterLine ? [phanLuongOuterLine] : []),
    'FROM base AS src',
    'LEFT JOIN dbo.DTOKHAIMD AS md ON md._DToKhaiMDID = src.md_id',
    'LEFT HASH JOIN dbo.DTOKHAIMD_VNACCS2 AS md2 ON md2._DToKhaiMDID = src.md_id',
    'LEFT HASH JOIN item_agg AS items ON items.md_id = src.md_id',
    'OUTER APPLY (',
    '  SELECT',
    '    COUNT(*) AS license_count,',
    '    STUFF((',
    "      SELECT ',' + codes2.code",
    '      FROM (',
    '        SELECT DISTINCT LTRIM(RTRIM(code)) AS code',
    '        FROM (',
    '          SELECT md.MA_GP AS code',
    '          UNION ALL SELECT md2.MA_GP2',
    '          UNION ALL SELECT md2.MA_GP3',
    '          UNION ALL SELECT md2.MA_GP4',
    '          UNION ALL SELECT md2.MA_GP5',
    '        ) AS raw_codes2',
    "        WHERE LTRIM(RTRIM(code)) <> ''",
    '      ) AS codes2',
    "      FOR XML PATH(''), TYPE",
    "    ).value('.', 'nvarchar(max)'), 1, 1, '') AS license_codes",
    '  FROM (',
    '    SELECT DISTINCT LTRIM(RTRIM(code)) AS code',
    '    FROM (',
    '      SELECT md.MA_GP AS code',
    '      UNION ALL SELECT md2.MA_GP2',
    '      UNION ALL SELECT md2.MA_GP3',
    '      UNION ALL SELECT md2.MA_GP4',
    '      UNION ALL SELECT md2.MA_GP5',
    '    ) AS raw_codes',
    "    WHERE LTRIM(RTRIM(code)) <> ''",
    '  ) AS codes',
    ') AS licenses',
    'ORDER BY src.ngay_dang_ky, src.so_tk',
  ].join('\n');
}

/** Mặc định ngay trước cột phân luồng (lô I); dùng để nâng cấp cấu hình đã lưu. */
export const DEFAULT_ECUS_QUERY_BEFORE_CUSTOMS_CHANNEL = buildDefaultEcusQuery(null, {
  includePhanLuong: false,
  includeSourceId: false,
});

const DEFAULT_ECUS_QUERY_BEFORE_SOURCE_ID = buildDefaultEcusQuery(null, { includeSourceId: false });
export const DEFAULT_ECUS_QUERY = buildDefaultEcusQuery(null);

function collapseEcusQueryText(query: string): string {
  return query.replace(/\s+/g, ' ').trim();
}

export function isLegacyDefaultEcusQuery(query: string): boolean {
  const collapsed = collapseEcusQueryText(query);
  if (collapsed === collapseEcusQueryText(DEFAULT_ECUS_QUERY_BEFORE_CUSTOMS_CHANNEL)
    || collapsed === collapseEcusQueryText(DEFAULT_ECUS_QUERY_BEFORE_SOURCE_ID)) {
    return true;
  }
  return (
    collapsed.includes('FROM dbo.DTBLP AS lp') &&
    collapsed.includes(') AS items') &&
    collapsed.includes(') AS co_counts')
  );
}

export function createDefaultEcusSyncConfig(
  options: {
    connectionDefaults?: Partial<EcusSyncConnectionConfig>;
  } = {},
): EcusSyncConfigDocument {
  const connection = buildConnectionDefaults(options.connectionDefaults);
  const profileConnection = cloneEcusConnection(connection);
  return {
    enabled: false,
    schedule: DEFAULT_ECUS_SCHEDULE_PRESET.cron,
    schedulePreset: { ...DEFAULT_ECUS_SCHEDULE_PRESET },
    rangeDays: 1,
    preferMonthFirst: false,
    batchSize: 500,
    includeTaxCodes: [],
    excludeTaxCodes: [],
    connection: cloneEcusConnection(profileConnection),
    profiles: [
      {
        id: 'default',
        name: 'Mặc định',
        connection: profileConnection,
        updatedAt: null,
        updatedBy: null,
      },
    ],
    activeProfileId: 'default',
    query: DEFAULT_ECUS_QUERY,
    auto: { ...DEFAULT_ECUS_AUTO_SYNC, workDays: [...DEFAULT_ECUS_AUTO_SYNC.workDays] },
    updatedAt: null,
    updatedBy: null,
  };
}

export function normalizeEcusSyncConfig(
  value: unknown,
  options: {
    connectionDefaults?: Partial<EcusSyncConnectionConfig>;
  } = {},
): EcusSyncConfigDocument {
  const source = isRecord(value) ? value : {};
  const defaults = createDefaultEcusSyncConfig(options);
  const connectionSource = isRecord(source.connection) ? source.connection : {};
  const schedulePresetBase = resolveSchedulePresetFromConfig(source, defaults.schedulePreset);
  const schedule =
    schedulePresetBase.mode === 'custom'
      ? normalizeCronExpression(source.schedule ?? schedulePresetBase.cron ?? defaults.schedule)
      : buildCronFromPreset(schedulePresetBase, defaults.schedule) ||
        normalizeCronExpression(source.schedule) ||
        defaults.schedule;
  const normalizedSchedule = normalizeCronExpression(schedule) || defaults.schedule;
  const rootConnection = normalizeStoredConnection(connectionSource, defaults.connection);
  const resolvedProfiles = resolveEcusProfiles(source, rootConnection, defaults.connection);

  return {
    ...defaults,
    ...source,
    enabled: source.enabled === true,
    schedule: normalizedSchedule,
    schedulePreset: {
      ...normalizeSchedulePreset({ ...schedulePresetBase, cron: normalizedSchedule }, defaults.schedulePreset),
      cron: normalizedSchedule,
    },
    rangeDays: normalizePositiveInteger(source.rangeDays, defaults.rangeDays, { min: 1 }),
    preferMonthFirst: source.preferMonthFirst === true,
    batchSize: normalizePositiveInteger(source.batchSize, defaults.batchSize, { min: 1 }),
    includeTaxCodes: normalizeEcusTaxCodeList(source.includeTaxCodes),
    excludeTaxCodes: normalizeEcusTaxCodeList(source.excludeTaxCodes),
    connection: resolvedProfiles.connection,
    profiles: resolvedProfiles.profiles,
    activeProfileId: resolvedProfiles.activeProfileId,
    query: resolveNormalizedEcusQuery(source.query, defaults.query),
    auto: normalizeAutoSyncConfig(source.auto),
    updatedAt: normalizeOptionalText(source.updatedAt),
    updatedBy: normalizeOptionalText(source.updatedBy),
  };
}

const AUTO_SYNC_EVERY_MINUTES_OPTIONS = new Set([15, 30, 60, 120]);

function isValidTimeHHmm(value: unknown): value is string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/u.test(value);
}

function isValidDateYyyyMmDd(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/u.test(value);
}

function normalizeAutoIntInRange(value: unknown, min: number, max: number, fallback: number): number {
  const parsed = typeof value === 'number' ? value : Number.NaN;
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return fallback;
  }

  return Math.floor(parsed);
}

export function normalizeAutoSyncConfig(value: unknown): EcusAutoSyncConfig {
  const source = isRecord(value) ? value : {};
  const defaults = DEFAULT_ECUS_AUTO_SYNC;

  const everyMinutes =
    typeof source.everyMinutes === 'number' && AUTO_SYNC_EVERY_MINUTES_OPTIONS.has(source.everyMinutes)
      ? source.everyMinutes
      : defaults.everyMinutes;

  let workStart = isValidTimeHHmm(source.workStart) ? source.workStart : defaults.workStart;
  let workEnd = isValidTimeHHmm(source.workEnd) ? source.workEnd : defaults.workEnd;
  if (workStart >= workEnd) {
    workStart = defaults.workStart;
    workEnd = defaults.workEnd;
  }

  let workDays: number[] = [];
  if (Array.isArray(source.workDays)) {
    const seen = new Set<number>();
    for (const entry of source.workDays) {
      if (typeof entry === 'number' && Number.isInteger(entry) && entry >= 1 && entry <= 7 && !seen.has(entry)) {
        seen.add(entry);
        workDays.push(entry);
      }
    }
  }
  if (workDays.length === 0) {
    workDays = [...defaults.workDays];
  }

  const nightlyTime =
    source.nightlyTime === '' || isValidTimeHHmm(source.nightlyTime) ? (source.nightlyTime as string) : defaults.nightlyTime;

  return {
    everyMinutes,
    workStart,
    workEnd,
    workDays,
    nightlyTime,
    dayWindowDays: normalizeAutoIntInRange(source.dayWindowDays, 1, 7, defaults.dayWindowDays),
    nightWindowDays: normalizeAutoIntInRange(source.nightWindowDays, 1, 31, defaults.nightWindowDays),
    inventoryMonths: normalizeAutoIntInRange(source.inventoryMonths, 1, 24, defaults.inventoryMonths),
    lateGraceDays: normalizeAutoIntInRange(source.lateGraceDays, 0, 15, defaults.lateGraceDays),
    lateTrackingSince:
      source.lateTrackingSince === '' || isValidDateYyyyMmDd(source.lateTrackingSince)
        ? (source.lateTrackingSince as string)
        : defaults.lateTrackingSince,
  };
}

export function mergeEcusSyncConfig(
  currentValue: unknown,
  patchValue: unknown,
  options: {
    preservePassword?: boolean;
    connectionDefaults?: Partial<EcusSyncConnectionConfig>;
  } = {},
): EcusSyncConfigDocument {
  const current = normalizeEcusSyncConfig(currentValue, options);
  const patch = isRecord(patchValue) ? patchValue : {};
  const connectionPatch = isRecord(patch.connection) ? patch.connection : {};
  const connectionOptionsPatch = isRecord(connectionPatch.options) ? connectionPatch.options : {};
  const nextConnection = {
    ...current.connection,
    ...connectionPatch,
    options: {
      ...current.connection.options,
      ...connectionOptionsPatch,
    },
  };

  if (options.preservePassword === true && !hasOwn(connectionPatch, 'password')) {
    nextConnection.password = current.connection.password || '';
  } else {
    nextConnection.password = normalizeSecret(connectionPatch.password);
  }

  nextConnection.hasPassword =
    Boolean(nextConnection.password) ||
    connectionPatch.hasPassword === true ||
    current.connection.hasPassword === true;

  const schedulePresetInput = hasOwn(patch, 'schedulePreset')
    ? patch.schedulePreset
    : {
        mode: patch.scheduleMode,
        value: patch.scheduleValue,
        time: patch.scheduleTime,
        cron: patch.schedule,
      };
  let schedulePreset = normalizeSchedulePreset(schedulePresetInput, current.schedulePreset);
  let schedule =
    schedulePreset.mode === 'custom'
      ? normalizeCronExpression(patch.schedule ?? schedulePreset.cron ?? current.schedule)
      : buildCronFromPreset(schedulePreset, current.schedule) || current.schedule;
  schedule = normalizeCronExpression(schedule) || current.schedule;
  schedulePreset = { ...schedulePreset, cron: schedule };

  const next = normalizeEcusSyncConfig(
    {
      ...current,
      ...patch,
      enabled: patch.enabled !== undefined ? patch.enabled === true : current.enabled,
      schedule,
      schedulePreset,
      rangeDays: hasOwn(patch, 'rangeDays') ? patch.rangeDays : current.rangeDays,
      preferMonthFirst:
        patch.preferMonthFirst !== undefined ? patch.preferMonthFirst === true : current.preferMonthFirst,
      batchSize: hasOwn(patch, 'batchSize') ? patch.batchSize : current.batchSize,
      includeTaxCodes: hasOwn(patch, 'includeTaxCodes') ? patch.includeTaxCodes : current.includeTaxCodes,
      excludeTaxCodes: hasOwn(patch, 'excludeTaxCodes') ? patch.excludeTaxCodes : current.excludeTaxCodes,
      query: hasOwn(patch, 'query') ? patch.query : current.query,
      connection: nextConnection,
      profiles: current.profiles.map((profile) =>
        profile.id === current.activeProfileId ? { ...profile, connection: nextConnection } : profile,
      ),
      auto: hasOwn(patch, 'auto')
        ? { ...current.auto, ...(isRecord(patch.auto) ? patch.auto : {}) }
        : current.auto,
    },
    options,
  );

  delete next.scheduleMode;
  delete next.scheduleValue;
  delete next.scheduleTime;
  delete next.scheduleDescription;

  return next;
}

export const ECUS_PASSWORD_UNREADABLE_MESSAGE =
  'Mật khẩu ECUS đã lưu không giải mã được (khóa mã hóa đã thay đổi). Hãy nhập lại mật khẩu ở Cấu hình nguồn → Kết nối ECUS.';

export function sealEcusConfigSecrets(doc: EcusSyncConfigDocument): EcusSyncConfigDocument {
  const sealConnection = (connection: EcusSyncConnectionConfig): EcusSyncConnectionConfig => ({
    ...connection,
    password: sealSecret(connection.password ?? ''),
    options: { ...connection.options },
  });
  return {
    ...doc,
    connection: sealConnection(doc.connection),
    profiles: doc.profiles.map((profile) => ({
      ...profile,
      connection: sealConnection(profile.connection),
    })),
    includeTaxCodes: [...doc.includeTaxCodes],
    excludeTaxCodes: [...doc.excludeTaxCodes],
  };
}

export function openEcusConnectionSecrets(
  config: EcusSyncConfigDocument,
): { ok: true; config: EcusSyncConfigDocument } | { ok: false; reason: 'bad_key' | 'malformed' } {
  const opened = openSecret(config.connection?.password ?? '');
  if (!opened.ok) {
    return { ok: false, reason: opened.reason };
  }
  return {
    ok: true,
    config: {
      ...config,
      connection: {
        ...config.connection,
        password: opened.value,
        options: { ...config.connection.options },
      },
    },
  };
}

export function formatEcusSyncConfigForClient(
  value: unknown,
  options: {
    connectionDefaults?: Partial<EcusSyncConnectionConfig>;
  } = {},
): Omit<EcusSyncConfigDocument, 'profiles'> & {
  scheduleMode: EcusScheduleMode;
  scheduleValue: number;
  scheduleTime: string;
  scheduleDescription: string;
  activeProfile: { id: string; name: string };
  profiles: EcusProfileView[];
} {
  const source = normalizeEcusSyncConfig(value, options);
  const derivedPreset = deriveSchedulePreset(source.schedule, source.schedulePreset);
  const schedulePreset = {
    ...normalizeSchedulePreset(source.schedulePreset || derivedPreset, derivedPreset),
    cron: normalizeCronExpression(source.schedulePreset?.cron || source.schedule) || source.schedule,
  };
  const connection = {
    ...source.connection,
    requestTimeout: source.connection.requestTimeout ?? DEFAULT_REQUEST_TIMEOUT,
    options: {
      ...source.connection.options,
    },
  };

  connection.hasPassword =
    Boolean(connection.password) || connection.hasPassword === true || source.connection?.hasPassword === true;
  connection.password = '';
  const activeProfile = source.profiles.find((profile) => profile.id === source.activeProfileId) ?? source.profiles[0];

  return {
    ...source,
    connection,
    profiles: source.profiles.map((profile) => formatEcusProfileView(profile, profile.id === source.activeProfileId)),
    activeProfile: { id: activeProfile?.id ?? source.activeProfileId, name: activeProfile?.name ?? '' },
    schedulePreset,
    scheduleMode: schedulePreset.mode,
    scheduleValue: schedulePreset.value,
    scheduleTime: schedulePreset.time,
    scheduleDescription: describeCronExpression(source.schedule),
    includeTaxCodes: [...source.includeTaxCodes],
    excludeTaxCodes: [...source.excludeTaxCodes],
  };
}

export function normalizeEcusTaxCodeList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const entry of value) {
    const next = normalizeMst(entry);
    if (!next || seen.has(next)) {
      continue;
    }

    seen.add(next);
    normalized.push(next);
  }

  return normalized;
}

export function readLegacyEcusSyncConfig(dbFile: string | null): Record<string, unknown> | null {
  if (!dbFile || dbFile === ':memory:' || !existsSync(dbFile)) {
    return null;
  }

  let database: Database | null = null;
  try {
    database = new Database(dbFile, {
      readonly: true,
      fileMustExist: true,
    });
    const row = database
      .prepare('SELECT value FROM kv_store WHERE key = ? LIMIT 1')
      .get(ECUS_SYNC_CONFIG_STORAGE_KEY) as { value?: unknown } | undefined;

    if (typeof row?.value !== 'string' || !row.value.trim()) {
      return null;
    }

    const parsed = safeParse<Record<string, unknown> | null>(row.value, null);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  } finally {
    database?.close();
  }
}

export function normalizeEcusProfileName(value: unknown): string | null {
  const name = normalizeStr(value);
  if (name.length < 1 || name.length > 60) {
    return null;
  }
  return name;
}

export function ecusProfileNamesEqual(left: string, right: string): boolean {
  return left.toLocaleLowerCase('vi') === right.toLocaleLowerCase('vi');
}

function cloneEcusConnection(connection: EcusSyncConnectionConfig): EcusSyncConnectionConfig {
  return {
    ...connection,
    options: { ...connection.options },
  };
}

function normalizeStoredConnection(
  value: unknown,
  defaults: EcusSyncConnectionConfig,
): EcusSyncConnectionConfig {
  const connectionSource = isRecord(value) ? value : {};
  const connectionOptionsSource = isRecord(connectionSource.options) ? connectionSource.options : {};
  const password = normalizeSecret(connectionSource.password ?? defaults.password);
  return {
    ...defaults,
    ...connectionSource,
    password,
    hasPassword: Boolean(password) || connectionSource.hasPassword === true || defaults.hasPassword === true,
    requestTimeout: normalizeRequestTimeout(connectionSource.requestTimeout),
    options: {
      ...defaults.options,
      ...connectionOptionsSource,
    },
  };
}

function normalizeProfileRecord(
  value: unknown,
  connectionDefaults: EcusSyncConnectionConfig,
): EcusConnectionProfile | null {
  if (!isRecord(value)) {
    return null;
  }
  const id = normalizeStr(value.id);
  const name = normalizeStr(value.name);
  if (!id || !name) {
    return null;
  }
  return {
    id,
    name,
    connection: normalizeStoredConnection(value.connection, connectionDefaults),
    updatedAt: normalizeOptionalText(value.updatedAt),
    updatedBy: normalizeOptionalText(value.updatedBy),
  };
}

function resolveEcusProfiles(
  source: Record<string, unknown>,
  rootConnection: EcusSyncConnectionConfig,
  connectionDefaults: EcusSyncConnectionConfig,
): { profiles: EcusConnectionProfile[]; activeProfileId: string; connection: EcusSyncConnectionConfig } {
  const rawProfiles = Array.isArray(source.profiles) ? source.profiles : [];
  const profiles = rawProfiles
    .map((entry) => normalizeProfileRecord(entry, connectionDefaults))
    .filter((entry): entry is EcusConnectionProfile => entry !== null);

  if (profiles.length === 0) {
    const profileConnection = cloneEcusConnection(rootConnection);
    return {
      profiles: [
        {
          id: 'default',
          name: 'Mặc định',
          connection: profileConnection,
          updatedAt: null,
          updatedBy: null,
        },
      ],
      activeProfileId: 'default',
      connection: cloneEcusConnection(profileConnection),
    };
  }

  const requestedId = normalizeStr(source.activeProfileId);
  const active = profiles.find((profile) => profile.id === requestedId) ?? profiles[0];
  return {
    profiles,
    activeProfileId: active.id,
    connection: cloneEcusConnection(active.connection),
  };
}

function formatEcusProfileView(profile: EcusConnectionProfile, isActive: boolean): EcusProfileView {
  const connection = cloneEcusConnection(profile.connection);
  connection.hasPassword = Boolean(connection.password) || connection.hasPassword === true;
  connection.password = '';
  return {
    id: profile.id,
    name: profile.name,
    isActive,
    connection,
    updatedAt: profile.updatedAt,
    updatedBy: profile.updatedBy,
  };
}

function buildConnectionDefaults(
  overrides: Partial<EcusSyncConnectionConfig> | undefined,
): EcusSyncConnectionConfig {
  const source = isRecord(overrides) ? overrides : {};
  const optionsSource = isRecord(source.options) ? source.options : {};
  return {
    ...DEFAULT_ECUS_CONNECTION,
    ...source,
    password: normalizeSecret(source.password ?? DEFAULT_ECUS_CONNECTION.password),
    hasPassword:
      Boolean(normalizeSecret(source.password ?? DEFAULT_ECUS_CONNECTION.password)) ||
      source.hasPassword === true,
    options: {
      ...DEFAULT_ECUS_CONNECTION.options,
      ...optionsSource,
    },
  };
}

function clampScheduleValueForMode(
  mode: EcusScheduleMode,
  rawValue: unknown,
  fallback: number = DEFAULT_ECUS_SCHEDULE_PRESET.value,
): number {
  const limits = SCHEDULE_VALUE_LIMITS[mode as 'minutes' | 'hours' | 'daily'];
  if (!limits) {
    return fallback;
  }

  const parsed = Number.parseInt(`${rawValue ?? ''}`, 10);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.min(Math.max(parsed, limits.min), limits.max);
}

function normalizeScheduleTimeInput(
  value: unknown,
  fallback: string = DEFAULT_ECUS_SCHEDULE_PRESET.time,
): string {
  const base = typeof fallback === 'string' && fallback ? fallback : DEFAULT_ECUS_SCHEDULE_PRESET.time;
  const trimmed = normalizeStr(value);
  if (!trimmed) {
    return base;
  }

  const match = trimmed.match(/^(\d{1,2})(?::(\d{1,2}))?$/u);
  if (!match) {
    return base;
  }

  let hours = Number.parseInt(match[1], 10);
  let minutes = match[2] === undefined ? 0 : Number.parseInt(match[2], 10);

  if (!Number.isFinite(hours) || hours < 0) {
    hours = 0;
  }

  if (!Number.isFinite(minutes) || minutes < 0) {
    minutes = 0;
  }

  return `${String(Math.min(hours, 23)).padStart(2, '0')}:${String(Math.min(minutes, 59)).padStart(2, '0')}`;
}

function normalizeSchedulePreset(
  input: unknown,
  fallback: EcusSchedulePreset = DEFAULT_ECUS_SCHEDULE_PRESET,
): EcusSchedulePreset {
  const source = isRecord(input) ? input : {};
  const rawMode = typeof source.mode === 'string' ? source.mode.trim().toLowerCase() : fallback.mode;
  const validModes = new Set<EcusScheduleMode>(['minutes', 'hours', 'daily', 'custom']);
  const mode = validModes.has(rawMode as EcusScheduleMode)
    ? (rawMode as EcusScheduleMode)
    : fallback.mode;
  const value = clampScheduleValueForMode(mode, source.value, fallback.value);
  const time = mode === 'minutes' ? '00:00' : normalizeScheduleTimeInput(source.time ?? fallback.time, fallback.time);
  const cronValue = normalizeCronExpression(source.cron ?? source.schedule ?? fallback.cron);

  return {
    mode,
    value,
    time,
    cron: cronValue,
  };
}

function buildCronFromPreset(
  preset: EcusSchedulePreset | null | undefined,
  fallbackCron: string = DEFAULT_ECUS_SCHEDULE_PRESET.cron,
): string {
  if (!preset) {
    return normalizeCronExpression(fallbackCron);
  }

  const normalized = normalizeSchedulePreset(preset);
  const [hour = 0, minute = 0] = normalized.time
    .split(':')
    .map((part) => Number.parseInt(part, 10) || 0);

  if (normalized.mode === 'minutes') {
    return normalized.value <= 1 ? '* * * * *' : `*/${normalized.value} * * * *`;
  }

  if (normalized.mode === 'hours') {
    return normalized.value <= 1 ? `${minute} * * * *` : `${minute} */${normalized.value} * * *`;
  }

  if (normalized.mode === 'daily') {
    return `${minute} ${hour} ${normalized.value <= 1 ? '*' : `*/${normalized.value}`} * *`;
  }

  return normalizeCronExpression(normalized.cron || fallbackCron);
}

function deriveSchedulePreset(
  cronExpr: unknown,
  fallback: EcusSchedulePreset = DEFAULT_ECUS_SCHEDULE_PRESET,
): EcusSchedulePreset {
  const fallbackPreset = normalizeSchedulePreset(fallback);
  const cronValue = normalizeCronExpression(cronExpr);
  if (!cronValue) {
    return {
      ...fallbackPreset,
      mode: 'custom',
      cron: '',
    };
  }

  const parts = cronValue.split(/\s+/u).filter(Boolean);
  if (parts.length === 6) {
    parts.shift();
  }

  if (parts.length < 5) {
    return {
      ...fallbackPreset,
      mode: 'custom',
      cron: cronValue,
    };
  }

  const [minuteRaw, hourRaw, domRaw, monthRaw, dowRaw] = parts;
  const minuteNum = Number.parseInt(minuteRaw, 10);
  const hourNum = Number.parseInt(hourRaw, 10);

  if (
    (minuteRaw === '*' || minuteRaw.startsWith('*/')) &&
    hourRaw === '*' &&
    domRaw === '*' &&
    monthRaw === '*' &&
    dowRaw === '*'
  ) {
    const interval = minuteRaw.startsWith('*/') ? Number.parseInt(minuteRaw.slice(2), 10) : 1;
    return {
      mode: 'minutes',
      value: clampScheduleValueForMode('minutes', interval, fallbackPreset.value),
      time: '00:00',
      cron: cronValue,
    };
  }

  if (
    !Number.isNaN(minuteNum) &&
    (hourRaw === '*' || hourRaw.startsWith('*/')) &&
    domRaw === '*' &&
    monthRaw === '*' &&
    dowRaw === '*'
  ) {
    const interval = hourRaw.startsWith('*/') ? Number.parseInt(hourRaw.slice(2), 10) : 1;
    return {
      mode: 'hours',
      value: clampScheduleValueForMode('hours', interval, fallbackPreset.value),
      time: normalizeScheduleTimeInput(`00:${String(Math.min(Math.max(minuteNum, 0), 59)).padStart(2, '0')}`),
      cron: cronValue,
    };
  }

  if (!Number.isNaN(minuteNum) && !Number.isNaN(hourNum) && monthRaw === '*' && dowRaw === '*') {
    const timeLabel = normalizeScheduleTimeInput(`${hourNum}:${minuteNum}`, fallbackPreset.time);
    if (domRaw === '*' || domRaw === '*/1') {
      return {
        mode: 'daily',
        value: clampScheduleValueForMode('daily', 1, fallbackPreset.value),
        time: timeLabel,
        cron: cronValue,
      };
    }

    if (domRaw.startsWith('*/')) {
      const interval = Number.parseInt(domRaw.slice(2), 10);
      if (Number.isFinite(interval) && interval > 0) {
        return {
          mode: 'daily',
          value: clampScheduleValueForMode('daily', interval, fallbackPreset.value),
          time: timeLabel,
          cron: cronValue,
        };
      }
    }
  }

  return {
    ...fallbackPreset,
    mode: 'custom',
    cron: cronValue,
  };
}

function resolveSchedulePresetFromConfig(
  config: Record<string, unknown>,
  fallback: EcusSchedulePreset,
): EcusSchedulePreset {
  if (isRecord(config.schedulePreset)) {
    return normalizeSchedulePreset(config.schedulePreset, fallback);
  }

  if (
    config.scheduleMode !== undefined ||
    config.scheduleValue !== undefined ||
    config.scheduleTime !== undefined
  ) {
    return normalizeSchedulePreset(
      {
        mode: config.scheduleMode,
        value: config.scheduleValue,
        time: config.scheduleTime,
        cron: config.schedule,
      },
      fallback,
    );
  }

  if (config.schedule !== undefined) {
    return deriveSchedulePreset(config.schedule, fallback);
  }

  return normalizeSchedulePreset(fallback, fallback);
}

function normalizeCronExpression(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }

  return `${value}`.trim();
}

function describeCronExpression(expression: unknown): string {
  const cronExpr = normalizeCronExpression(expression);
  if (!cronExpr) {
    return '';
  }

  if (cronExpr.toLowerCase() === 'never') {
    return 'Không chạy tự động';
  }

  if (typeof cron.validate === 'function' && !cron.validate(cronExpr)) {
    return 'Biểu thức cron không hợp lệ';
  }

  try {
    const output = cronstrue.toString(cronExpr, {
      locale: 'vi',
      use24HourTimeFormat: true,
      throwExceptionOnParseError: false,
    });
    if (!output || /lỗi/i.test(output) || /error/i.test(output)) {
      return 'Không thể diễn giải biểu thức cron';
    }

    const parts = cronExpr.split(/\s+/u);
    if (parts.length >= 5) {
      const dayOfMonth = parts[2];
      const dayOfWeek = parts[4];
      const isDaily = ['*', '?'].includes(dayOfMonth) && ['*', '?'].includes(dayOfWeek);
      if (isDaily && /^Vào\s+\d{1,2}:\d{2}$/u.test(output)) {
        return `${output} hằng ngày`;
      }
    }

    return output;
  } catch {
    return 'Không thể diễn giải biểu thức cron';
  }
}

function resolveNormalizedEcusQuery(sourceQuery: unknown, defaultQuery: string): string {
  const normalized = normalizeEcusQueryInput(sourceQuery);
  if (!normalized) {
    return defaultQuery;
  }
  if (isLegacyDefaultEcusQuery(normalized)) {
    return defaultQuery;
  }
  return normalized;
}

function normalizeEcusQueryInput(value: unknown): string {
  if (typeof value === 'string') {
    return value.trim();
  }

  if (Array.isArray(value)) {
    return value.map((line) => `${line ?? ''}`).join('\n').trim();
  }

  return '';
}

function normalizePositiveInteger(
  value: unknown,
  fallback: number,
  options: { min?: number } = {},
): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  const min = Number.isFinite(options.min) ? Number(options.min) : 0;
  return Math.max(min, Math.floor(parsed));
}

/**
 * Normalize requestTimeout: integer, clamped [MIN_REQUEST_TIMEOUT, MAX_REQUEST_TIMEOUT],
 * defaults to DEFAULT_REQUEST_TIMEOUT if missing or invalid.
 */
export function normalizeRequestTimeout(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_REQUEST_TIMEOUT;
  }

  const clamped = Math.floor(parsed);
  return Math.min(MAX_REQUEST_TIMEOUT, Math.max(MIN_REQUEST_TIMEOUT, clamped));
}

/**
 * Convert requestTimeout from seconds (config/UI unit) to milliseconds (SQL pool/request unit).
 * Returns the default 120000ms if the input is not a valid positive number.
 */
export function requestTimeoutToMs(valueInSeconds: unknown): number {
  const seconds = Number(valueInSeconds);
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return DEFAULT_REQUEST_TIMEOUT * 1000;
  }
  return Math.round(seconds * 1000);
}

function normalizeOptionalText(value: unknown): string | null {
  const normalized = normalizeStr(value);
  return normalized || null;
}

function normalizeSecret(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }

  return typeof value === 'string' ? value : String(value);
}

function hasOwn(value: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function safeParse<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}
