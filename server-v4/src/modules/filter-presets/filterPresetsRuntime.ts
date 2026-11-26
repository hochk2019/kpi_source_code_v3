import { toUsernameKey } from '../auth/authShared.js';
import {
  normalizeUserPresetEntry,
  rebuildPresetCollection,
  sanitizeFilterPresetScope,
  sanitizePresetFilters,
  sanitizePresetName,
  sortPresetsByUpdatedAt,
  type FilterPreset,
  type FilterPresetUserEntry,
  type FilterPresetsStore,
} from './filterPresetsStore.js';
import type { FilterPresetsRuntime } from './filterPresetsRoutes.js';
import crypto from 'node:crypto';

type PresetError = Error & { code?: string };

function presetError(code: string, message: string): PresetError {
  const error: PresetError = new Error(message);
  error.code = code;
  return error;
}

const AUDIT_LOG_LIMIT = 200;

export type FilterPresetsRuntimeDeps = {
  store: FilterPresetsStore;
};

// Runtime đầy đủ cho /api/v4/filter-presets: CRUD theo tài khoản, lưu qua FilterPresetsStore.
export function createFilterPresetsRuntime({ store }: FilterPresetsRuntimeDeps): FilterPresetsRuntime {
  const auditLogs: { actor: string; action: string; detail: string; at: string }[] = [];

  async function loadEntry(username: string): Promise<{ userKey: string; entry: FilterPresetUserEntry }> {
    const userKey = toUsernameKey(username);
    if (!userKey) {
      return { userKey: '', entry: { presets: [], updatedAt: null } };
    }
    const stored = await store.readUserEntry(userKey);
    return { userKey, entry: normalizeUserPresetEntry(stored) };
  }

  async function saveEntry(
    userKey: string,
    entry: FilterPresetUserEntry | null,
    actor: string,
  ): Promise<string> {
    const written = await store.writeUserEntry(userKey, entry, actor);
    return written.updatedAt;
  }

  return {
    sanitizeFilterPresetScope,

    async listFilterPresetsForUser(username, { scope } = {}) {
      const normalizedScope = scope ? sanitizeFilterPresetScope(scope) : null;
      const { entry } = await loadEntry(username);
      const list = normalizedScope
        ? entry.presets.filter((item) => item.scope === normalizedScope)
        : entry.presets;
      return {
        presets: sortPresetsByUpdatedAt(list),
        updatedAt: entry.updatedAt || null,
      };
    },

    async createFilterPresetForUser(username, payload = {}, { actor = 'system' } = {}) {
      const { userKey, entry } = await loadEntry(username);
      if (!userKey) {
        throw presetError('INVALID_USER', 'Thiếu thông tin tài khoản để lưu bộ lọc.');
      }
      const body = (payload ?? {}) as Record<string, unknown>;
      const filters = sanitizePresetFilters(body.filters);
      if (Object.keys(filters).length === 0) {
        throw presetError('INVALID_FILTERS', 'Không có điều kiện lọc hợp lệ để lưu.');
      }
      const now = new Date().toISOString();
      const preset: FilterPreset = {
        id: crypto.randomUUID(),
        scope: sanitizeFilterPresetScope(body.scope),
        name: sanitizePresetName(body.name),
        filters,
        createdAt: now,
        updatedAt: now,
      };
      const nextPresets = rebuildPresetCollection(entry.presets, { upsert: preset });
      const updatedAt = nextPresets[0]?.updatedAt || now;
      await saveEntry(userKey, { presets: nextPresets, updatedAt }, actor);
      return { preset, presets: nextPresets, updatedAt };
    },

    async updateFilterPresetForUser(username, presetId, payload = {}, { actor = 'system' } = {}) {
      const id = `${presetId || ''}`.trim();
      if (!id) {
        throw presetError('INVALID_ID', 'Thiếu mã bộ lọc cần cập nhật.');
      }
      const { userKey, entry } = await loadEntry(username);
      if (!userKey) {
        throw presetError('INVALID_USER', 'Thiếu thông tin tài khoản để cập nhật bộ lọc.');
      }
      const existing = entry.presets.find((item) => item.id === id);
      if (!existing) {
        throw presetError('NOT_FOUND', 'Không tìm thấy bộ lọc đã lưu tương ứng.');
      }
      const body = (payload ?? {}) as Record<string, unknown>;
      const filters = Object.prototype.hasOwnProperty.call(body, 'filters')
        ? sanitizePresetFilters(body.filters)
        : existing.filters;
      if (Object.keys(filters).length === 0) {
        throw presetError('INVALID_FILTERS', 'Không có điều kiện lọc hợp lệ để lưu.');
      }
      const name = Object.prototype.hasOwnProperty.call(body, 'name')
        ? sanitizePresetName(body.name)
        : existing.name;
      const now = new Date().toISOString();
      const preset: FilterPreset = { ...existing, name, filters, updatedAt: now };
      const nextPresets = rebuildPresetCollection(entry.presets, { upsert: preset });
      const updatedAt = nextPresets[0]?.updatedAt || now;
      await saveEntry(userKey, { presets: nextPresets, updatedAt }, actor);
      return { preset, presets: nextPresets, updatedAt };
    },

    async deleteFilterPresetForUser(username, presetId, { actor = 'system' } = {}) {
      const id = `${presetId || ''}`.trim();
      if (!id) {
        throw presetError('INVALID_ID', 'Thiếu mã bộ lọc cần xoá.');
      }
      const { userKey, entry } = await loadEntry(username);
      if (!userKey) {
        throw presetError('INVALID_USER', 'Thiếu thông tin tài khoản để xoá bộ lọc.');
      }
      const existing = entry.presets.find((item) => item.id === id);
      if (!existing) {
        throw presetError('NOT_FOUND', 'Không tìm thấy bộ lọc đã lưu tương ứng.');
      }
      const nextPresets = rebuildPresetCollection(entry.presets, { removeId: id });
      const updatedAt = nextPresets[0]?.updatedAt || null;
      await saveEntry(userKey, { presets: nextPresets, updatedAt }, actor);
      return { deleted: true, presets: nextPresets, updatedAt, removed: existing };
    },

    pushAuditLog(entry) {
      auditLogs.unshift({
        actor: entry.actor,
        action: entry.action,
        detail: entry.detail,
        at: new Date().toISOString(),
      });
      if (auditLogs.length > AUDIT_LOG_LIMIT) {
        auditLogs.length = AUDIT_LOG_LIMIT;
      }
    },
  };
}
