import { MstAssignmentsHttpError } from './mstAssignmentChanges.js';
import type { MstChange, MstRow } from './mstAssignmentSchemas.js';

export type MstBatchResult = { created: number; updated: number; deleted: number; historyCount: number; rows: MstRow[] };
export type MstDiscoverySource = 'ecus' | 'file' | 'scan';
export type MstDiscoveredTaxCodeItem = { mst: string; company: string };
export type MstDiscoveryRegistrationResult = { added: string[]; rows: MstRow[] };

/** Đường ghi gán MST. `rows` trả về là toàn bộ danh sách sau khi ghi, theo đúng phép chiếu của bộ đọc. */
export interface MstAssignmentsStore {
  applyChanges(input: { changes: MstChange[]; actor: string; now: string }): Promise<MstBatchResult>;
  syncCompanyNames(input: {
    items: Array<{ mst: string; company: string }>;
    actor: string;
  }): Promise<{ updated: number; rows: MstRow[] }>;
  registerDiscoveredTaxCodes(input: {
    items: MstDiscoveredTaxCodeItem[];
    actor: string;
    source: MstDiscoverySource;
    now: string;
  }): Promise<MstDiscoveryRegistrationResult>;
}

/** Chế độ lưu dự phòng (SQLite) chưa có đường ghi gán MST: báo 501 thay vì báo thành công giả. */
export function createUnsupportedMstAssignmentsStore(): MstAssignmentsStore {
  const unsupported = async (): Promise<never> => {
    throw new MstAssignmentsHttpError(501, 'persistence_unsupported', 'Chế độ lưu dự phòng (SQLite) chưa hỗ trợ lưu gán MST.');
  };
  return { applyChanges: unsupported, syncCompanyNames: unsupported, registerDiscoveredTaxCodes: unsupported };
}
