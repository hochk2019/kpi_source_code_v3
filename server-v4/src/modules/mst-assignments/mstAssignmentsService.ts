import type { Request } from 'express';
import type { ZodType, ZodTypeDef } from 'zod';

import { firstZodIssueMessage } from '../../http/zodErrorMessage.js';
import type { AuthPermissionMap } from '../auth/authTypes.js';
import { isPublicViewerRequest } from '../auth/publicViewer.js';
import type { MstAssignmentAsyncReader } from './mstAssignmentAsyncReader.js';
import { MstAssignmentsHttpError, validateChanges } from './mstAssignmentChanges.js';
import { mstBatchBodySchema, mstCompanySyncBodySchema, mstHistoryQuerySchema, type MstRow } from './mstAssignmentSchemas.js';
import { buildOverview, type MstOverview, type MstOverviewInputs } from './mstOverview.js';
import { MstAssignmentsRepository, type MstAssignment } from './MstAssignmentsRepository.js';
import type { Assignee } from './mstPeriodRules.js';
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

/** Bộ đọc đầu vào của GET /overview — chỉ có ở chế độ PostgreSQL (design 4.4). */
export type MstPeriodsOverviewReader = {
  readOverviewInputs(): Promise<MstOverviewInputs>;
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
    private readonly options: { periodsReader?: MstPeriodsOverviewReader; now?: () => Date } = {},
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