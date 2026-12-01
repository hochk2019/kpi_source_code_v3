import {
  applyPartialUpdatesToRow as defaultApplyPartialUpdatesToRow,
  getDeclRowSimpleKey as defaultGetDeclRowSimpleKey,
  sanitizePartialDeclUpdates as defaultSanitizePartialDeclUpdates,
} from "./declMutationHelpers.js";
import { normalizeStr as defaultNormalizeStr } from "./storeCoreHelpers.js";

// Field nằm trong declarationPatchSchema (server-v4/.../declarationsRoutes.ts:96-120).
const PATCHABLE_FIELDS = new Set([
  "nhan_vien", "staffName", "staff_name_snapshot",
  "team", "teamName", "team_name_snapshot",
  "agency", "dai_ly", "agencyText", "agency_text",
  "licenses", "so_luong_gp", "licenseManualCount", "license_count",
  "licenseCodes", "license_codes", "licenseSourceCodes", "license_source_codes",
  "licenseExcludedCodes", "license_excluded_codes",
]);

// Máy chủ chỉ nhận body JSON tối đa 100 KB cho đường ghi thường; giữ mỗi lô dưới 60 KB và 200 tờ khai.
const DECL_PATCH_MAX_BATCH_BYTES = 60_000;
const DECL_PATCH_MAX_BATCH_ROWS = 200;
const PATCH_ENVELOPE_BYTES = 16;

function splitDeclPatchBatches(records) {
  const encoder = new TextEncoder();
  const batches = [];
  let current = [];
  let currentBytes = PATCH_ENVELOPE_BYTES;
  for (const record of records) {
    const bytes = encoder.encode(JSON.stringify({ key: record.key, updates: record.updates })).length + 1;
    const full =
      current.length >= DECL_PATCH_MAX_BATCH_ROWS || currentBytes + bytes > DECL_PATCH_MAX_BATCH_BYTES;
    if (current.length > 0 && full) {
      batches.push(current);
      current = [];
      currentBytes = PATCH_ENVELOPE_BYTES;
    }
    current.push(record);
    currentBytes += bytes;
  }
  if (current.length > 0) batches.push(current);
  return batches;
}

export function createDeclMutationStore({
  declarationsWriteApi = null,
  normalizeStr = defaultNormalizeStr,
  getDeclRowsRaw = () => [],
  getDeclRowSimpleKey = defaultGetDeclRowSimpleKey,
  sanitizePartialDeclUpdates = defaultSanitizePartialDeclUpdates,
  applyPartialUpdatesToRow = defaultApplyPartialUpdatesToRow,
  patchDeclRows = async () => {},
  applyAgenciesToDeclRows = (rows) => (Array.isArray(rows) ? rows : []),
  updateCachedItem = () => {},
  declKey = "",
  pushAuditLog = () => {},
  pushImportLog = () => {},
  buildDeclHistoryChanges = () => [],
  appendDeclHistoryEntry = () => null,
} = {}) {
  function normalizeKeyList(keys) {
    return Array.isArray(keys)
      ? keys.map((key) => String(key || "").trim()).filter(Boolean)
      : [];
  }

  async function saveDeclRowDiffs(
    deltas,
    { actor = "system", detail = "", allowReviewedOverride = false } = {},
  ) {
    const list = Array.isArray(deltas) ? deltas : [];
    const total = list.length;

    const rows = getDeclRowsRaw();
    const totalStored = Array.isArray(rows) ? rows.length : 0;

    if (!total || !Array.isArray(rows) || rows.length === 0) {
      return {
        success: false,
        total,
        updated: 0,
        locked: 0,
        missing: total,
        noChange: 0,
        invalid: 0,
        totalStored,
        lockedKeys: [],
        missingKeys: list.map((item) => (item && typeof item.key === "string" ? item.key : "")),
        noChangeKeys: [],
        invalidKeys: [],
      };
    }

    const actorName = normalizeStr(actor) || "system";
    const indexByKey = new Map();
    rows.forEach((row, idx) => {
      const key = getDeclRowSimpleKey(row);
      if (key) {
        indexByKey.set(key, idx);
      }
    });

    const lockedKeys = [];
    const missingKeys = [];
    const noChangeKeys = [];
    const invalidKeys = [];
    const changeRecords = [];

    for (const entry of list) {
      const key = typeof entry?.key === "string" ? entry.key.trim() : String(entry?.key || "").trim();
      if (!key) {
        invalidKeys.push("");
        continue;
      }
      const updates = entry && typeof entry === "object" ? entry.updates : null;
      const sanitizedUpdates = sanitizePartialDeclUpdates(updates);
      const changedFields = Object.keys(sanitizedUpdates);
      if (changedFields.length === 0) {
        noChangeKeys.push(key);
        continue;
      }
      const index = indexByKey.has(key) ? indexByKey.get(key) : -1;
      if (typeof index !== "number" || index < 0) {
        missingKeys.push(key);
        continue;
      }
      const current = rows[index] || {};
      if (current?.reviewed && !allowReviewedOverride) {
        lockedKeys.push(key);
        const actionDetail =
          detail && detail.trim().length > 0
            ? detail
            : `Chặn cập nhật tờ khai ${current.so_tk || "?"} do đã rà soát`;
        pushAuditLog({
          actor: actorName,
          action: "decl.update.blocked",
          detail: actionDetail,
          meta: { key, fields: changedFields, reason: "review lock" },
        });
        continue;
      }
      const { changed, nextRow } = applyPartialUpdatesToRow(current, sanitizedUpdates, {
        sanitized: true,
      });
      if (!changed) {
        noChangeKeys.push(key);
        continue;
      }
      changeRecords.push({
        key,
        index,
        updates: sanitizedUpdates,
        changedFields,
        previous: current,
        nextRow,
      });
    }

    if (!changeRecords.length) {
      return {
        success: false,
        total,
        updated: 0,
        locked: lockedKeys.length,
        missing: missingKeys.length,
        noChange: noChangeKeys.length,
        invalid: invalidKeys.length,
        totalStored,
        lockedKeys,
        missingKeys,
        noChangeKeys,
        invalidKeys,
      };
    }

    const summaryDetail =
      detail && detail.trim().length > 0
        ? detail.trim()
        : `Cập nhật ${changeRecords.length.toLocaleString("vi-VN")} tờ khai (patch)`;

    // Gửi từng lô nhỏ, chỉ gồm phần thay đổi; cache chỉ nhận những tờ máy chủ đã xác nhận.
    const savedRecords = [];
    let failure = null;
    for (const batch of splitDeclPatchBatches(changeRecords)) {
      let response;
      try {
        response = await patchDeclRows(
          batch.map((record) => ({ key: record.key, updates: record.updates })),
          { actor: actorName, detail: summaryDetail },
        );
      } catch (error) {
        if (savedRecords.length === 0) throw error;
        failure = error;
        break;
      }
      const skipped = new Set(
        (Array.isArray(response?.skippedKeys) ? response.skippedKeys : []).map((key) => String(key)),
      );
      for (const record of batch) {
        if (skipped.has(record.key)) missingKeys.push(record.key);
        else savedRecords.push(record);
      }
    }

    const nextRows = rows.slice();
    for (const record of savedRecords) {
      nextRows[record.index] = record.nextRow;
    }
    const annotatedRows = savedRecords.length ? applyAgenciesToDeclRows(nextRows) : nextRows;

    if (savedRecords.length) {
      for (const record of savedRecords) {
        const finalRow = annotatedRows[record.index] || record.nextRow;
        const historyChanges = buildDeclHistoryChanges(record.previous, finalRow, record.changedFields);
        if (historyChanges.length) {
          appendDeclHistoryEntry(record.key, {
            actor: actorName,
            ts: new Date().toISOString(),
            changes: historyChanges,
          });
        }
      }

      updateCachedItem(declKey, JSON.stringify(annotatedRows));

      pushAuditLog({
        actor: actorName,
        action: "decl.patch",
        detail: summaryDetail,
        meta: {
          total,
          updated: savedRecords.length,
          locked: lockedKeys.length,
          missing: missingKeys.length,
        },
      });
    }

    if (failure) {
      const reason = String(failure?.message || "lỗi không xác định").replace(/[.\s]+$/, "");
      const partial = new Error(
        `Đã lưu ${savedRecords.length}/${changeRecords.length} tờ khai. Phần còn lại chưa lưu được: ${reason}. ` +
          'Bấm "Lưu chỉnh sửa" lần nữa để lưu tiếp.',
      );
      partial.cause = failure;
      partial.status = failure?.status;
      partial.code = failure?.code;
      partial.savedRows = savedRecords.map((record) => ({
        key: record.key,
        row: annotatedRows[record.index] || record.nextRow,
      }));
      throw partial;
    }

    return {
      success: savedRecords.length > 0,
      total,
      updated: savedRecords.length,
      locked: lockedKeys.length,
      missing: missingKeys.length,
      noChange: noChangeKeys.length,
      invalid: invalidKeys.length,
      totalStored: annotatedRows.length,
      lockedKeys,
      missingKeys,
      noChangeKeys,
      invalidKeys,
    };
  }

  // W1: sửa một tờ khai qua PATCH /api/v4/declarations/:key; server là nguồn sự thật.
  async function updateDeclRowFields(
    rowKey,
    updates,
    { actor = "system", detail = "", allowReviewedOverride = false } = {},
  ) {
    const key = typeof rowKey === "string" ? rowKey.trim() : String(rowKey || "").trim();
    if (!key) return { success: false, reason: "invalid-key" };

    const rows = getDeclRowsRaw();
    if (!Array.isArray(rows) || rows.length === 0) return { success: false, reason: "empty" };
    const index = rows.findIndex((row) => getDeclRowSimpleKey(row) === key);
    if (index === -1) return { success: false, reason: "not-found" };

    const current = rows[index] || {};
    const sanitized = sanitizePartialDeclUpdates(updates);
    const body = {};
    for (const field of Object.keys(sanitized)) {
      if (PATCHABLE_FIELDS.has(field)) body[field] = sanitized[field];
    }
    const changedFields = Object.keys(body);
    if (changedFields.length === 0) return { success: false, reason: "no-change" };

    const actorName = normalizeStr(actor) || "system";
    if (current?.reviewed && !allowReviewedOverride) {
      pushAuditLog({
        actor: actorName,
        action: "decl.update.blocked",
        detail:
          detail && detail.trim().length > 0
            ? detail
            : `Chặn cập nhật tờ khai ${current.so_tk || "?"} do đã rà soát`,
        meta: { key, fields: changedFields, reason: "review lock" },
      });
      return { success: false, reason: "review-locked" };
    }

    const { changed } = applyPartialUpdatesToRow(current, body, { sanitized: true });
    if (!changed) return { success: false, reason: "no-change" };

    if (!declarationsWriteApi) {
      throw new Error("declarationsWriteApi chưa được cấu hình cho declMutationStore.");
    }
    const response = await declarationsWriteApi.patchDeclaration(key, body);
    const record = response && typeof response.data === "object" && response.data ? response.data : {};
    const updated = { ...current, ...record };

    const latest = getDeclRowsRaw();
    const nextRows = (Array.isArray(latest) ? latest : rows).slice();
    const latestIndex = nextRows.findIndex((row) => getDeclRowSimpleKey(row) === key);
    nextRows[latestIndex === -1 ? index : latestIndex] = updated;
    updateCachedItem(declKey, JSON.stringify(nextRows));

    const historyChanges = buildDeclHistoryChanges(current, updated, changedFields);
    const historyEntry = historyChanges.length
      ? appendDeclHistoryEntry(key, {
          actor: actorName,
          ts: new Date().toISOString(),
          changes: historyChanges,
        })
      : null;

    pushAuditLog({
      actor: actorName,
      action: "decl.update.partial",
      detail:
        detail && detail.trim().length > 0
          ? detail
          : `Cập nhật ${changedFields.join(", ")} của tờ khai ${current.so_tk || "?"}`,
      meta: historyEntry
        ? { key, fields: changedFields, historyEntryId: historyEntry.id }
        : { key, fields: changedFields },
    });

    return { success: true, row: updated };
  }

  // W3/W4: xóa qua POST /imports/delete (N3). Server ghi event/log; client không ghi decl_rows_v1.
  async function deleteViaApi(keys, mode, { actor, detail }) {
    const list = normalizeKeyList(keys);
    const empty = { reviewLocked: 0, reviewLockedKeys: [], keys: [], missingKeys: [] };
    if (list.length === 0) {
      return mode === "soft"
        ? { ...empty, deleted: 0, alreadyDeleted: 0, missing: 0, alreadyDeletedKeys: [] }
        : { ...empty, removed: 0, missing: 0 };
    }
    if (!declarationsWriteApi) {
      throw new Error("declarationsWriteApi chưa được cấu hình cho declMutationStore.");
    }

    const actorName = normalizeStr(actor) || "system";
    const reason = detail && detail.trim().length > 0 ? detail.trim() : undefined;
    const response = await declarationsWriteApi.deleteDeclarations({ keys: list, mode, reason });
    const outcomes = Array.isArray(response?.outcomes) ? response.outcomes : [];
    const keysOf = (name) => outcomes.filter((o) => o?.outcome === name).map((o) => o.key);
    const count = (name, listKeys) => Number(response?.[name]) || listKeys.length;

    const doneKeys = keysOf("done");
    const alreadyKeys = keysOf("already");
    const notFoundKeys = keysOf("not_found");
    const reviewLockedKeys = keysOf("review_locked");
    const done = count("done", doneKeys);
    const reviewLocked = count("reviewLocked", reviewLockedKeys);
    const missing = count("notFound", notFoundKeys);

    if (done > 0) {
      const label = mode === "soft" ? "Đánh dấu xóa" : "Xóa vĩnh viễn";
      pushAuditLog({
        actor: actorName,
        action: mode === "soft" ? "decl.delete.soft" : "decl.delete.hard",
        detail: reason || `${label} ${done.toLocaleString("vi-VN")} tờ khai từ giao diện Import Data`,
        meta: { count: done, keys: doneKeys.slice() },
      });
    }

    if (mode === "soft") {
      return {
        deleted: done,
        alreadyDeleted: count("already", alreadyKeys),
        missing,
        reviewLocked,
        keys: doneKeys,
        alreadyDeletedKeys: alreadyKeys,
        missingKeys: notFoundKeys,
        reviewLockedKeys,
      };
    }
    return {
      removed: done,
      missing,
      reviewLocked,
      keys: doneKeys,
      missingKeys: notFoundKeys,
      reviewLockedKeys,
    };
  }

  const softDeleteDeclRows = (keys, { actor = "system", detail = "" } = {}) =>
    deleteViaApi(keys, "soft", { actor, detail });

  const hardDeleteDeclRows = (keys, { actor = "system", detail = "" } = {}) =>
    deleteViaApi(keys, "hard", { actor, detail });

  // W5: khôi phục qua POST /imports/restore (N4). Server ghi event; client không ghi decl_rows_v1.
  async function restoreDeclRows(keys, { actor = "system", detail = "" } = {}) {
    const list = normalizeKeyList(keys);
    if (list.length === 0) {
      return { restored: 0, skipped: 0, failed: 0, restoredKeys: [], skippedKeys: [], failedKeys: [] };
    }
    if (!declarationsWriteApi) {
      throw new Error("declarationsWriteApi chưa được cấu hình cho declMutationStore.");
    }

    const actorName = normalizeStr(actor) || "system";
    const baseDetail =
      detail && detail.trim().length > 0
        ? detail.trim()
        : "Khôi phục trạng thái xóa mềm từ giao diện Import Data";
    const response = await declarationsWriteApi.restoreDeclarations({
      keys: list,
      reason: baseDetail.slice(0, 200),
    });
    const outcomes = Array.isArray(response?.outcomes) ? response.outcomes : [];
    const keysOf = (name) => outcomes.filter((o) => o?.outcome === name).map((o) => o.key);
    const restoredKeys = keysOf("done");
    const skippedKeys = keysOf("already");
    const failedKeys = [
      ...keysOf("review_locked").map((key) => ({ key, reason: "review-locked" })),
      ...keysOf("not_found").map((key) => ({ key, reason: "not-found" })),
    ];

    const restored = restoredKeys.length;
    if (restored > 0) {
      const message = baseDetail.includes("Khôi phục")
        ? `${baseDetail} (${restored.toLocaleString("vi-VN")} tờ khai)`
        : `${baseDetail} - khôi phục ${restored.toLocaleString("vi-VN")} tờ khai`;
      pushImportLog({
        actor: actorName,
        kind: "info",
        message,
        meta: { count: restored, keys: restoredKeys.slice() },
      });
    }

    return {
      restored,
      skipped: skippedKeys.length,
      failed: failedKeys.length,
      restoredKeys,
      skippedKeys,
      failedKeys,
    };
  }
  async function markDeclRowsReviewed(keys, { actor = "system", note = "Đánh dấu rà soát" } = {}) {
    const list = normalizeKeyList(keys);
    if (list.length === 0) {
      return 0;
    }

    const keySet = new Set(list);
    const actorName = normalizeStr(actor) || "system";
    const timestamp = new Date().toISOString();
    const rows = getDeclRowsRaw();
    let changed = 0;

    const nextRows = rows.map((row) => {
      if (!row || typeof row !== "object") return row;
      const key = getDeclRowSimpleKey(row);
      if (!keySet.has(key)) {
        return row;
      }
      if (row.reviewed && row.reviewed_by && row.reviewed_at) {
        return row;
      }
      changed += 1;
      return {
        ...row,
        reviewed: true,
        reviewed_by: actorName,
        reviewed_at: timestamp,
      };
    });

    if (changed === 0) {
      return 0;
    }

    // W6: chỉ cập nhật cache; server ghi qua alerts API (không PUT decl_rows_v1).
    updateCachedItem(declKey, JSON.stringify(nextRows));

    pushAuditLog({
      actor: actorName,
      action: "decl.review",
      detail: `${note} ${changed} tờ khai`,
      meta: { count: changed },
    });

    return changed;
  }

  async function unmarkDeclRowsReviewed(keys, { actor = "system", note = "Bỏ đánh dấu rà soát" } = {}) {
    const list = normalizeKeyList(keys);
    if (list.length === 0) {
      return 0;
    }

    const keySet = new Set(list);
    const actorName = normalizeStr(actor) || "system";
    const rows = getDeclRowsRaw();
    let changed = 0;

    const nextRows = rows.map((row) => {
      if (!row || typeof row !== "object") return row;
      const key = getDeclRowSimpleKey(row);
      if (!keySet.has(key)) {
        return row;
      }
      if (!row.reviewed) {
        return row;
      }
      changed += 1;
      const next = { ...row };
      delete next.reviewed;
      delete next.reviewed_at;
      delete next.reviewed_by;
      return next;
    });

    if (changed === 0) {
      return 0;
    }

    // W6: chỉ cập nhật cache; server ghi qua alerts API (không PUT decl_rows_v1).
    updateCachedItem(declKey, JSON.stringify(nextRows));

    pushAuditLog({
      actor: actorName,
      action: "decl.unreview",
      detail: `${note} ${changed} tờ khai`,
      meta: { count: changed },
    });

    return changed;
  }

  return {
    saveDeclRowDiffs,
    updateDeclRowFields,
    softDeleteDeclRows,
    hardDeleteDeclRows,
    restoreDeclRows,
    markDeclRowsReviewed,
    unmarkDeclRowsReviewed,
  };
}
