import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";

import useRulesEditorWorkflow from "@/components/rules-editor/hooks/useRulesEditorWorkflow.js";
import * as rulesModule from "@/lib/rules.js";
import { vietnamYmd } from "../packages/domain/src/ruleTimeline.js";

// Ngay hieu luc mac dinh cua lan luu bo dang ap dung la hom nay gio Viet (design 6.2 spec kpi-date-effective-scoring).
function expectedApplyEnding() {
  const ymd = vietnamYmd(new Date());
  const [y, m, d] = ymd.split("-");
  return ` Áp dụng từ ${d}/${m}/${y}.`;
}

import { clearStorageCache, getItem, updateCachedItem } from "@/lib/storageClient.js";
import { toast } from "@/shared/toast";
import { AppDialogProvider } from "@/hooks/useAppDialog.tsx";

vi.mock("@/shared/toast", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  },
}));

const { appDialogAlertMock, appDialogConfirmMock } = vi.hoisted(() => ({
  appDialogAlertMock: vi.fn().mockResolvedValue(undefined),
  appDialogConfirmMock: vi.fn().mockResolvedValue(true),
}));

const ruleEditorApiMocks = vi.hoisted(() => ({
  simulateRuleImpactOnServer: vi.fn(),
  simulateRuleTimelineImpactOnServer: vi.fn(),
}));

vi.mock("@/lib/ruleEditorApi.js", () => ruleEditorApiMocks);

vi.mock("@/hooks/useAppDialog.tsx", () => ({
  useAppDialog: () => ({
    alert: appDialogAlertMock,
    confirm: appDialogConfirmMock,
  }),
  AppDialogProvider: ({ children }) => children,
}));

function createHistoryEntry() {
  const currentRule = rulesModule.loadRules();

  return {
    id: "history-1",
    name: "Bộ lịch sử test",
    updatedAt: "2026-03-25T10:00:00.000Z",
    applyFrom: "2026-03-01",
    snapshot: {
      ...currentRule,
      id: currentRule.id,
      name: "Bộ lịch sử test",
      version: 3,
      points: { base: 1.5, licenses: 0.3 },
    },
  };
}

function UseRulesEditorWorkflowHarness({
  canEdit = true,
  currentUser = { username: "admin" },
  restoreEntry = null,
}) {
  const state = useRulesEditorWorkflow({ canEdit, currentUser });

  return (
    <>
      <button type="button" onClick={state.runSimulation}>
        run-simulation
      </button>
      <button type="button" onClick={state.handleHistoryRefresh}>
        refresh-history
      </button>
      <button
        type="button"
        onClick={() => {
          if (restoreEntry) {
            state.handleRestoreEntry(restoreEntry);
          }
        }}
      >
        restore-history
      </button>
      <button type="button" onClick={state.enterEditMode}>
        enter-edit
      </button>
      <button type="button" onClick={() => state.confirmEffectiveDateDialog("2026-12-20")}>
        confirm-effective-date
      </button>
      <button type="button" onClick={state.exitEditMode}>
        exit-edit
      </button>
      <button type="button" onClick={state.handleSave}>
        save-rule
      </button>
      <pre data-testid="editmode-state">
        {JSON.stringify({ editMode: state.editMode, isReadOnly: state.isReadOnly })}
      </pre>
      <pre data-testid="sim-result">{JSON.stringify(state.simResult)}</pre>
      <pre data-testid="history-state">
        {JSON.stringify({
          count: state.historyEntries.length,
          loading: state.historyLoading,
          error: state.historyError,
        })}
      </pre>
      <pre data-testid="version-state">
        {JSON.stringify({
          currentVersion: state.currentVersion,
          savedVersion: state.savedVersion,
          isDefaultRule: state.isDefaultRule,
        })}
      </pre>
    </>
  );
}

describe("useRulesEditorWorkflow", () => {
  beforeEach(() => {
    ruleEditorApiMocks.simulateRuleImpactOnServer.mockReset();
    ruleEditorApiMocks.simulateRuleTimelineImpactOnServer.mockReset();
    ruleEditorApiMocks.simulateRuleImpactOnServer.mockResolvedValue({
      preview: { version: 1, total: 1.5, average: 1.5, count: 1, name: "Bộ quy tắc" },
      baseline: { version: 1, total: 1.5, average: 1.5, count: 1, name: "Bộ quy tắc" },
      difference: 0,
    });
    ruleEditorApiMocks.simulateRuleTimelineImpactOnServer.mockResolvedValue({
      impact: { totalBefore: 1, totalAfter: 1, byStaff: [], byTeam: [] },
      warnings: [],
    });

    window.localStorage.clear();
    clearStorageCache();

    appDialogAlertMock.mockReset().mockResolvedValue(undefined);
    appDialogConfirmMock.mockReset().mockResolvedValue(true);

    const historyEntry = createHistoryEntry();
    vi.spyOn(rulesModule, "fetchRulesHistoryFromServer").mockResolvedValue([historyEntry]);
    vi.spyOn(rulesModule, "getRulesHistory").mockReturnValue([historyEntry]);
    // đổi có chủ đích: v4-save-paths 6.15 (restoreRuleVersion là async, hook chờ kết quả)
    vi.spyOn(rulesModule, "restoreRuleVersion").mockImplementation(async (snapshot) => ({
      ...snapshot,
      updatedAt: new Date("2026-03-25T11:00:00.000Z").toISOString(),
    }));
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    window.localStorage.clear();
    clearStorageCache();
  });

  it("mo phong KPI tu preview va saved snapshot", async () => {
    render(
      <AppDialogProvider>
        <UseRulesEditorWorkflowHarness />
      </AppDialogProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: "run-simulation" }));

    await waitFor(() => {
      expect(ruleEditorApiMocks.simulateRuleImpactOnServer).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("sim-result").textContent).toContain('"count":1');
    });
    expect(screen.getByTestId("sim-result").textContent).toContain('"preview"');
    expect(screen.getByTestId("sim-result").textContent).toContain('"baseline"');
    expect(screen.getByTestId("sim-result").textContent).toContain('"difference":0');
    expect(screen.getByTestId("version-state").textContent).toContain('"isDefaultRule":true');
  });

  it("tai lai lich su va khoi phuc phien ban qua hook", async () => {
    const historyEntry = createHistoryEntry();

    render(
      <AppDialogProvider>
        <UseRulesEditorWorkflowHarness restoreEntry={historyEntry} />
      </AppDialogProvider>
    );

    await waitFor(() => {
      expect(rulesModule.fetchRulesHistoryFromServer).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByTestId("history-state").textContent).toContain('"count":1');

    fireEvent.click(screen.getByRole("button", { name: "refresh-history" }));

    await waitFor(() => {
      expect(rulesModule.fetchRulesHistoryFromServer).toHaveBeenCalledTimes(2);
    });

    fireEvent.click(screen.getByRole("button", { name: "enter-edit" }));
    fireEvent.click(screen.getByRole("button", { name: "restore-history" }));

    // đổi có chủ đích (kpi-date-effective-scoring C3, design 6.3): khôi phục phiên bản của bộ đang áp dụng
    // hỏi "Áp dụng từ ngày" thay vì xác nhận chung — xác nhận ngày rồi mới gọi máy chủ.
    expect(appDialogConfirmMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "confirm-effective-date" }));
    await waitFor(() => {
      expect(rulesModule.restoreRuleVersion).toHaveBeenCalledWith(
        expect.objectContaining({ version: 3, name: "Bộ lịch sử test" }),
        expect.objectContaining({ actor: "admin", setAsDefault: true })
      );
    });
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
  });
});

// v4-save-paths 6.15: mọi thao tác ghi của trang Quy tắc KPI chờ máy chủ; câu thành công chỉ hiện sau khi máy chủ xác nhận.
describe("useRulesEditorWorkflow chờ máy chủ khi ghi (v4-save-paths 6.15)", () => {
  const RULES_KEY = "kpi_rules_v2";
  const CONFLICT = 'Bộ quy tắc "Rule v2" đã được chỉnh sửa bởi người khác. Vui lòng tải lại và thử lại.';
  const SERVER_ERROR = "Máy chủ gặp lỗi khi lưu. Vui lòng thử lại sau.";
  const ruleSet = (id, name, version) => ({ ...rulesModule.DEFAULT_RULES, id, name, version });
  const seedCollection = () => ({ version: 2, activeId: "rule-v2", sets: [ruleSet("rule-v2", "Rule v2", 3), ruleSet("rule-x", "Rule X", 1)] });
  const alerts = () => appDialogAlertMock.mock.calls.map(([text]) => String(text));
  const deferred = () => {
    let resolve;
    const promise = new Promise((res) => { resolve = res; });
    return { promise, resolve };
  };
  const fileEvent = (content) => ({ target: { files: [new File([content], "rules.json", { type: "application/json" })], value: "rules.json" } });

  beforeEach(() => {
    ruleEditorApiMocks.simulateRuleTimelineImpactOnServer.mockReset();
    ruleEditorApiMocks.simulateRuleTimelineImpactOnServer.mockResolvedValue({
      impact: { totalBefore: 0, totalAfter: 0, byStaff: [], byTeam: [] },
      warnings: [],
    });

    window.localStorage.clear();
    clearStorageCache();
    updateCachedItem(RULES_KEY, seedCollection());
    // Máy chủ giả cho GET shared-sync: trả đúng cache đã seed (các mock ghi cũng cập nhật cache,
    // nên GET sau ghi thấy đúng dữ liệu mới như máy chủ thật).
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (String(url).includes(`/api/v4/shared-sync/storage/${RULES_KEY}`)) {
        const raw = getItem(RULES_KEY);
        return { ok: true, json: async () => ({ raw, value: raw ? JSON.parse(raw) : null }) };
      }
      return { ok: true, json: async () => ({}) };
    }));
    appDialogAlertMock.mockReset().mockResolvedValue(undefined);
    appDialogConfirmMock.mockReset().mockResolvedValue(true);
    toast.success.mockReset();
    toast.error.mockReset();
    vi.spyOn(rulesModule, "fetchRulesHistoryFromServer").mockResolvedValue([]);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    clearStorageCache();
  });

  async function renderWorkflow() {
    const view = renderHook(() => useRulesEditorWorkflow({ canEdit: true, currentUser: { username: "admin" } }));
    await act(async () => {});
    await act(async () => { view.result.current.enterEditMode(); });
    return view;
  }

  it("Lưu: chỉ báo đã lưu sau khi máy chủ xác nhận; bấm Lưu lần hai khi đang gửi bị bỏ qua", async () => {
    const pending = deferred();
    const saveRules = vi.spyOn(rulesModule, "saveRules").mockReturnValue(pending.promise);
    const { result } = await renderWorkflow();
    act(() => result.current.updateRule((prev) => ({ ...prev, applyFrom: "2099-12-31" })));

    let first;
    act(() => { first = result.current.handleSave(); });
    expect(result.current.saving).toBe(true);
    await act(async () => { await result.current.handleSave(); });
    expect(saveRules).toHaveBeenCalledTimes(1);
    expect(alerts()).toEqual([]);

    await act(async () => {
      pending.resolve({ ...result.current.rule, version: 4 });
      await first;
    });
    expect(saveRules).toHaveBeenCalledWith(expect.objectContaining({ id: "rule-v2", applyFrom: "2099-12-31" }), expect.objectContaining({ actor: "admin", setAsDefault: true }));
    expect(alerts()).toEqual([`Đã lưu bộ quy tắc Rule v2.${expectedApplyEnding()}`]);
    expect(result.current.dirty).toBe(false);
    expect(result.current.saving).toBe(false);
  });

  it("Lưu lỗi: hiện câu lỗi của máy chủ, giữ bản nháp", async () => {
    vi.spyOn(rulesModule, "saveRules").mockRejectedValue(new Error(CONFLICT));
    const { result } = await renderWorkflow();
    act(() => result.current.updateRule((prev) => ({ ...prev, applyFrom: "2099-12-31" })));

    await act(async () => { await result.current.handleSave(); });

    expect(alerts()).toEqual([CONFLICT]);
    expect(result.current.dirty).toBe(true);
    expect(result.current.rule.applyFrom).toBe("2099-12-31");
    expect(result.current.saving).toBe(false);
  });

  it("Thêm bộ mới: chờ máy chủ tạo xong rồi chuyển sang tab bộ mới; lỗi thì ở nguyên tab cũ", async () => {
    const addRuleSet = vi.spyOn(rulesModule, "addRuleSet").mockImplementation(async (template) => {
      const saved = { ...template, id: "rule-new", version: 1 };
      const current = JSON.parse(getItem(RULES_KEY));
      updateCachedItem(RULES_KEY, { ...current, sets: [...current.sets, saved] });
      return saved;
    });
    const { result } = await renderWorkflow();

    await act(async () => { await result.current.handleAddRule(); });
    expect(addRuleSet).toHaveBeenCalledWith(expect.objectContaining({ name: "Rule mới 3" }), { actor: "admin" });
    expect(result.current.activeTab).toBe("rule-new");
    expect(result.current.rule.id).toBe("rule-new");

    addRuleSet.mockRejectedValue(new Error(SERVER_ERROR));
    await act(async () => { await result.current.handleAddRule(); });
    expect(alerts()).toEqual([SERVER_ERROR]);
    expect(result.current.activeTab).toBe("rule-new");
  });

  it("Đặt mặc định: lỗi thì giữ bộ cũ và hiện câu lỗi; thành công thì đổi và báo sau khi máy chủ xác nhận", async () => {
    const setDefaultRule = vi.spyOn(rulesModule, "setDefaultRule").mockRejectedValue(new Error(SERVER_ERROR));
    const { result } = await renderWorkflow();

    // D7: ô chọn mặc định đã bỏ — chỉ còn nút "Đặt làm mặc định" cho bộ đang mở.
    expect(result.current.handleSetDefault).toBeUndefined();
    await act(async () => { await result.current.handleSelectTab("rule-x"); });
    // đổi có chủ đích (kpi-date-effective-scoring C3, design 6.3): "Đặt mặc định" mở hộp thoại tác động
    // hỏi "Áp dụng từ ngày"; xác nhận hộp thoại mới gọi máy chủ.
    await act(async () => { await result.current.requestSetDefault(); });
    expect(result.current.impactDialog.open).toBe(true);
    await act(async () => { await result.current.confirmImpactDialog(); });
    expect(alerts()).toEqual([SERVER_ERROR]);
    expect(result.current.isDefaultRule).toBe(false);
    expect(result.current.collection.activeId).toBe("rule-v2");

    setDefaultRule.mockImplementation(async (ruleId) => {
      const next = { ...seedCollection(), activeId: ruleId };
      updateCachedItem(RULES_KEY, next);
      return next;
    });
    await act(async () => { await result.current.requestSetDefault(); });
    await act(async () => { await result.current.confirmImpactDialog(); });
    expect(result.current.collection.activeId).toBe("rule-x");
    expect(alerts().at(-1)).toBe('Đã đặt "Rule X" làm bộ quy tắc mặc định.');
  });

  it("Xóa: báo đã xóa sau khi máy chủ xác nhận; lỗi thì bộ quy tắc còn nguyên", async () => {
    const deleteRule = vi.spyOn(rulesModule, "deleteRule").mockRejectedValue(new Error(CONFLICT));
    const { result } = await renderWorkflow();
    await act(async () => { await result.current.handleSelectTab("rule-x"); });

    await act(async () => { await result.current.handleDeleteRule(); });
    expect(alerts()).toEqual([CONFLICT]);
    expect(result.current.collection.sets).toHaveLength(2);

    deleteRule.mockImplementation(async () => {
      const next = { version: 2, activeId: "rule-v2", sets: [ruleSet("rule-v2", "Rule v2", 3)] };
      updateCachedItem(RULES_KEY, next);
      return next;
    });
    await act(async () => { await result.current.handleDeleteRule(); });
    expect(alerts().at(-1)).toBe("Đã xóa bộ quy tắc Rule X.");
    expect(result.current.collection.sets.map((entry) => entry.id)).toEqual(["rule-v2"]);
    expect(result.current.activeTab).toBe("rule-v2");
  });

  it("Khôi phục phiên bản: câu thông báo có số phiên bản máy chủ trả về", async () => {
    vi.spyOn(rulesModule, "restoreRuleVersion").mockResolvedValue({ ...ruleSet("rule-v2", "Rule v2", 7) });
    const { result } = await renderWorkflow();

    await act(async () => { await result.current.handleRestoreEntry({ id: "h1", snapshot: ruleSet("rule-v2", "Rule v2", 2) }); });
    // đổi có chủ đích (C3 design 6.3): bộ đang áp dụng hỏi ngày áp dụng trước khi khôi phục.
    expect(result.current.effectiveDateDialog.open).toBe(true);
    await act(async () => { await result.current.confirmEffectiveDateDialog("2026-12-20"); });

    expect(toast.success).toHaveBeenCalledWith("Đã khôi phục phiên bản 7 của Rule v2.", { prefix: false });
    expect(String(toast.success.mock.calls[0][0])).not.toContain("undefined");
    expect(result.current.restoringId).toBe("");
  });

  it("Import vào bộ hiện tại: file hỏng báo không hợp lệ; file đúng gửi dạng import; máy chủ lỗi hiện câu lỗi", async () => {
    const saveRules = vi.spyOn(rulesModule, "saveRules").mockResolvedValue(ruleSet("rule-v2", "Rule v2", 4));
    const { result } = await renderWorkflow();

    act(() => result.current.importCurrentRule(fileEvent("{khong phai json")));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("File JSON không hợp lệ."));
    expect(saveRules).not.toHaveBeenCalled();

    act(() => result.current.importCurrentRule(fileEvent(JSON.stringify(ruleSet("khac", "Tên trong file", 9)))));
    // đổi có chủ đích (C3 design 6.3): import vào bộ đang áp dụng hỏi ngày áp dụng trước khi ghi.
    await waitFor(() => expect(result.current.effectiveDateDialog.open).toBe(true));
    await act(async () => { await result.current.confirmEffectiveDateDialog("2026-12-20"); });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Đã import và áp dụng dữ liệu cho bộ quy tắc hiện tại.", { prefix: false }));
    expect(saveRules).toHaveBeenCalledWith(
      expect.objectContaining({ id: "rule-v2", name: "Tên trong file" }),
      expect.objectContaining({ actor: "admin", action: "import", effectiveFrom: "2026-12-20" })
    );

    saveRules.mockRejectedValue(new Error(SERVER_ERROR));
    act(() => result.current.importCurrentRule(fileEvent(JSON.stringify(ruleSet("khac", "Tên trong file", 9)))));
    await waitFor(() => expect(result.current.effectiveDateDialog.open).toBe(true));
    await act(async () => { await result.current.confirmEffectiveDateDialog("2026-12-20"); });
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(SERVER_ERROR, { prefix: false }));
  });

  it("Khôi phục toàn bộ: file hỏng báo không hợp lệ; máy chủ lỗi hiện câu lỗi; thành công mới báo đã khôi phục", async () => {
    const restoreRuleCollection = vi.spyOn(rulesModule, "restoreRuleCollection").mockRejectedValue(new Error(SERVER_ERROR));
    const { result } = await renderWorkflow();

    act(() => result.current.importAllRules(fileEvent("khong phai json")));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("File sao lưu không hợp lệ."));
    expect(restoreRuleCollection).not.toHaveBeenCalled();

    act(() => result.current.importAllRules(fileEvent(JSON.stringify(seedCollection()))));
    // đổi có chủ đích (C3 design 6.3): "Khôi phục toàn bộ" hỏi ngày áp dụng trước khi ghi.
    await waitFor(() => expect(result.current.effectiveDateDialog.open).toBe(true));
    await act(async () => { await result.current.confirmEffectiveDateDialog("2026-12-20"); });
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(SERVER_ERROR, { prefix: false }));
    expect(toast.success).not.toHaveBeenCalled();

    const restored = { version: 2, activeId: "rule-x", sets: seedCollection().sets };
    restoreRuleCollection.mockImplementation(async () => {
      updateCachedItem(RULES_KEY, restored);
      return restored;
    });
    act(() => result.current.importAllRules(fileEvent(JSON.stringify(restored))));
    await waitFor(() => expect(result.current.effectiveDateDialog.open).toBe(true));
    await act(async () => { await result.current.confirmEffectiveDateDialog("2026-12-20"); });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Đã khôi phục toàn bộ bộ quy tắc từ file sao lưu.", { prefix: false }));
    expect(result.current.collection.activeId).toBe("rule-x");
  });

  it("nạp lại bộ quy tắc từ máy chủ khi mở trang (cache trống sau reload)", async () => {
    const serverCollection = {
      version: 2,
      activeId: "set-accpt",
      sets: [{ id: "set-accpt", name: "Rule v2 ACCPT" }],
    };
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (String(url).includes("/api/v4/shared-sync/storage/kpi_rules_v2")) {
        return {
          ok: true,
          json: async () => ({ raw: JSON.stringify(serverCollection), value: serverCollection }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    }));

    render(
      <AppDialogProvider>
        <UseRulesEditorWorkflowHarness />
      </AppDialogProvider>
    );

    await waitFor(() => {
      expect(rulesModule.loadRuleSets().sets[0].name).toBe("Rule v2 ACCPT");
    });
  });
});

// spec kpi-reconcile-and-rules task D4 (design 7.4): luồng Lưu mới — hộp thoại tác động cho bộ đang áp dụng,
// thông báo dựng từ kết quả đối chiếu máy chủ trả về, hỏi trước khi bỏ thay đổi chưa lưu.
describe("useRulesEditorWorkflow luồng lưu D4 (design 7.4)", () => {
  const RULES_KEY = "kpi_rules_v2";
  const ruleSet = (id, name, version) => ({ ...rulesModule.DEFAULT_RULES, id, name, version });
  const seedCollection = () => ({ version: 2, activeId: "rule-v2", sets: [ruleSet("rule-v2", "Rule v2", 3), ruleSet("rule-x", "Rule X", 1)] });
  const alerts = () => appDialogAlertMock.mock.calls.map(([text]) => String(text));
  const RECONCILED = { changed: 4, stamped: 6, alreadyCurrent: 20, failed: null };

  beforeEach(() => {
    ruleEditorApiMocks.simulateRuleTimelineImpactOnServer.mockReset();
    ruleEditorApiMocks.simulateRuleTimelineImpactOnServer.mockResolvedValue({
      impact: {
        totalBefore: 1,
        totalAfter: 1,
        byStaff: [{ name: "An", team: "T1", count: 1, before: 1, after: 1, diff: 0 }],
        byTeam: [{ team: "T1", count: 1, before: 1, after: 1, diff: 0 }],
      },
      warnings: [],
    });

    window.localStorage.clear();
    clearStorageCache();
    updateCachedItem(RULES_KEY, seedCollection());
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (String(url).includes(`/api/v4/shared-sync/storage/${RULES_KEY}`)) {
        const raw = getItem(RULES_KEY);
        return { ok: true, json: async () => ({ raw, value: raw ? JSON.parse(raw) : null }) };
      }
      return { ok: true, json: async () => ({}) };
    }));
    appDialogAlertMock.mockReset().mockResolvedValue(undefined);
    appDialogConfirmMock.mockReset().mockResolvedValue(true);
    vi.spyOn(rulesModule, "fetchRulesHistoryFromServer").mockResolvedValue([]);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    clearStorageCache();
  });

  async function renderWorkflow() {
    const view = renderHook(() => useRulesEditorWorkflow({ canEdit: true, currentUser: { username: "admin" } }));
    await act(async () => {});
    await act(async () => { view.result.current.enterEditMode(); });
    return view;
  }

  // Máy chủ giả: lưu xong thì cache có phiên bản mới (như applyServerCollection), trả kèm licenseReconcile.
  function mockSave(licenseReconcile) {
    return vi.spyOn(rulesModule, "saveRules").mockImplementation(async (rule) => {
      const current = JSON.parse(getItem(RULES_KEY));
      const saved = { ...rule, version: (rule.version ?? 0) + 1 };
      updateCachedItem(RULES_KEY, { ...current, sets: current.sets.map((entry) => (entry.id === rule.id ? saved : entry)) });
      return { ruleSet: saved, licenseReconcile };
    });
  }

  it("chưa sửa gì: 0 thay đổi; sửa 3 trường: 3 thay đổi; lưu xong về 0", async () => {
    mockSave(null);
    const { result } = await renderWorkflow();
    expect(result.current.changeCount).toBe(0);

    act(() => result.current.updateRule((prev) => ({ ...prev, name: "Rule v2 mới", description: "Ghi chú mới", applyFrom: "2026-11-01" })));
    expect(result.current.changeCount).toBe(3);
    expect(result.current.changes.map((entry) => entry.label)).toEqual(["Tên", "Ghi chú", "Áp dụng từ ngày"]);

    await act(async () => { await result.current.handleSave(); });
    expect(result.current.changeCount).toBe(0);
  });

  it("Lưu bộ đang áp dụng: mở hộp thoại tác động, xem trước đối chiếu với bản nháp, chưa gọi saveRules", async () => {
    const saveRules = mockSave(RECONCILED);
    const preview = vi.spyOn(rulesModule, "previewRuleReconcile").mockResolvedValue({ summary: RECONCILED, sample: [], willChange: 4 });
    const { result } = await renderWorkflow();
    act(() => result.current.updateRule((prev) => ({ ...prev, applyFrom: "2026-11-01" })));

    await act(async () => { await result.current.requestSave(); });

    expect(result.current.impactDialog.open).toBe(true);
    expect(preview).toHaveBeenCalledTimes(1);
    expect(preview).toHaveBeenCalledWith(expect.objectContaining({ id: "rule-v2", applyFrom: "2026-11-01" }));
    expect(result.current.impactDialog.preview).toEqual({ status: "ready", data: { summary: RECONCILED, sample: [], willChange: 4 }, error: "" });
    await waitFor(() => {
      expect(ruleEditorApiMocks.simulateRuleTimelineImpactOnServer).toHaveBeenCalled();
      expect(result.current.impactDialog.impact.byStaff[0]).toMatchObject({ name: "An", team: "T1", count: 1 });
    });
    expect(saveRules).not.toHaveBeenCalled();

    await act(async () => { await result.current.handleSave(); });
    expect(saveRules).toHaveBeenCalledTimes(1);
    expect(saveRules).toHaveBeenCalledWith(expect.objectContaining({ id: "rule-v2" }), expect.objectContaining({ actor: "admin", setAsDefault: true, returnResult: true }));
    expect(result.current.impactDialog.open).toBe(false);
  });

  it("xem trước lỗi: hộp thoại giữ câu lý do và vẫn lưu được", async () => {
    const saveRules = mockSave(RECONCILED);
    vi.spyOn(rulesModule, "previewRuleReconcile").mockRejectedValue(new Error("Máy chủ đang bận."));
    const { result } = await renderWorkflow();
    act(() => result.current.updateRule((prev) => ({ ...prev, applyFrom: "2026-11-01" })));

    await act(async () => { await result.current.requestSave(); });
    expect(result.current.impactDialog.open).toBe(true);
    expect(result.current.impactDialog.preview).toEqual({ status: "error", data: null, error: "Máy chủ đang bận." });

    await act(async () => { await result.current.handleSave(); });
    expect(saveRules).toHaveBeenCalledTimes(1);
  });

  it("máy chủ đối chiếu xong: báo số tờ đã đối chiếu từ ngày áp dụng và số tờ đổi giấy phép", async () => {
    mockSave(RECONCILED);
    const { result } = await renderWorkflow();
    act(() => result.current.updateRule((prev) => ({ ...prev, applyFrom: "2026-11-01" })));
    await act(async () => { await result.current.handleSave(); });
    // design 6.2: ngay ap dung do may chu dong dau = effectiveFrom (hom nay), cau ket thuc bang "Ap dung tu".
    expect(alerts()).toEqual([`Đã lưu bộ quy tắc Rule v2. Đã đối chiếu lại 30 tờ khai, 4 tờ đổi số giấy phép.${expectedApplyEnding()}`]);
  });

  it("không có ngày áp dụng: câu bỏ phần từ ngày", async () => {
    mockSave(RECONCILED);
    const { result } = await renderWorkflow();
    act(() => result.current.updateRule((prev) => ({ ...prev, applyFrom: "", description: "x" })));
    await act(async () => { await result.current.handleSave(); });
    expect(alerts()).toEqual([`Đã lưu bộ quy tắc Rule v2. Đã đối chiếu lại 30 tờ khai, 4 tờ đổi số giấy phép.${expectedApplyEnding()}`]);
  });

  it("đối chiếu lỗi: câu nói rõ và chỉ công cụ Đối chiếu lại kỳ này", async () => {
    mockSave({ changed: 0, stamped: 0, alreadyCurrent: 0, failed: "Mất kết nối cơ sở dữ liệu." });
    const { result } = await renderWorkflow();
    act(() => result.current.updateRule((prev) => ({ ...prev, description: "x" })));
    await act(async () => { await result.current.handleSave(); });
    expect(alerts()).toEqual([
      `Đã lưu bộ quy tắc Rule v2, nhưng chưa đối chiếu lại được giấy phép: Mất kết nối cơ sở dữ liệu. Vào Tờ khai › Công cụ › Đối chiếu lại kỳ này.${expectedApplyEnding()}`,
    ]);
  });

  it("bộ không đang áp dụng: lưu thẳng không mở hộp thoại, câu chỉ báo đã lưu", async () => {
    const saveRules = mockSave(null);
    const preview = vi.spyOn(rulesModule, "previewRuleReconcile");
    const { result } = await renderWorkflow();
    await act(async () => { await result.current.handleSelectTab("rule-x"); });
    act(() => result.current.updateRule((prev) => ({ ...prev, description: "x" })));

    await act(async () => { await result.current.requestSave(); });

    expect(result.current.impactDialog.open).toBe(false);
    expect(preview).not.toHaveBeenCalled();
    expect(saveRules).toHaveBeenCalledWith(expect.objectContaining({ id: "rule-x" }), expect.objectContaining({ setAsDefault: false }));
    expect(alerts()).toEqual(["Đã lưu bộ quy tắc Rule X."]);
  });

  it("đổi sang bộ khác khi còn 3 thay đổi chưa lưu: hỏi Bỏ 3 thay đổi chưa lưu?, chọn Ở lại thì giữ nguyên", async () => {
    const { result } = await renderWorkflow();
    act(() => result.current.updateRule((prev) => ({ ...prev, name: "Tên mới", description: "Ghi chú", applyFrom: "2026-11-01" })));
    appDialogConfirmMock.mockResolvedValueOnce(false);

    await act(async () => { await result.current.handleSelectTab("rule-x"); });

    expect(appDialogConfirmMock).toHaveBeenCalledWith(
      "Bỏ 3 thay đổi chưa lưu?",
      expect.objectContaining({ confirmLabel: "Bỏ thay đổi", cancelLabel: "Ở lại" }),
    );
    expect(result.current.activeTab).toBe("rule-v2");
    expect(result.current.changeCount).toBe(3);
  });

  it("rời trang khi còn thay đổi chưa lưu: chặn beforeunload", async () => {
    const { result } = await renderWorkflow();
    act(() => result.current.updateRule((prev) => ({ ...prev, description: "x" })));
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it("E1: mac dinh che do xem — canEdit=true nhung isReadOnly=true", () => {
    render(
      <AppDialogProvider>
        <UseRulesEditorWorkflowHarness />
      </AppDialogProvider>
    );
    expect(screen.getByTestId("editmode-state").textContent).toContain('"isReadOnly":true');
    expect(screen.getByTestId("editmode-state").textContent).toContain('"editMode":false');
  });

  it("E1: enterEditMode mo khoa form — isReadOnly chuyen false", () => {
    render(
      <AppDialogProvider>
        <UseRulesEditorWorkflowHarness />
      </AppDialogProvider>
    );
    fireEvent.click(screen.getByRole("button", { name: "enter-edit" }));
    expect(screen.getByTestId("editmode-state").textContent).toContain('"isReadOnly":false');
    expect(screen.getByTestId("editmode-state").textContent).toContain('"editMode":true');
  });

  it("E1: khach khong quyen (canEdit=false) bam enterEditMode van khong mo duoc", () => {
    render(
      <AppDialogProvider>
        <UseRulesEditorWorkflowHarness canEdit={false} />
      </AppDialogProvider>
    );
    fireEvent.click(screen.getByRole("button", { name: "enter-edit" }));
    expect(screen.getByTestId("editmode-state").textContent).toContain('"isReadOnly":true');
  });

  it("E1: sau khi luu thanh cong thi tu quay ve che do xem", async () => {
    vi.spyOn(rulesModule, "saveRules").mockResolvedValue({ licenseReconcile: null });
    render(
      <AppDialogProvider>
        <UseRulesEditorWorkflowHarness />
      </AppDialogProvider>
    );
    fireEvent.click(screen.getByRole("button", { name: "enter-edit" }));
    expect(screen.getByTestId("editmode-state").textContent).toContain('"editMode":true');

    fireEvent.click(screen.getByRole("button", { name: "save-rule" }));
    await waitFor(() => {
      expect(screen.getByTestId("editmode-state").textContent).toContain('"editMode":false');
    });
    expect(screen.getByTestId("editmode-state").textContent).toContain('"isReadOnly":true');
  });

  it("E1: exitEditMode khi khong co thay doi thi ve che do xem ngay, khong hoi", async () => {
    render(
      <AppDialogProvider>
        <UseRulesEditorWorkflowHarness />
      </AppDialogProvider>
    );
    fireEvent.click(screen.getByRole("button", { name: "enter-edit" }));
    fireEvent.click(screen.getByRole("button", { name: "exit-edit" }));
    await waitFor(() => {
      expect(screen.getByTestId("editmode-state").textContent).toContain('"editMode":false');
    });
  });
});
