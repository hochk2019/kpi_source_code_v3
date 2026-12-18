/**
 * declarationPageService: tang nghiep vu cua trang danh sach to khai moi
 * (spec declarations-page-upgrade, design 3.3). Phan tich query, nap dau quy tac dang ap dung,
 * goi store PostgreSQL khi co pool, nguoc lai dung ban song sinh trong bo nho; gan
 * licenseReconcileState/duplicate/late/operator len tung dong.
 * Design 4: them chi tiet mot to (readDetail) va sua hang loat (applyBulk).
 */
import { licenseReconcileState } from '../../../../packages/domain/src/licenseReconcile.js';
import { buildTeamTimeline, resolveTeamMember } from '../../../../packages/domain/src/teamTimeline.js';

import {
  parsePageQuery,
  selectPageInMemory,
  type PageQueryContext,
  type ParsedPageQuery,
} from './declarationPageQuery.js';
import type { DeclarationPageStore } from './postgresDeclarationPageStore.js';
import { DeclarationsHttpError } from './declarationsService.js';
import type { DeclarationActor, DeclarationEventRecord } from './declarationsStore.js';
import { TeamsRepository } from '../teams/TeamsRepository.js';
import type { TeamRosterAsyncReader } from '../teams/teamRosterAsyncReader.js';

type LicenseRulesLoader = {
  load(): Promise<{ stamp: string; applyFrom: string } | null>;
};

/** Mot phieu diem gan voi to khai (design 4.1): nhan tu port slipsByDeclaration. */
export type SlipRef = {
  id: string;
  month: string;
  staffName: string;
  label: string;
  points: number | null;
  declarationPoints?: number | null;
  status: string;
};

/** Tra tim to cua mot nguoi tai mot ngay; tra '' khi khong biet nguoi hoac khong co to. */
export type TeamResolver = (staffName: string, declaredAt: string) => string;

type ServiceOptions = {
  store?: DeclarationPageStore;
  readAllRows: () => Promise<Record<string, unknown>[]>;
  licenseRules?: LicenseRulesLoader;
  now?: () => Date;
  /** Tim mot to khai theo key/id (ca to da xoa mem) — repository.readDeclarationByIdentifier. */
  findByKey?: (key: string) => Promise<Record<string, unknown> | null>;
  /** 50 su kien gan nhat cua to — service.listDeclarationEvents(key, { limit: 50 }).items. */
  listEvents?: (key: string) => Promise<DeclarationEventRecord[]>;
  /** Ghi patch cho mot to — service.patchDeclaration cua module (co kiem quyen va no_change). */
  patchDeclaration?: (
    actor: DeclarationActor,
    key: string,
    patch: Record<string, unknown>,
    options?: { bulk?: boolean },
  ) => Promise<unknown>;
  /** Cac phieu diem tham chieu so to khai; vang mat (SQLite) thi slips = []. */
  slipsByDeclaration?: (numbers: string[]) => Promise<SlipRef[]>;
  /** Nap mot lan cho moi dot bulk: tra ham teamOn(staff, declaredAt) theo timeline To doi. */
  createTeamResolver?: () => Promise<TeamResolver>;
};

function textOf(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  return typeof value === 'string' ? value.trim() : '';
}

function todayLocal(now: Date): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

async function loadContext(licenseRules: LicenseRulesLoader | undefined): Promise<PageQueryContext> {
  if (!licenseRules) {
    return { activeStamp: '', activeApplyFrom: '' };
  }
  try {
    const active = await licenseRules.load();
    return {
      activeStamp: typeof active?.stamp === 'string' ? active.stamp : '',
      activeApplyFrom: typeof active?.applyFrom === 'string' ? active.applyFrom : '',
    };
  } catch {
    // Bo quy tac khong doc duoc: xem nhu khong co quy tac ap dung (design 3.2).
    return { activeStamp: '', activeApplyFrom: '' };
  }
}

function keyOf(row: Record<string, unknown>): string {
  return `${textOf(row, 'so_tk')}_${textOf(row, 'nhanh') || textOf(row, 'branch')}`;
}

function decorateRow(row: Record<string, unknown>, ctx: PageQueryContext, duplicateNumbers: Set<string>): Record<string, unknown> {
  const sourceCodes = Array.isArray(row.licenseSourceCodes) ? row.licenseSourceCodes : [];
  const lateArrivalAt = textOf(row, 'late_arrival_at');
  return {
    ...row,
    key: keyOf(row),
    licenseReconcileState: licenseReconcileState({
      sourceCount: sourceCodes.length,
      stamp: textOf(row, 'licenseRuleStamp'),
      activeStamp: ctx.activeStamp,
      activeApplyFrom: ctx.activeApplyFrom,
      reviewed: row.reviewed === true,
      declaredAt: textOf(row, 'declared_at'),
    }),
    late: lateArrivalAt !== '',
    duplicate: duplicateNumbers.has(textOf(row, 'so_tk')),
    // Kho PostgreSQL gan san operator tu view (design 5.5); ban song sinh trong bo nho khong co -> null.
    operator: row.operator ?? null,
  };
}

function periodOf(query: ParsedPageQuery): { from: string; to: string } | null {
  return query.period && !query.periodIgnored ? query.period : null;
}

function duplicateNumbersInMemory(records: Record<string, unknown>[]): Set<string> {
  const counts = new Map<string, number>();
  for (const record of records) {
    if (textOf(record, 'deleted_at') !== '') {
      continue;
    }
    const number = textOf(record, 'so_tk');
    if (number) {
      counts.set(number, (counts.get(number) ?? 0) + 1);
    }
  }
  return new Set([...counts.entries()].filter(([, count]) => count > 1).map(([number]) => number));
}

export type DeclarationPageService = {
  readPage(rawQuery: Record<string, unknown>): Promise<Record<string, unknown>>;
  readDetail(key: string, opts: { guest: boolean }): Promise<Record<string, unknown>>;
  applyBulk(actor: DeclarationActor, body: Record<string, unknown>): Promise<Record<string, unknown>>;
};

const BULK_KEY_CAP = 500;
const BULK_FAILED_LIST_CAP = 20;

function ymdOf(row: Record<string, unknown>): string {
  for (const field of ['date', 'declared_at', 'ngay_dk', 'registration_date']) {
    const value = textOf(row, field).slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return value;
    }
  }
  return '';
}

function mapEvent(event: DeclarationEventRecord): Record<string, unknown> {
  const withChanges = event as DeclarationEventRecord & { changes?: unknown };
  return {
    at: event.timestamp,
    actor: event.actor,
    // kind 'update' la mot lan patch tren giao dien (design 4.1 vi du "type": "patch").
    type: event.kind === 'update' ? 'patch' : event.kind,
    changes: Array.isArray(withChanges.changes) ? withChanges.changes : [],
  };
}

function duplicateSetForNumbers(numbers: string[], found: Set<string>): Set<string> {
  const normalized = numbers.map((entry) => entry.slice(0, 11)).filter((entry) => /^\d{11}$/.test(entry));
  return new Set([...found].filter((entry) => normalized.includes(entry)));
}

export function createDeclarationPageService(options: ServiceOptions): DeclarationPageService {
  const now = options.now ?? (() => new Date());

  return {
    async readPage(rawQuery) {
      const query = parsePageQuery(rawQuery ?? {}, todayLocal(now()));
      const ctx = await loadContext(options.licenseRules);

      if (options.store) {
        return readPagePostgres(options.store, query, ctx);
      }
      return readPageInMemory(options, query, ctx);
    },

    async readDetail(key, { guest }) {
      const normalizedKey = `${key ?? ''}`.trim();
      if (!normalizedKey) {
        throw new DeclarationsHttpError(400, 'invalid_request', 'Thiếu mã tờ khai cần thao tác.');
      }
      if (!options.findByKey) {
        throw new DeclarationsHttpError(500, 'internal_error', 'Máy chủ chưa nối kho tờ khai cho trang chi tiết.');
      }
      let row = await options.findByKey(normalizedKey);
      // Repository chỉ đọc tờ còn sống; tờ đã xoá mềm vẫn phải mở được để "Khôi phục" (design 4.2).
      if (!row && options.store?.readIdByKey) {
        const id = await options.store.readIdByKey(normalizedKey);
        row = id ? (await options.store.readRowsByIds([id]))[0] ?? null : null;
      }
      if (!row) {
        throw new DeclarationsHttpError(404, 'not_found', 'Không tìm thấy tờ khai.');
      }
      // ecus-operator-attribution design 5.5: repository không có thông tin máy — lấy operator của kho.
      if (!('operator' in row) && options.store?.readIdByKey) {
        const id = await options.store.readIdByKey(normalizedKey);
        const storeRow = id ? (await options.store.readRowsByIds([id]))[0] ?? null : null;
        if (storeRow && 'operator' in storeRow) {
          row = { ...row, operator: storeRow.operator };
        }
      }
      const ctx = await loadContext(options.licenseRules);
      const number = textOf(row, 'so_tk');
      const duplicates = options.store
        ? new Set(await options.store.readDuplicateNumbers(/^\d{11}$/.test(number) ? [number] : []))
        : duplicateNumbersInMemory(await options.readAllRows());
      const fullNumber = textOf(row, 'so_tk_full');
      const slipNumbers = [...new Set([fullNumber, number].filter((entry) => entry !== ''))];
      const slips = options.slipsByDeclaration && slipNumbers.length > 0
        ? await options.slipsByDeclaration(slipNumbers)
        : [];
      // Lịch sử của tờ đã xoá: service sự kiện chỉ tìm tờ sống (404) — panel vẫn mở, lịch sử rỗng.
      const events = !guest && options.listEvents
        ? await options.listEvents(normalizedKey).catch((error: unknown) => {
            if (error instanceof DeclarationsHttpError && error.statusCode === 404) return [];
            throw error;
          })
        : [];

      return {
        ok: true,
        row: decorateRow(row, ctx, duplicateSetForNumbers([number], duplicates)),
        events: events.map(mapEvent),
        eventsHidden: guest,
        slips,
      };
    },

    async applyBulk(actor, body) {
      if (!actor?.permissions?.importEdit && !actor?.permissions?.accountManage) {
        throw new DeclarationsHttpError(403, 'forbidden', 'Bạn không có quyền chỉnh sửa tờ khai.');
      }
      if (!options.patchDeclaration) {
        throw new DeclarationsHttpError(500, 'internal_error', 'Máy chủ chưa nối dịch vụ cập nhật tờ khai.');
      }
      const input = body && typeof body === 'object' ? body : {};
      const keys = Array.isArray(input.keys) ? input.keys.map((entry) => `${entry ?? ''}`.trim()).filter(Boolean) : [];
      const patch = input.patch && typeof input.patch === 'object' && !Array.isArray(input.patch)
        ? (input.patch as Record<string, unknown>)
        : {};
      const hasPatchField = ['nhan_vien', 'team', 'agency'].some((field) => {
        const value = patch[field];
        return typeof value === 'string' && value.trim() !== '';
      });
      if (keys.length > BULK_KEY_CAP) {
        throw new DeclarationsHttpError(400, 'invalid_request', 'Mỗi lần xử lý tối đa 500 tờ khai.');
      }
      if (keys.length === 0 || !hasPatchField) {
        throw new DeclarationsHttpError(400, 'invalid_request', 'Thiếu danh sách tờ khai hoặc nội dung thay đổi.');
      }

      const staffGiven = typeof patch.nhan_vien === 'string' && patch.nhan_vien.trim() !== '';
      const teamGiven = typeof patch.team === 'string' && patch.team.trim() !== '';
      const teamResolver = staffGiven && !teamGiven && options.createTeamResolver
        ? await options.createTeamResolver()
        : null;

      let changed = 0;
      let unchanged = 0;
      let skippedReviewed = 0;
      const failed: { key: string; message: string }[] = [];

      for (const key of keys) {
        const patchForRow: Record<string, unknown> = { ...patch };
        if (teamResolver && options.findByKey) {
          const row = await options.findByKey(key);
          const declaredAt = row ? ymdOf(row) : '';
          if (row && declaredAt) {
            const team = teamResolver(textOf(patch, 'nhan_vien'), declaredAt);
            if (team) {
              patchForRow.team = team;
            }
          }
        }
        try {
          // Sửa một tờ (form chi tiết) là sửa tay; từ hai tờ trở lên mới là sửa hàng loạt (giữ khóa rà soát).
          await options.patchDeclaration(actor, key, patchForRow, { bulk: keys.length > 1 });
          changed += 1;
        } catch (error) {
          if (error instanceof DeclarationsHttpError && error.code === 'no_change') {
            unchanged += 1;
          } else if (error instanceof DeclarationsHttpError && error.code === 'review_locked') {
            skippedReviewed += 1;
          } else if (failed.length < BULK_FAILED_LIST_CAP) {
            // Design 4.2: liet ke toi da 20 cap key/message; client suy ra tong so loi tu cac bo dem.
            failed.push({
              key,
              message: error instanceof Error ? error.message : 'Không cập nhật được tờ khai.',
            });
          }
        }
      }

      return { ok: true, changed, unchanged, skippedReviewed, failed };
    },
  };
}

/** Nap timeline To doi mot lan cho mot dot bulk (mau importAssigneeLookup, design 4.2). */
export function createTeamResolverLoader(teamsReader: TeamRosterAsyncReader): () => Promise<TeamResolver> {
  const repository = new TeamsRepository(teamsReader);
  return async () => {
    const roster = await repository.listRoster();
    const timeline = buildTeamTimeline(roster);
    return (staffName, declaredAt) => {
      const resolved = resolveTeamMember(timeline, staffName, declaredAt);
      return resolved.known ? resolved.team : '';
    };
  };
}

async function readPagePostgres(
  store: DeclarationPageStore,
  query: ParsedPageQuery,
  ctx: PageQueryContext,
): Promise<Record<string, unknown>> {
  if (query.keysOnly) {
    const [{ total }, keys] = await Promise.all([
      store.readPageIds({ ...query, page: 1 }, ctx),
      store.readKeys(query, ctx),
    ]);
    return { ok: true, total, keys };
  }

  const period = periodOf(query);
  // stripOnly (perf-read-speedup C2): trang Bao cao chi can 4 con so strip theo ky —
  // khong doc ids/rows/options, tranh ca tram KB payload va query rows phuc vu muc dich khac.
  if (query.stripOnly) {
    const strip = await store.readStrip(period, ctx);
    return {
      ok: true,
      period: query.period ? { ...query.period, ignored: query.periodIgnored } : null,
      strip,
    };
  }
  const [pageResult, strip, options] = await Promise.all([
    store.readPageIds(query, ctx),
    store.readStrip(period, ctx),
    store.readOptions(period),
  ]);
  const rows = await store.readRowsByIds(pageResult.ids);
  const numbers = [
    ...new Set(rows.map((row) => textOf(row, 'so_tk')).filter((entry) => /^\d{11}$/.test(entry))),
  ];
  const duplicates = new Set(await store.readDuplicateNumbers(numbers));

  return {
    ok: true,
    period: query.period ? { ...query.period, ignored: query.periodIgnored } : null,
    total: pageResult.total,
    page: pageResult.page,
    pageSize: query.pageSize,
    rows: rows.map((row) => decorateRow(row, ctx, duplicates)),
    strip,
    options,
  };
}

async function readPageInMemory(
  options: ServiceOptions,
  query: ParsedPageQuery,
  ctx: PageQueryContext,
): Promise<Record<string, unknown>> {
  const records = await options.readAllRows();
  const result = selectPageInMemory(Array.isArray(records) ? records : [], query, ctx);

  if (query.keysOnly) {
    return { ok: true, total: result.total, keys: result.keys ?? [] };
  }

  if (query.stripOnly) {
    return {
      ok: true,
      period: query.period ? { ...query.period, ignored: query.periodIgnored } : null,
      strip: result.strip,
    };
  }

  const duplicates = duplicateNumbersInMemory(Array.isArray(records) ? records : []);
  return {
    ok: true,
    period: query.period ? { ...query.period, ignored: query.periodIgnored } : null,
    total: result.total,
    page: result.page,
    pageSize: result.pageSize,
    rows: result.rows.map((row) => decorateRow(row, ctx, duplicates)),
    strip: result.strip,
    options: result.options,
  };
}
