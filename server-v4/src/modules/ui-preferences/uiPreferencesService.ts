import { z } from 'zod';

import { isAdminRole } from '../../../../packages/domain/src/accountRoles.js';
import {
  DEFAULT_IMPORT_COLUMN_VERSION,
  IMPORT_COLUMN_IDS,
  IMPORT_CONFIG_COLUMN_IDS,
  IMPORT_SENSITIVE_COLUMNS,
  MIN_IMPORT_COLUMN_WIDTH,
} from '../../../../packages/domain/src/importColumnIds.js';
import { firstZodIssueMessage } from '../../http/zodErrorMessage.js';
import { toUsernameKey } from '../auth/authShared.js';
import {
  isPlainObject,
  UiPreferencesHttpError,
  type ImportColumnsConfig,
  type UiLayoutDocument,
  type UiLayoutWriteResult,
  type UiPreferencesStore,
} from './uiPreferencesStore.js';

// Cận trên chỉ để chặn số vô lý; client chỉ có cận dưới 80 (design D.2).
export const MAX_IMPORT_COLUMN_WIDTH = 4000;

const INVALID_COLUMNS_MESSAGE = 'Danh sách cột ẩn không hợp lệ.';
const KEEP_ONE_COLUMN_MESSAGE = 'Cần giữ lại ít nhất một cột dữ liệu hiển thị.';
const SENSITIVE_ADMIN_ONLY_MESSAGE = 'Chỉ tài khoản admin mới được thay đổi hiển thị của mục này.';

export const importColumnsBodySchema = z.object({
  hidden: z.array(z.string().trim()).max(32, INVALID_COLUMNS_MESSAGE),
  widths: z.record(z.string(), z.coerce.number().finite()).default({}),
});

export type UiPreferencesActor = { username: string; role: string };

const CONFIG_COLUMN_ID_SET = new Set<string>(IMPORT_CONFIG_COLUMN_IDS);

/** Chuẩn hóa như `normalizeImportColumnConfig` của client: bỏ mã lạ, bỏ trùng, độ rộng trong [80, 4000]. */
export function normalizeImportColumns(input: { hidden?: unknown; widths?: unknown }): ImportColumnsConfig {
  const hidden: string[] = [];
  for (const entry of Array.isArray(input?.hidden) ? input.hidden : []) {
    const key = typeof entry === 'string' ? entry.trim() : '';
    if (CONFIG_COLUMN_ID_SET.has(key) && !hidden.includes(key)) {
      hidden.push(key);
    }
  }

  const widths: Record<string, number> = {};
  if (isPlainObject(input?.widths)) {
    for (const [key, value] of Object.entries(input.widths)) {
      const numeric = Number(value);
      if (!CONFIG_COLUMN_ID_SET.has(key) || !Number.isFinite(numeric)) continue;
      widths[key] = Math.min(MAX_IMPORT_COLUMN_WIDTH, Math.max(MIN_IMPORT_COLUMN_WIDTH, Math.round(numeric)));
    }
  }

  return { hidden, version: DEFAULT_IMPORT_COLUMN_VERSION, widths };
}

/** Người không phải admin luôn ẩn cột Trạng thái, Lịch sử, Cập nhật (QĐ-08). */
export function applySensitiveColumnDefaults<T extends { hidden?: unknown }>(columns: T, isAdmin: boolean): T {
  if (isAdmin) return columns;
  const hidden = Array.isArray(columns.hidden) ? [...columns.hidden] : [];
  for (const key of IMPORT_SENSITIVE_COLUMNS) {
    if (!hidden.includes(key)) hidden.push(key);
  }
  return { ...columns, hidden } as T;
}

/** Áp QĐ-08 lên `importData.columns` của tài liệu (nếu có); giữ nguyên phần còn lại. */
export function applyLayoutSensitiveDefaults(layout: UiLayoutDocument, isAdmin: boolean): UiLayoutDocument {
  const importData = isPlainObject(layout.importData) ? layout.importData : null;
  if (isAdmin || !importData || !isPlainObject(importData.columns)) return layout;
  return { ...layout, importData: { ...importData, columns: applySensitiveColumnDefaults(importData.columns, false) } };
}

function requireActor(actor: UiPreferencesActor | null | undefined, action: 'xem' | 'lưu'): UiPreferencesActor {
  if (!actor || !`${actor.username ?? ''}`.trim()) {
    throw new UiPreferencesHttpError(401, 'auth_required', `Bạn cần đăng nhập để ${action} cấu hình cột.`);
  }
  return actor;
}

export class UiPreferencesService {
  constructor(private readonly store: UiPreferencesStore) {}

  async getImportColumns(actor: UiPreferencesActor | null | undefined): Promise<UiLayoutDocument> {
    const viewer = requireActor(actor, 'xem');
    const layout = (await this.store.readLayout(toUsernameKey(viewer.username))) ?? {};
    return applyLayoutSensitiveDefaults(layout, isAdminRole(viewer.role));
  }

  async saveImportColumns(actor: UiPreferencesActor | null | undefined, body: unknown): Promise<UiLayoutWriteResult> {
    const viewer = requireActor(actor, 'lưu');
    const parsed = importColumnsBodySchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new UiPreferencesHttpError(400, 'invalid_request', firstZodIssueMessage(parsed.error, INVALID_COLUMNS_MESSAGE));
    }

    const columns = normalizeImportColumns(parsed.data);
    if (IMPORT_COLUMN_IDS.every((key) => columns.hidden.includes(key))) {
      throw new UiPreferencesHttpError(400, 'at_least_one_column', KEEP_ONE_COLUMN_MESSAGE);
    }
    if (!isAdminRole(viewer.role) && IMPORT_SENSITIVE_COLUMNS.some((key) => !columns.hidden.includes(key))) {
      throw new UiPreferencesHttpError(403, 'forbidden', SENSITIVE_ADMIN_ONLY_MESSAGE);
    }

    return this.store.writeImportColumns(toUsernameKey(viewer.username), columns, viewer.username);
  }
}
