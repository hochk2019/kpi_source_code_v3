import type { AgencyCatalogEntry, AgencyCatalogWriteValues } from './agencyCatalog.js';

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
}
