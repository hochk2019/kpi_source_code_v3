import type { Request } from 'express';
import type { ZodType, ZodTypeDef } from 'zod';

import { firstZodIssueMessage } from '../../http/zodErrorMessage.js';
import type { AuthPermissionMap } from '../auth/authTypes.js';
import { isPublicViewerRequest } from '../auth/publicViewer.js';
import type { TeamRosterAsyncReader } from '../teams/teamRosterAsyncReader.js';
import { normalizeTeamRoster } from '../teams/teamRosterDocument.js';
import type { MstAssignmentAsyncReader } from './mstAssignmentAsyncReader.js';
import { MstAssignmentsHttpError, validateChanges } from './mstAssignmentChanges.js';
import {
  mstBatchBodySchema,
  mstCompanySyncBodySchema,
  mstDiscoverBodySchema,
  mstHistoryQuerySchema,
  mstReapplyBodySchema,
  mstReapplyPreviewBodySchema,
  type MstRow,
} from './mstAssignmentSchemas.js';
import { buildDetail, type DetailDeclarationRow, type DetailPeriodRow, type MstDetail } from './mstDetail.js';
import { buildOverview, type MstOverview, type MstOverviewInputs } from './mstOverview.js';
import type { ReapplyPlan, ReapplySample } from './mstReapplyPlan.js';
import { MstAssignmentsRepository, type MstAssignment } from './MstAssignmentsRepository.js';
import { isRegistrableTaxCode, type Assignee, type RosterMember } from './mstPeriodRules.js';
import { createUnsupportedMstAssignmentsStore, type MstAssignmentsStore, type MstBatchResult } from './mstAssignmentsStore.js';

export type ListMstAssignmentsInput = {
  mst?: string;
};

export type ResolveMstAssignmentInput = {
  mst: string;
  date?: string;
  direction?: 'import' | 'export';
};

/** Người đang đăng nhập (null khi chưa đăng nhập). */
export type MstAssignmentsActor = { username: string; permissions: AuthPermissionMap } | null;

const HISTORY_READ_LIMIT = 500;
const DETAIL_HISTORY_READ_LIMIT = 200;

/** Bộ đọc đầu vào của GET /overview — chỉ có ở chế độ PostgreSQL (design 4.4). */
export type MstPeriodsOverviewReader = {
  readOverviewInputs(): Promise<MstOverviewInputs>;
};

/** Bộ đọc đầy đủ của GET /detail (design 4.5); bản cũ chỉ có overview thì detail vẫn trả 501. */
export type MstPeriodsDetailReader = MstPeriodsOverviewReader & {
  readProfileRowsForTaxCode?(mst: string): Promise<DetailPeriodRow[]>;
  readPeriodsForTaxCode(mst: string): Promise<DetailPeriodRow[]>;
  readDeclarationsForTaxCode(mst: string): Promise<DetailDeclarationRow[]>;
};

/** Đường re-apply (design 4.7) — chỉ có ở chế độ PostgreSQL; thiếu thì các route reapply trả 501. */
export type MstReapplyStore = {
  previewReapply(input: {
    msts: string[];
    from: string | null;
    to: string | null;
    includeManual?: boolean;
  }): Promise<ReapplyPlan>;
  applyReapply(input: {
    msts: string[];
    from: string | null;
    to: string | null;
    includeManual?: boolean;
    expectedWillChange: number;
    expectedChangeFingerprint?: string;
    actor: string;
    now: string;
  }): Promise<{ changed: number }>;
};

/** Response xem trước re-apply: sáu con số, dấu vân tay và tối đa 50 dòng mẫu — không trả id tờ khai cho browser. */
export type MstReapplyPreviewResult = {
  total: number;
  willChange: number;
  unchanged: number;
  skippedNoAssignee: number;
  skippedReviewed: number;
  skippedManual: number;
  skippedOperatorDecision: number;
  manualOverridden: number;
  samples: ReapplySample[];
  changeFingerprint: string;
};

export type MstDiscoveredTaxCodeCandidate = { mst: string; company: string };
export type MstPeriodsDiscoveryReader = {
  readDiscoveredTaxCodes(): Promise<MstDiscoveredTaxCodeCandidate[]>;
};
export type MstDiscoverResult = {
  found: number;
  added: number;
  skippedInvalid: number;
  dryRun: boolean;
  rows?: MstRow[];
};

const asDetailReader = (reader: MstPeriodsOverviewReader | undefined): MstPeriodsDetailReader | null => {
  const candidate = reader as Partial<MstPeriodsDetailReader> | undefined;
  return candidate &&
    typeof candidate.readPeriodsForTaxCode === 'function' &&
    typeof candidate.readDeclarationsForTaxCode === 'function'
    ? (candidate as MstPeriodsDetailReader)
    : null;
};

const asDiscoveryReader = (reader: MstPeriodsOverviewReader | undefined): MstPeriodsDiscoveryReader | null => {
  const candidate = reader as Partial<MstPeriodsDiscoveryReader> | undefined;
  return candidate && typeof candidate.readDiscoveredTaxCodes === 'function' ? (candidate as MstPeriodsDiscoveryReader) : null;
};

// Ngày của máy chủ dạng yyyy-mm-dd theo giờ ĐỊA PHƯƠNG (design 4.4: `today` là server local date).
const localDateString = (date: Date): string => {
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
};

function parseBody<T>(schema: ZodType<T, ZodTypeDef, unknown>, value: unknown): T {
  const result = schema.safeParse(value ?? {});
  if (!result.success) {
    throw new MstAssignmentsHttpError(400, 'invalid_request', firstZodIssueMessage(result.error, 'Dữ liệu gán MST không hợp lệ.'));
  }
  return result.data;
}

export class MstAssignmentsService {
  constructor(
    private readonly repository: MstAssignmentsRepository,
    private readonly store: MstAssignmentsStore = createUnsupportedMstAssignmentsStore(),
    private readonly reader?: Pick<MstAssignmentAsyncReader, 'readHistoryEntries' | 'readHistoryEntriesForTaxCode'>,
    private readonly options: {
      periodsReader?: MstPeriodsOverviewReader;
      teamsReader?: Pick<TeamRosterAsyncReader, 'readTeamRoster'>;
      reapplyStore?: MstReapplyStore;
      now?: () => Date;
    } = {},
  ) {}

  async listAssignments(input: ListMstAssignmentsInput): Promise<{ items: MstAssignment[] }> {
    return {
      items: await this.repository.listAssignments(input),
    };
  }

  async resolveAssignment(
    input: ResolveMstAssignmentInput,
  ): Promise<{ assignment: MstAssignment | null; assignee: Assignee }> {
    return this.repository.resolveAssignment(input.mst, input.date, input.direction === 'export');
  }

  /** Ghi một lô thay đổi gán MST (lưu bảng, lưu từng dòng, lưu sau import). */
  async applyChanges(actor: MstAssignmentsActor, body: unknown): Promise<MstBatchResult> {
    const username = this.requireManage(actor);
    const payload = parseBody(mstBatchBodySchema, body);
    validateChanges(payload.changes);
    return this.store.applyChanges({ changes: payload.changes, actor: username, now: new Date().toISOString() });
  }

  /** Đổi tên công ty của mọi dòng gán theo MST (gọi từ trang Đại lý HQ). */
  async syncCompanyNames(actor: MstAssignmentsActor, body: unknown): Promise<{ updated: number; rows: MstRow[] }> {
    const username = this.requireManage(actor);
    const payload = parseBody(mstCompanySyncBodySchema, body);
    return this.store.syncCompanyNames({ items: payload.items, actor: username });
  }

  /** Scan stored declarations and register valid MSTs that do not have any assignment period yet. */
  async discover(actor: MstAssignmentsActor, body: unknown): Promise<MstDiscoverResult> {
    const username = this.requireManage(actor);
    const payload = parseBody(mstDiscoverBodySchema, body);
    const discoveryReader = asDiscoveryReader(this.options.periodsReader);
    if (!discoveryReader) {
      throw new MstAssignmentsHttpError(501, 'not_supported', 'Chức năng này cần cơ sở dữ liệu PostgreSQL.');
    }

    const candidates = await discoveryReader.readDiscoveredTaxCodes();
    const valid: MstDiscoveredTaxCodeCandidate[] = [];
    let skippedInvalid = 0;
    for (const candidate of candidates) {
      const item = { mst: candidate.mst.trim(), company: candidate.company.trim() };
      if (isRegistrableTaxCode(item.mst)) valid.push(item);
      else skippedInvalid += 1;
    }

    if (payload.dryRun) {
      return { found: valid.length, added: 0, skippedInvalid, dryRun: true };
    }

    const registered = await this.store.registerDiscoveredTaxCodes({
      items: valid,
      actor: username,
      source: 'scan',
      now: new Date().toISOString(),
    });
    return { found: valid.length, added: registered.added.length, skippedInvalid, dryRun: false, rows: registered.rows };
  }

  /**
   * Xem trước re-apply (design 4.7): cùng quyền đọc với overview/detail — phiên đăng nhập bất kỳ
   * hoặc khách chỉ-xem. Response chỉ gồm sáu con số và tối đa 50 dòng mẫu; id tờ khai không rời
   * khỏi server vì apply tính lại mọi thứ trong transaction.
   */
  async previewReapply(actor: MstAssignmentsActor, req: Request, body: unknown): Promise<MstReapplyPreviewResult> {
    if (!actor && !isPublicViewerRequest(req)) {
      throw new MstAssignmentsHttpError(401, 'auth_required', 'Bạn cần đăng nhập để thao tác gán MST.');
    }
    const payload = parseBody(mstReapplyPreviewBodySchema, body);
    const store = this.requireReapplyStore();
    const plan = await store.previewReapply({
      msts: payload.msts,
      from: payload.from || null,
      to: payload.to || null,
      includeManual: payload.includeManual,
    });
    return {
      total: plan.total,
      willChange: plan.willChange,
      unchanged: plan.unchanged,
      skippedNoAssignee: plan.skippedNoAssignee,
      skippedReviewed: plan.skippedReviewed,
      skippedManual: plan.skippedManual,
      skippedOperatorDecision: plan.skippedOperatorDecision ?? 0,
      manualOverridden: plan.manualOverridden,
      samples: plan.samples,
      changeFingerprint: plan.changeFingerprint,
    };
  }

  /**
   * Áp dụng lại gán MST cho tờ khai (design 4.7): cần quyền quản lý. Store tự đọc lại và classify
   * lại trong transaction — `expectedWillChange` chỉ là chốt chặn dữ liệu đổi từ lúc xem trước.
   */
  async applyReapply(actor: MstAssignmentsActor, body: unknown): Promise<{ changed: number }> {
    const username = this.requireManage(actor);
    const payload = parseBody(mstReapplyBodySchema, body);
    const store = this.requireReapplyStore();
    return store.applyReapply({
      msts: payload.msts,
      from: payload.from || null,
      to: payload.to || null,
      includeManual: payload.includeManual,
      expectedWillChange: payload.expectedWillChange,
      expectedChangeFingerprint: payload.expectedChangeFingerprint,
      actor: username,
      now: new Date().toISOString(),
    });
  }

  /** Lịch sử gán MST, mới nhất trước; ai đã đăng nhập cũng đọc được. */
  async listHistory(actor: MstAssignmentsActor, query: unknown): Promise<{ history: unknown[] }> {
    this.requireLogin(actor);
    const { mst, limit } = parseBody(mstHistoryQuerySchema, query);
    const taxCode = (mst ?? '').replace(/\D/g, '');
    // Design 4.3: bộ đọc lọc được theo MST trong SQL thì đọc riêng theo MST; bộ đọc thiếu method đó
    // (lưu dự phòng, bộ đọc test cũ) thì đọc cả bảng rồi lọc trong bộ nhớ như trước.
    if (taxCode && this.reader?.readHistoryEntriesForTaxCode) {
      const entries = await this.reader.readHistoryEntriesForTaxCode(taxCode, limit);
      return { history: entries.slice(0, limit) };
    }
    const entries = this.reader?.readHistoryEntries ? await this.reader.readHistoryEntries(HISTORY_READ_LIMIT) : [];
    const filtered = taxCode ? entries.filter((entry) => (entry as { mst?: unknown } | null)?.mst === taxCode) : entries;
    return { history: filtered.slice(0, limit) };
  }

  /**
   * Tổng quan gán MST theo giai đoạn (design 4.4): đọc được khi đã đăng nhập hoặc là khách
   * chỉ-xem (cờ KPI_V4_PUBLIC_VIEWER). Không có bộ đọc giai đoạn (SQLite) thì 501 thay vì số liệu giả.
   */
  async getOverview(actor: MstAssignmentsActor, req: Request): Promise<MstOverview> {
    if (!actor && !isPublicViewerRequest(req)) {
      throw new MstAssignmentsHttpError(401, 'auth_required', 'Bạn cần đăng nhập để thao tác gán MST.');
    }
    if (!this.options.periodsReader) {
      throw new MstAssignmentsHttpError(501, 'not_supported', 'Chức năng này cần cơ sở dữ liệu PostgreSQL.');
    }
    const inputs = await this.options.periodsReader.readOverviewInputs();
    const now = this.options.now ?? (() => new Date());
    return buildOverview({ ...inputs, today: localDateString(now()) });
  }

  /**
   * Cùng quyền đọc với overview. Có thể có hồ sơ dịch vụ chưa từng phân công.
   */
  async getDetail(actor: MstAssignmentsActor, req: Request, query: { mst: string }): Promise<MstDetail> {
    if (!actor && !isPublicViewerRequest(req)) {
      throw new MstAssignmentsHttpError(401, 'auth_required', 'Bạn cần đăng nhập để thao tác gán MST.');
    }
    const periodsReader = asDetailReader(this.options.periodsReader);
    if (!periodsReader) {
      throw new MstAssignmentsHttpError(501, 'not_supported', 'Chức năng này cần cơ sở dữ liệu PostgreSQL.');
    }

    const taxCode = query.mst.replace(/\D/g, '');
    const periods = await (periodsReader.readProfileRowsForTaxCode?.(taxCode) ?? periodsReader.readPeriodsForTaxCode(taxCode));
    if (periods.length === 0) {
      throw new MstAssignmentsHttpError(404, 'mst_not_found', `Không tìm thấy MST ${taxCode}.`);
    }

    const [declarations, history, roster] = await Promise.all([
      periodsReader.readDeclarationsForTaxCode(taxCode),
      this.readDetailHistory(taxCode),
      this.readDetailRoster(),
    ]);
    const now = this.options.now ?? (() => new Date());
    return buildDetail({ periods, declarations, history, roster, today: localDateString(now()) });
  }

  private async readDetailHistory(taxCode: string): Promise<unknown[]> {
    if (this.reader?.readHistoryEntriesForTaxCode) {
      const entries = await this.reader.readHistoryEntriesForTaxCode(taxCode, DETAIL_HISTORY_READ_LIMIT);
      return entries.slice(0, DETAIL_HISTORY_READ_LIMIT);
    }
    const entries = this.reader?.readHistoryEntries ? await this.reader.readHistoryEntries(HISTORY_READ_LIMIT) : [];
    return entries
      .filter((entry) => (entry as { mst?: unknown } | null)?.mst === taxCode)
      .slice(0, DETAIL_HISTORY_READ_LIMIT);
  }

  private async readDetailRoster(): Promise<RosterMember[]> {
    if (!this.options.teamsReader) return [];
    const roster = normalizeTeamRoster(await this.options.teamsReader.readTeamRoster());
    return roster.teams.flatMap((team) =>
      team.members.map((member) => ({ full_name: member.name, team_name: team.name })),
    );
  }

  private requireReapplyStore(): MstReapplyStore {
    if (!this.options.reapplyStore) {
      throw new MstAssignmentsHttpError(501, 'not_supported', 'Chức năng này cần cơ sở dữ liệu PostgreSQL.');
    }
    return this.options.reapplyStore;
  }

  private requireLogin(actor: MstAssignmentsActor): NonNullable<MstAssignmentsActor> {
    if (!actor) {
      throw new MstAssignmentsHttpError(401, 'auth_required', 'Bạn cần đăng nhập để thao tác gán MST.');
    }
    return actor;
  }

  private requireManage(actor: MstAssignmentsActor): string {
    const account = this.requireLogin(actor);
    if (!account.permissions.mstEdit && !account.permissions.accountManage) {
      throw new MstAssignmentsHttpError(403, 'forbidden', 'Bạn không có quyền cập nhật gán MST.');
    }
    return account.username;
  }
}
