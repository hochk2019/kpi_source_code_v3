// Lệnh ghi bộ quy tắc KPI. Mọi lệnh gọi API v4 (`/api/v4/kpi-rules`), chờ máy chủ xác nhận, rồi mới
// cập nhật cache bằng đúng tập quy tắc máy chủ trả về. Lỗi thì ném lại (câu tiếng Việt của máy chủ) và
// cache giữ nguyên. Lịch sử phiên bản do máy chủ ghi. `rules.js` re-export các hàm này.
import { RULES_KEY, pushAuditLog } from './store.js';
import { updateCachedItem } from './storageClient.js';
import { createRulesApi } from './rulesApi.js';
import { loadRuleCollection, normalizeCollection, normalizeRule } from './rules.js';

const LEGACY_KEY_ACTIVE = 'kpi_rules';
const rulesApi = createRulesApi();

const clone = (value) => JSON.parse(JSON.stringify(value ?? null));
const normText = (value) => String(value ?? '').trim();

/**
 * Bộ quy tắc gửi lên máy chủ. JSON không chứa được Infinity (thành `null`), nên bậc "từ X trở lên" được
 * gửi không có `to`; ngày áp dụng gửi đúng phần yyyy-mm-dd (dữ liệu cũ có thể ở dạng ISO).
 */
function toWireRuleSet(rule) {
  const wire = clone(rule);
  for (const group of Object.values(wire?.groups ?? {})) {
    for (const tier of Array.isArray(group?.tiers) ? group.tiers : []) {
      if (tier && tier.to === null) delete tier.to;
    }
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(wire.applyFrom ?? '')) {
    wire.applyFrom = wire.applyFrom.slice(0, 10);
  }
  return wire;
}

/** Ghi tập quy tắc máy chủ trả về vào cache (kèm khóa phụ `kpi_rules` của bộ đang dùng) và trả tập đã chuẩn hóa. */
function applyServerCollection(data) {
  const collection = data?.collection;
  if (!collection || !Array.isArray(collection.sets) || collection.sets.length === 0) {
    throw new Error('Máy chủ không trả về bộ quy tắc đã lưu. Vui lòng tải lại trang.');
  }
  updateCachedItem(RULES_KEY, collection);
  const normalized = loadRuleCollection();
  const activeRule = normalized.sets.find((rule) => rule.id === normalized.activeId) || normalized.sets[0];
  if (activeRule) {
    updateCachedItem(LEGACY_KEY_ACTIVE, JSON.stringify(activeRule));
  }
  return normalized;
}

async function writeRuleSet(normalizedRule, { actor, setAsDefault, action = 'save', checkVersion = true, restoredFromVersion, detail, returnResult = false, effectiveFrom }) {
  const stored = loadRuleCollection().sets.find((entry) => entry.id === normalizedRule.id);
  const ruleSet = toWireRuleSet(normalizedRule);
  const data = stored
    ? await rulesApi.saveRuleSet(ruleSet.id, {
      ruleSet,
      expectedVersion: checkVersion ? stored.version : undefined,
      setAsDefault: setAsDefault ? true : undefined,
      action,
      restoredFromVersion,
      effectiveFrom: effectiveFrom || undefined,
    })
    : await rulesApi.createRuleSet({ ruleSet, setAsDefault: setAsDefault ? true : undefined });

  const collection = applyServerCollection(data);
  const saved = collection.sets.find((entry) => entry.id === (data?.ruleSet?.id || ruleSet.id)) || normalizeRule(data?.ruleSet || ruleSet);

  pushAuditLog({
    actor,
    action: 'rules.save',
    detail: detail || `Lưu bộ quy tắc ${saved.name}`,
    meta: { ruleId: saved.id, version: saved.version },
  });
  // spec unknown-type-codes: báo cho useUnknownTypeCodes tải lại — mã vừa được thêm vào nhóm
  // phải biến mất khỏi cảnh báo ngay, không chờ nhịp 60 s. Guard window: test node không có DOM.
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new Event('kpi:rules-saved'));
  }
  // returnResult: nơi gọi cần cả kết quả đối chiếu giấy phép máy chủ đã làm (design 7.4); null khi máy chủ không gửi.
  if (returnResult) {
    return { ruleSet: clone(saved), licenseReconcile: data?.licenseReconcile ?? null };
  }
  return clone(saved);
}

export async function saveRules(ruleInput, opts = {}) {
  const collection = loadRuleCollection();
  const ruleId = normText(ruleInput?.id || ruleInput?.key) || opts.ruleId || collection.activeId;
  const normalizedRule = normalizeRule({ ...clone(ruleInput), id: ruleId });
  return writeRuleSet(normalizedRule, {
    actor: opts.actor || 'system',
    setAsDefault: opts.setAsDefault,
    action: opts.action,
    detail: opts.detail,
    returnResult: opts.returnResult,
    effectiveFrom: opts.effectiveFrom,
  });
}

/** Xem trước phần đối chiếu giấy phép nếu lưu bản nháp (chỉ đọc, không đổi cache). */
export async function previewRuleReconcile(ruleInput) {
  const normalizedRule = normalizeRule(clone(ruleInput));
  return rulesApi.previewReconcile(normalizedRule.id, toWireRuleSet(normalizedRule));
}

/** Thêm bộ quy tắc mới; trả bộ máy chủ đã lưu (có mã và phiên bản). */
export async function addRuleSet(template, { actor = 'system' } = {}) {
  return writeRuleSet(normalizeRule(template), { actor });
}

/** Khôi phục một phiên bản cũ: ghi đè có chủ đích (không so phiên bản) sau khi người dùng đã xác nhận. */
export async function restoreRuleVersion(snapshotInput, opts = {}) {
  if (!snapshotInput || typeof snapshotInput !== 'object') {
    throw new Error('Thiếu dữ liệu snapshot cần khôi phục');
  }

  const actor = opts.actor || 'system';
  const normalizedSnapshot = normalizeRule(snapshotInput);
  const restored = await writeRuleSet(normalizedSnapshot, {
    actor,
    setAsDefault: opts.setAsDefault,
    action: 'restore',
    checkVersion: false,
    restoredFromVersion: normalizedSnapshot.version || 0,
    effectiveFrom: opts.effectiveFrom,
    detail: opts.detail || `Khôi phục phiên bản ${normalizedSnapshot.version || ''} của ${normalizedSnapshot.name}`,
  });

  pushAuditLog({
    actor,
    action: 'rules.rollback',
    detail: `Khôi phục bộ quy tắc ${restored.name} về phiên bản ${restored.version}`,
    meta: { ruleId: restored.id, restoredFromVersion: normalizedSnapshot.version || 0, version: restored.version },
  });
  return restored;
}

export async function setDefaultRule(ruleId, { actor = 'system', effectiveFrom } = {}) {
  const collection = loadRuleCollection();
  const normalizedId = normText(ruleId);
  if (!normalizedId || collection.activeId === normalizedId || !collection.sets.some((rule) => rule.id === normalizedId)) {
    return clone(collection);
  }

  const persisted = applyServerCollection(await rulesApi.activateRuleSet(normalizedId, { effectiveFrom: effectiveFrom || undefined }));
  const activeRule = persisted.sets.find((rule) => rule.id === persisted.activeId) || null;
  pushAuditLog({
    actor,
    action: 'rules.set_default',
    detail: activeRule ? `Đặt "${activeRule.name}" làm mặc định` : 'Đặt bộ quy tắc mặc định',
    meta: { ruleId: normalizedId },
  });
  return clone(persisted);
}

export async function deleteRule(ruleId, { actor = 'system' } = {}) {
  const collection = loadRuleCollection();
  const normalizedId = normText(ruleId);
  if (!normalizedId) {
    throw new Error('Thiếu mã bộ quy tắc cần xóa');
  }
  if (collection.sets.length <= 1) {
    throw new Error('Không thể xóa bộ quy tắc cuối cùng');
  }
  const removed = collection.sets.find((entry) => entry.id === normalizedId);
  if (!removed) {
    return clone(collection);
  }

  const persisted = applyServerCollection(await rulesApi.deleteRuleSet(normalizedId, { expectedVersion: removed.version }));
  pushAuditLog({
    actor,
    action: 'rules.delete',
    detail: `Xóa bộ quy tắc ${removed.name}`,
    meta: { ruleId: normalizedId },
  });
  return clone(persisted);
}

/** Khôi phục toàn bộ từ file sao lưu: thay tập quy tắc trên máy chủ bằng tập trong file. */
export async function restoreRuleCollection(collectionInput, { actor = 'system', effectiveFrom } = {}) {
  const normalized = normalizeCollection(collectionInput);
  const persisted = applyServerCollection(
    await rulesApi.restoreRuleCollection(
      {
        version: 2,
        activeId: normalized.activeId,
        sets: normalized.sets.map(toWireRuleSet),
      },
      { effectiveFrom: effectiveFrom || undefined },
    ),
  );
  const activeRule = persisted.sets.find((entry) => entry.id === persisted.activeId);
  pushAuditLog({
    actor,
    action: 'rules.restore_collection',
    detail: `Khôi phục ${persisted.sets.length} bộ quy tắc`,
    meta: { activeId: persisted.activeId, activeName: activeRule?.name || '' },
  });
  return clone(persisted);
}
