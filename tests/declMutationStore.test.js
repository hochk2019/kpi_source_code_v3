import { describe, expect, it, vi } from "vitest";

import { createDeclMutationStore } from "../src/lib/declMutationStore.js";

function cloneRows(rows) {
  return rows.map((row) => ({ ...row }));
}

function createHarness({ currentRows = [], patchImpl = null } = {}) {
  const state = {
    currentRows: cloneRows(currentRows),
    cache: new Map(),
    auditLogs: [],
    importLogs: [],
    historyEntries: [],
    deletedLogEntries: [],
    patchCalls: [],
  };

  const normalizeStr = vi.fn((value) => (value == null ? "" : String(value).trim()));
  const getDeclRowsRaw = vi.fn(() => state.currentRows);
  const getDeclRowSimpleKey = vi.fn((row) => {
    const soTk = row?.so_tk == null ? "" : String(row.so_tk).trim();
    const nhanh = row?.nhanh == null ? "" : String(row.nhanh).trim();
    return soTk ? `${soTk}_${nhanh}` : "";
  });
  const sanitizePartialDeclUpdates = vi.fn((updates) => {
    if (!updates || typeof updates !== "object") {
      return {};
    }
    const safe = {};
    Object.entries(updates).forEach(([key, value]) => {
      if (value !== undefined) {
        safe[key] = value;
      }
    });
    return safe;
  });
  const applyPartialUpdatesToRow = vi.fn((row, updates) => {
    const nextRow = { ...(row || {}) };
    let changed = false;
    Object.entries(updates || {}).forEach(([key, value]) => {
      if (!Object.is(nextRow[key], value)) {
        nextRow[key] = value;
        changed = true;
      }
    });
    return { changed, nextRow };
  });
  const patchDeclRows = vi.fn(async (payload, options) => {
    state.patchCalls.push({ payload, options });
    return patchImpl ? patchImpl(payload, state.patchCalls.length) : undefined;
  });
  const applyAgenciesToDeclRows = vi.fn((rows) =>
    cloneRows(rows).map((row) => ({
      ...row,
      agencyApplied: row.mst ? `agency:${row.mst}` : "",
    })),
  );
  const updateCachedItem = vi.fn((key, value) => {
    state.cache.set(key, value);
  });
  const pushAuditLog = vi.fn((entry) => {
    state.auditLogs.push(entry);
  });
  const pushImportLog = vi.fn((entry) => {
    state.importLogs.push(entry);
  });
  const buildDeclHistoryChanges = vi.fn((current, nextRow, changedFields) =>
    (Array.isArray(changedFields) ? changedFields : []).map((field) => ({
      field,
      before: current?.[field],
      after: nextRow?.[field],
    })),
  );
  const appendDeclHistoryEntry = vi.fn((rowKey, entry) => {
    const nextEntry = { id: `hist-${state.historyEntries.length + 1}`, rowKey, ...entry };
    state.historyEntries.push(nextEntry);
    return nextEntry;
  });

  const patchDeclaration = vi.fn(async (key, fields) => {
    const row = state.currentRows.find((item) => getDeclRowSimpleKey(item) === key) || {};
    return { ok: true, data: { ...row, ...fields } };
  });
  const deleteDeclarations = vi.fn(async ({ keys }) => ({
    done: keys.length,
    notFound: 0,
    already: 0,
    reviewLocked: 0,
    outcomes: keys.map((key) => ({ key, outcome: "done" })),
  }));
  const restoreDeclarations = vi.fn(async ({ keys }) => ({
    done: keys.length,
    notFound: 0,
    already: 0,
    reviewLocked: 0,
    outcomes: keys.map((key) => ({ key, outcome: "done" })),
  }));
  const declarationsWriteApi = { patchDeclaration, deleteDeclarations, restoreDeclarations };

  const store = createDeclMutationStore({
    declarationsWriteApi,
    normalizeStr,
    getDeclRowsRaw,
    getDeclRowSimpleKey,
    sanitizePartialDeclUpdates,
    applyPartialUpdatesToRow,
    patchDeclRows,
    applyAgenciesToDeclRows,
    updateCachedItem,
    declKey: "decl_rows_v1",
    pushAuditLog,
    pushImportLog,
    buildDeclHistoryChanges,
    appendDeclHistoryEntry,
  });

  return {
    state,
    store,
    spies: {
      appendDeclHistoryEntry,
      applyAgenciesToDeclRows,
      applyPartialUpdatesToRow,
      buildDeclHistoryChanges,
      getDeclRowSimpleKey,
      getDeclRowsRaw,
      normalizeStr,
      patchDeclRows,
      patchDeclaration,
      deleteDeclarations,
      restoreDeclarations,
      pushAuditLog,
      pushImportLog,
      sanitizePartialDeclUpdates,
      updateCachedItem,
    },
  };
}

describe("createDeclMutationStore", () => {
  it("patches declaration diffs, appends history, and refreshes cache", async () => {
    const { state, store, spies } = createHarness({
      currentRows: [
        {
          so_tk: "TK001",
          nhanh: "",
          mst: "0101234567",
          loai_hinh: "A11",
        },
      ],
    });

    const result = await store.saveDeclRowDiffs(
      [{ key: "TK001_", updates: { loai_hinh: "B11" } }],
      { actor: "tester", detail: "Patch thủ công" },
    );

    expect(result).toMatchObject({
      success: true,
      updated: 1,
      locked: 0,
      missing: 0,
    });
    expect(spies.patchDeclRows).toHaveBeenCalledWith(
      [
        // Chỉ gửi phần thay đổi; không gửi kèm cả dòng tờ khai (máy chủ không dùng, làm phình gói tin).
        { key: "TK001_", updates: { loai_hinh: "B11" } },
      ],
      { actor: "tester", detail: "Patch thủ công" },
    );
    expect(state.historyEntries).toHaveLength(1);
    expect(state.historyEntries[0].changes).toEqual([
      { field: "loai_hinh", before: "A11", after: "B11" },
    ]);
    expect(state.cache.get("decl_rows_v1")).toContain('"loai_hinh":"B11"');
    expect(spies.pushAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "decl.patch",
        actor: "tester",
      }),
    );
  });

  // Hồi quy lỗi 413: lưu 94 tờ sau "Đối chiếu KPI tự động" gửi một gói 105 KB, vượt giới hạn 100 KB của máy chủ.
  describe("saveDeclRowDiffs chia lô", () => {
    const BYTES = (value) => new TextEncoder().encode(JSON.stringify(value)).length;
    const LICENSE_CODES = Array.from({ length: 12 }, (_, i) => "GIẤY-PHÉP-" + String(i).padStart(4, "0"));
    const makeRows = (count) =>
      Array.from({ length: count }, (_, i) => ({
        so_tk: "TK" + String(i).padStart(4, "0"),
        nhanh: "",
        mst: "0101234567",
        licenses: 12,
      }));
    const makeDeltas = (count) =>
      Array.from({ length: count }, (_, i) => ({
        key: "TK" + String(i).padStart(4, "0") + "_",
        updates: {
          licenses: 10,
          licenseSourceCodes: LICENSE_CODES,
          licenseCodes: LICENSE_CODES.slice(2),
          licenseExcludedCodes: LICENSE_CODES.slice(0, 2),
        },
      }));

    it("300 tờ khai: mỗi lô tối đa 60 KB và 200 dòng, gửi tuần tự, tổng đủ 300", async () => {
      const { state, store } = createHarness({ currentRows: makeRows(300) });

      const result = await store.saveDeclRowDiffs(makeDeltas(300), { actor: "tester" });

      expect(result).toMatchObject({ success: true, updated: 300, missing: 0 });
      expect(state.patchCalls.length).toBeGreaterThan(1);
      for (const call of state.patchCalls) {
        expect(BYTES({ updates: call.payload })).toBeLessThanOrEqual(60_000);
        expect(call.payload.length).toBeLessThanOrEqual(200);
      }
      const sentKeys = state.patchCalls.flatMap((call) => call.payload.map((entry) => entry.key));
      expect(sentKeys).toEqual(makeDeltas(300).map((entry) => entry.key));
      expect(JSON.parse(state.cache.get("decl_rows_v1")).filter((row) => row.licenses === 10)).toHaveLength(300);
    });

    it("lô thứ hai lỗi: cache chỉ nhận tờ đã lưu, lỗi nêu rõ số đã lưu và mang danh sách tờ đã lưu", async () => {
      const { state, store, spies } = createHarness({
        currentRows: makeRows(300),
        patchImpl: (_payload, callNumber) => {
          if (callNumber === 2) throw new Error("Mất kết nối máy chủ");
        },
      });

      const error = await store.saveDeclRowDiffs(makeDeltas(300), { actor: "tester" }).catch((err) => err);

      const firstBatch = state.patchCalls[0].payload;
      expect(error).toBeInstanceOf(Error);
      expect(error.message).toBe(
        "Đã lưu " + firstBatch.length + "/300 tờ khai. Phần còn lại chưa lưu được: Mất kết nối máy chủ. " +
          'Bấm "Lưu chỉnh sửa" lần nữa để lưu tiếp.',
      );
      expect(error.savedRows.map((entry) => entry.key)).toEqual(firstBatch.map((entry) => entry.key));
      expect(error.savedRows[0].row).toMatchObject({ so_tk: "TK0000", licenses: 10 });
      expect(state.patchCalls).toHaveLength(2);
      const cached = JSON.parse(state.cache.get("decl_rows_v1"));
      expect(cached.filter((row) => row.licenses === 10)).toHaveLength(firstBatch.length);
      expect(cached.filter((row) => row.licenses === 12)).toHaveLength(300 - firstBatch.length);
      expect(spies.appendDeclHistoryEntry).toHaveBeenCalledTimes(firstBatch.length);
    });

    it("lô đầu tiên lỗi: ném nguyên lỗi gốc, không đụng cache, không ghi lịch sử", async () => {
      const original = new Error("Dữ liệu gửi lên vượt giới hạn 100 KB.");
      const { state, store, spies } = createHarness({
        currentRows: makeRows(3),
        patchImpl: () => {
          throw original;
        },
      });

      await expect(store.saveDeclRowDiffs(makeDeltas(3), { actor: "tester" })).rejects.toBe(original);
      expect(state.cache.has("decl_rows_v1")).toBe(false);
      expect(spies.appendDeclHistoryEntry).not.toHaveBeenCalled();
      expect(spies.pushAuditLog).not.toHaveBeenCalled();
    });

    it("máy chủ bỏ qua một tờ (skippedKeys): tờ đó tính là không tìm thấy và không vào cache", async () => {
      const { state, store } = createHarness({
        currentRows: makeRows(3),
        patchImpl: () => ({ ok: true, updated: 2, skippedKeys: ["TK0001_"] }),
      });

      const result = await store.saveDeclRowDiffs(makeDeltas(3), { actor: "tester" });

      expect(result).toMatchObject({ success: true, updated: 2, missing: 1, missingKeys: ["TK0001_"] });
      const cached = JSON.parse(state.cache.get("decl_rows_v1"));
      expect(cached.map((row) => row.licenses)).toEqual([10, 12, 10]);
    });
  });

  it("blocks partial updates on reviewed rows unless override is allowed", async () => {
    const { state, store, spies } = createHarness({
      currentRows: [
        {
          so_tk: "TK002",
          nhanh: "",
          mst: "0201234567",
          reviewed: true,
          reviewed_at: "2026-04-01T00:00:00Z",
          team: "A12",
        },
      ],
    });

    const blocked = await store.updateDeclRowFields(
      "TK002_",
      { team: "B12" },
      { actor: "tester" },
    );
    expect(blocked).toEqual({ success: false, reason: "review-locked" });
    expect(state.currentRows[0].team).toBe("A12");

    const override = await store.updateDeclRowFields(
      "TK002_",
      { team: "B12" },
      { actor: "admin", allowReviewedOverride: true },
    );
    expect(override.success).toBe(true);
    expect(override.row).toMatchObject({ team: "B12" });
    expect(spies.patchDeclaration).toHaveBeenCalledTimes(1);
    expect(state.historyEntries).toHaveLength(1);
  });

  it("updateDeclRowFields: một PATCH, body đã sanitize, cache theo response, không ghi storage", async () => {
    const { state, store, spies } = createHarness({
      currentRows: [{ so_tk: "TK010", nhanh: "", mst: "1", nhan_vien: "A" }],
    });
    spies.patchDeclaration.mockResolvedValueOnce({
      ok: true,
      data: { so_tk: "TK010", nhanh: "", mst: "1", nhan_vien: "B", server_only: "x" },
    });

    const result = await store.updateDeclRowFields("TK010_", { nhan_vien: "B", deleted_at: null });

    expect(result.success).toBe(true);
    expect(spies.patchDeclaration).toHaveBeenCalledTimes(1);
    expect(spies.patchDeclaration).toHaveBeenCalledWith("TK010_", { nhan_vien: "B" });
    expect(JSON.parse(state.cache.get("decl_rows_v1"))[0]).toMatchObject({ nhan_vien: "B", server_only: "x" });
  });

  it("updateDeclRowFields: lỗi API được ném tiếp (giữ status/code) và không cập nhật cache", async () => {
    const { state, store, spies } = createHarness({
      currentRows: [{ so_tk: "TK011", nhanh: "", nhan_vien: "A" }],
    });
    const error = Object.assign(new Error("khóa"), { status: 409, code: "review_locked" });
    spies.patchDeclaration.mockRejectedValueOnce(error);

    await expect(store.updateDeclRowFields("TK011_", { nhan_vien: "B" })).rejects.toMatchObject({
      status: 409,
      code: "review_locked",
    });
    expect(state.cache.has("decl_rows_v1")).toBe(false);
  });

  it("updateDeclRowFields: chỉ có field ngoài schema → no-change, không gọi mạng", async () => {
    const { store, spies } = createHarness({ currentRows: [{ so_tk: "TK012", nhanh: "" }] });
    const result = await store.updateDeclRowFields("TK012_", { deleted_at: null });
    expect(result).toEqual({ success: false, reason: "no-change" });
    expect(spies.patchDeclaration).not.toHaveBeenCalled();
  });

  it("softDeleteDeclRows: một POST mode soft, map outcome, không ghi storage/log cục bộ", async () => {
    const { state, store, spies } = createHarness({
      currentRows: [{ so_tk: "TK003", nhanh: "" }, { so_tk: "TK004", nhanh: "" }],
    });
    spies.deleteDeclarations.mockResolvedValueOnce({
      done: 1,
      notFound: 1,
      already: 1,
      reviewLocked: 1,
      outcomes: [
        { key: "TK003_", outcome: "done" },
        { key: "TK004_", outcome: "already" },
        { key: "TK005_", outcome: "review_locked" },
        { key: "TK999_", outcome: "not_found" },
      ],
    });

    const result = await store.softDeleteDeclRows([" TK003_ ", "TK004_", "TK005_", "TK999_"], { actor: "tester" });

    expect(spies.deleteDeclarations).toHaveBeenCalledTimes(1);
    expect(spies.deleteDeclarations).toHaveBeenCalledWith({
      keys: ["TK003_", "TK004_", "TK005_", "TK999_"],
      mode: "soft",
      reason: undefined,
    });
    expect(result).toMatchObject({
      deleted: 1,
      alreadyDeleted: 1,
      missing: 1,
      reviewLocked: 1,
      keys: ["TK003_"],
      alreadyDeletedKeys: ["TK004_"],
      missingKeys: ["TK999_"],
      reviewLockedKeys: ["TK005_"],
    });
    expect(spies.pushImportLog).not.toHaveBeenCalled();
    expect(state.currentRows).toHaveLength(2);
    expect(spies.pushAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "decl.delete.soft", actor: "tester" }),
    );
  });

  it("hardDeleteDeclRows: một POST mode hard, kèm reason, trả removed/keys", async () => {
    const { store, spies } = createHarness();

    const result = await store.hardDeleteDeclRows(["TK005_"], { actor: "tester", detail: "dọn dẹp" });

    expect(spies.deleteDeclarations).toHaveBeenCalledWith({ keys: ["TK005_"], mode: "hard", reason: "dọn dẹp" });
    expect(result).toMatchObject({ removed: 1, missing: 0, reviewLocked: 0, keys: ["TK005_"] });
    expect(spies.pushImportLog).not.toHaveBeenCalled();
    expect(spies.pushAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "decl.delete.hard" }),
    );
  });

  it("delete: danh sách rỗng không gọi mạng; lỗi API ném tiếp (giữ status/code)", async () => {
    const { store, spies } = createHarness();
    expect(await store.softDeleteDeclRows([], {})).toMatchObject({ deleted: 0, reviewLocked: 0 });
    expect(spies.deleteDeclarations).not.toHaveBeenCalled();

    const error = Object.assign(new Error("Chỉ quản trị viên được xoá vĩnh viễn tờ khai."), {
      status: 403,
      code: "forbidden",
    });
    spies.deleteDeclarations.mockRejectedValueOnce(error);
    await expect(store.hardDeleteDeclRows(["TK1_"])).rejects.toMatchObject({ status: 403, code: "forbidden" });
    expect(spies.pushAuditLog).not.toHaveBeenCalled();
  });
  it("restoreDeclRows: một POST restore, map outcome, ghi import log, không ghi storage cục bộ", async () => {
    const { state, store, spies } = createHarness({
      currentRows: [{ so_tk: "TK007", nhanh: "", deleted_at: "2026-04-01T00:00:00Z" }],
    });
    spies.restoreDeclarations.mockResolvedValueOnce({
      done: 1,
      notFound: 1,
      already: 1,
      reviewLocked: 1,
      outcomes: [
        { key: "TK007_", outcome: "done" },
        { key: "TK008_", outcome: "already" },
        { key: "TK009_", outcome: "review_locked" },
        { key: "TK999_", outcome: "not_found" },
      ],
    });

    const result = await store.restoreDeclRows([" TK007_ ", "TK008_", "TK009_", "TK999_"], { actor: "tester" });

    expect(spies.restoreDeclarations).toHaveBeenCalledTimes(1);
    expect(spies.restoreDeclarations).toHaveBeenCalledWith({
      keys: ["TK007_", "TK008_", "TK009_", "TK999_"],
      reason: "Khôi phục trạng thái xóa mềm từ giao diện Import Data",
    });
    expect(result).toMatchObject({
      restored: 1,
      skipped: 1,
      failed: 2,
      restoredKeys: ["TK007_"],
      skippedKeys: ["TK008_"],
      failedKeys: [
        { key: "TK009_", reason: "review-locked" },
        { key: "TK999_", reason: "not-found" },
      ],
    });
    expect(state.currentRows[0].deleted_at).toBe("2026-04-01T00:00:00Z");
    expect(spies.pushImportLog).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "info", actor: "tester" }),
    );
  });

  it("restoreDeclRows: danh sách rỗng không gọi mạng; lỗi API ném tiếp (giữ status/code)", async () => {
    const { store, spies } = createHarness();
    expect(await store.restoreDeclRows([])).toMatchObject({ restored: 0, failed: 0 });
    expect(spies.restoreDeclarations).not.toHaveBeenCalled();

    const error = Object.assign(new Error("Bạn không có quyền khôi phục tờ khai."), {
      status: 403,
      code: "forbidden",
    });
    spies.restoreDeclarations.mockRejectedValueOnce(error);
    await expect(store.restoreDeclRows(["TK1_"])).rejects.toMatchObject({ status: 403, code: "forbidden" });
    expect(spies.pushImportLog).not.toHaveBeenCalled();
  });
  it("marks and unmarks reviewed metadata in cache only (no server write)", async () => {
    const { state, store } = createHarness({
      currentRows: [
        { so_tk: "TK008", nhanh: "", mst: "0801234567" },
      ],
    });

    const marked = await store.markDeclRowsReviewed(["TK008_"], { actor: "reviewer" });
    expect(marked).toBe(1);
    const cachedAfterMark = JSON.parse(state.cache.get("decl_rows_v1"));
    expect(cachedAfterMark[0]).toMatchObject({ reviewed: true, reviewed_by: "reviewer" });

    state.currentRows = cachedAfterMark;
    const unmarked = await store.unmarkDeclRowsReviewed(["TK008_"], { actor: "reviewer" });
    expect(unmarked).toBe(1);
    const cachedAfterUnmark = JSON.parse(state.cache.get("decl_rows_v1"));
    expect(cachedAfterUnmark[0].reviewed).toBeUndefined();
    expect(cachedAfterUnmark[0].reviewed_at).toBeUndefined();
    expect(cachedAfterUnmark[0].reviewed_by).toBeUndefined();

  });
});
