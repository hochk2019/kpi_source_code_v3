// Cấu hình giao diện theo từng tài khoản (design D.1, D.3): hiện chỉ có cấu hình cột tab Danh sách.
// Tài liệu lưu đúng dạng giao diện đọc ở khóa shared-sync `ui_layout_config_v1`:
// { importData: { columns: { hidden, version, widths } } }.

export type ImportColumnsConfig = {
  hidden: string[];
  version: number;
  widths: Record<string, number>;
};

export type UiLayoutDocument = Record<string, unknown>;

export type UiLayoutWriteResult = {
  layout: UiLayoutDocument;
  updatedAt: string;
};

export interface UiPreferencesStore {
  readLayout(usernameKey: string): Promise<UiLayoutDocument | null>;
  writeImportColumns(
    usernameKey: string,
    columns: ImportColumnsConfig,
    actor: string,
  ): Promise<UiLayoutWriteResult>;
}

export class UiPreferencesHttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'UiPreferencesHttpError';
  }
}

export function uiLayoutConfigKey(usernameKey: string): string {
  return 'ui_layout_config_v1:account:' + usernameKey;
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** Gộp `columns` vào `importData.columns`, giữ mọi phần khác của tài liệu. */
export function mergeImportColumns(document: unknown, columns: ImportColumnsConfig): UiLayoutDocument {
  const base = isPlainObject(document) ? document : {};
  const importData = isPlainObject(base.importData) ? base.importData : {};
  return { ...base, importData: { ...importData, columns } };
}

const UNSUPPORTED_MESSAGE = 'Chế độ lưu dự phòng (SQLite) chưa hỗ trợ thao tác này.';

export function createUnsupportedUiPreferencesStore(): UiPreferencesStore {
  const fail = async (): Promise<never> => {
    throw new UiPreferencesHttpError(501, 'persistence_unsupported', UNSUPPORTED_MESSAGE);
  };
  return {
    readLayout: fail,
    writeImportColumns: fail,
  };
}
