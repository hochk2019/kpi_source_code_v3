import {
  cloneAdjustmentSettings,
  createDefaultAdjustmentSettings,
  type KpiAdjustmentsStore,
} from './kpiAdjustmentsStore.js';

const STORE_NOT_CONFIGURED_ERROR = 'KPI adjustments write store is not configured.';

export function createNoopKpiAdjustmentsStore(): KpiAdjustmentsStore {
  return {
    async readAdjustmentById() {
      return null;
    },
    async createAdjustment() {
      throw new Error(STORE_NOT_CONFIGURED_ERROR);
    },
    async updateAdjustment() {
      throw new Error(STORE_NOT_CONFIGURED_ERROR);
    },
    async softDeleteAdjustment() {
      throw new Error(STORE_NOT_CONFIGURED_ERROR);
    },
    async readSettings() {
      return cloneAdjustmentSettings(createDefaultAdjustmentSettings());
    },
    async writeSettings(settings) {
      return cloneAdjustmentSettings(settings);
    },
    async readSlipCatalogDocument() {
      return null;
    },
    async hasSlipCatalogDocument() {
      return false;
    },
    async saveSlipCatalogDocument() {
      throw new Error(STORE_NOT_CONFIGURED_ERROR);
    },
    async listSlipCatalogVersions() {
      return [];
    },
    async readSlipCatalogVersion() {
      return null;
    },
    async readSlipCatalogSnapshot() {
      return null;
    },
    async countSlipUsageByOptionKey() {
      return {};
    },
    async runInTransaction(work) {
      return work(createNoopKpiAdjustmentsStore());
    },
  };
}
