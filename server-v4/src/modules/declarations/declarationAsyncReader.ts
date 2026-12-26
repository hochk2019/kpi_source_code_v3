import type { BusinessSnapshotReader } from '../../persistence/businessSnapshotReader.js';

export interface DeclarationAsyncReader {
  getSourceKind(): ReturnType<BusinessSnapshotReader['getSourceKind']>;
  getHotPathKeys(): ReturnType<BusinessSnapshotReader['getHotPathKeys']>;
  getLegacyDbFile(): string | null;
  readDeclarationRows(): Promise<unknown[]>;
  /** Chỉ tờ khai trong [from, to] (ngày khai). Thiếu hỗ trợ thì caller lọc sau khi đọc toàn bảng. */
  readDeclarationRowsInRange?(from: string, to: string): Promise<unknown[]>;
  readDeclarationRowsByKeys?(keys: string[]): Promise<unknown[]>;
  /** Bản ghi có Số 11 (`declaration_no`) thuộc danh sách, mọi nhánh. Reader không lọc được thì bỏ trống. */
  readDeclarationRowsBySoTk?(soTks: string[]): Promise<unknown[]>;
  /** ECUS cần cả các nhánh cùng số trong nhật ký xóa để đối chiếu khi nguồn không có nhánh. */
  readDeletedDeclarationKeys?(keys: string[], includeHardDeleted?: boolean): Promise<string[]>;
  /** spec hq-office-stats: danh mục mã chi cục -> tên hiển thị. Reader không có bảng thì trả rỗng. */
  readHqOfficeCatalog?(): Promise<Array<{ maHq: string; displayName: string }>>;
}

export function createDeclarationAsyncReader(reader: BusinessSnapshotReader): DeclarationAsyncReader {
  return {
    getSourceKind: () => reader.getSourceKind(),
    getHotPathKeys: () => reader.getHotPathKeys(),
    getLegacyDbFile: () => reader.getLegacyDbFile(),
    readDeclarationRows: async () => reader.readDeclarationRows(),
  };
}
