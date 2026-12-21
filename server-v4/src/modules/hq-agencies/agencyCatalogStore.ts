import type { AgencyCatalogEntry, AgencyCatalogWriteValues } from './agencyCatalog.js';
import type { AgencyOverviewFacts } from './agencyOverview.js';

export type AgencyCatalogItem = AgencyCatalogEntry & {
  needsReview: boolean;
  updatedAt: string;
};

export type AgencyCatalogLabelMatch = {
  id: string;
  label: string;
  labelNormalized: string;
};

export interface AgencyCatalogStore {
  listItems(): Promise<AgencyCatalogItem[]>;
  getItemById(id: string): Promise<AgencyCatalogItem | null>;
  createItem(values: AgencyCatalogWriteValues, actorUsername: string): Promise<AgencyCatalogItem>;
  updateItem(id: string, values: AgencyCatalogWriteValues, actorUsername: string): Promise<AgencyCatalogItem | null>;
  deleteItem(id: string): Promise<boolean>;
  findByNormalizedLabels(labels: readonly string[]): Promise<AgencyCatalogLabelMatch[]>;
  /** Dữ kiện cho tổng quan Đại lý HQ (spec agency-machine-triage); thiếu thì route trả 501. */
  readOverviewFacts?(today: string): Promise<Omit<AgencyOverviewFacts, 'catalog'>>;
  /** Tạo đại lý chỉ có tên viết tắt; `null` = mọi tên đang gán chưa có trong danh mục. Trả số đại lý mới. */
  seedLabels?(labels: readonly string[] | null, actorUsername: string): Promise<number>;
}
