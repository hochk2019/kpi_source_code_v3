import type {
  BusinessHotPathKey,
  BusinessSnapshotReader,
  BusinessSnapshotSourceKind,
} from '../../persistence/businessSnapshotReader.js';

export interface MstAssignmentAsyncReader {
  getSourceKind(): BusinessSnapshotSourceKind;
  getHotPathKeys(): readonly BusinessHotPathKey[];
  getLegacyDbFile(): string | null;
  readMstAssignmentRows(): Promise<unknown[]>;
  /** Lịch sử gán MST dạng `mst_history_v1`, mới nhất trước. Bộ đọc không có bảng lịch sử thì bỏ trống; nơi gọi coi là `[]`. */
  readHistoryEntries?(limit?: number): Promise<unknown[]>;
}

export function createMstAssignmentAsyncReader(
  reader: BusinessSnapshotReader,
): MstAssignmentAsyncReader {
  return {
    getSourceKind: () => reader.getSourceKind(),
    getHotPathKeys: () => reader.getHotPathKeys(),
    getLegacyDbFile: () => reader.getLegacyDbFile(),
    readMstAssignmentRows: async () => reader.readMstAssignmentRows(),
  };
}
