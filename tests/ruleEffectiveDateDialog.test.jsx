import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

import useRulesEditorWorkflow from "@/components/rules-editor/hooks/useRulesEditorWorkflow.js";
import RuleImpactDialog from "@/components/rules-editor/RuleImpactDialog.jsx";
import RuleEffectiveDateDialog from "@/components/rules-editor/RuleEffectiveDateDialog.jsx";
import RuleSaveBar from "@/components/rules-editor/RuleSaveBar.jsx";
import * as rulesModule from "@/lib/rules.js";
import { createRulesApi } from "@/lib/rulesApi.js";
import { updateCachedItem } from "@/lib/storageClient.js";

// kpi-date-effective-scoring C3 (design 6.3 + 6.4, bang test cua tasks.md):
// "Dat mac dinh" mo hop thoai tac dong va gui effectiveFrom; khoi phuc phien ban cua bo
// dang ap dung hoi ngay; bo khac thi khong; "Khoi phuc toan bo" hoi ngay; nut "Xoa" bi khoa
// tren bo dang ap dung kem title; mo phong "diem hien tai" theo ngay to khai.
// Kem kiem chung loi day chuyen: effectiveFrom phai toi duoc may chu tren day API.

const ROWS_REF = vi.hoisted(() => [
  { rowKey: "a", date: "2026-11-20", licenseCodes: ["ZZT1"], nhan_vien: "An", team: "T1" },
  { rowKey: "b", date: "2026-12-15", licenseCodes: ["ZZT1"], nhan_vien: "An", team: "T1" },
]);

const { appDialogAlertMock, appDialogConfirmMock } = vi.hoisted(() => ({
  appDialogAlertMock: vi.fn().mockResolvedValue(undefined),
  appDialogConfirmMock: vi.fn().mockResolvedValue(true),
}));

vi.mock("@/lib/ruleEditorApi.js", async () => {
  const { createRuleEditorApiMock } = await import("./helpers/ruleEditorApiTestDouble.js");
  return createRuleEditorApiMock(ROWS_REF);
});

vi.mock("@/hooks/useAppDialog.tsx", () => ({
  useAppDialog: () => ({
    alert: appDialogAlertMock,
    confirm: appDialogConfirmMock,
  }),
  AppDialogProvider: ({ children }) => children,
}));

const ruleSet = (id, zzt1Points) => ({
  id,
  name: `Bo ${id}`,
  license: {
    defaultPoints: 0,
    codePoints: [{ code: "ZZT1", points: zzt1Points }],
    exclude: { codes: [], agencies: [] },
  },
});

const SAVED = ruleSet("rule-v2", 0.4);
const OTHER = ruleSet("rule-x", 0.3);

const entryOf = (id, effectiveFrom, rules) => ({
  id,
  effectiveFrom,
  ruleSetId: rules.id,
  ruleVersion: 1,
  ruleName: rules.name,
  action: "save",
  actor: "admin",
  savedAt: "2026-12-10T02:00:00.000Z",
  rules,
});

const ROWS = ROWS_REF;

function seedCollection(timeline, activeId = "rule-v2") {
  window.localStorage.clear();
  updateCachedItem("kpi_rules_v2", {
    version: 2,
    activeId,
    sets: [{ ...SAVED, version: 10 }, { ...OTHER, version: 4 }],
    timeline,
  });
}

const BACKUP = { version: 2, activeId: "rule-v2", sets: [{ ...SAVED, version: 10 }] };

function WorkflowHarness() {
  const state = useRulesEditorWorkflow({ canEdit: true, currentUser: { username: "admin" } });
  return (
    <>
      <button type="button" onClick={state.enterEditMode}>enter-edit</button>
      <button type="button" onClick={() => state.handleSelectTab("rule-v2")}>select-tab-v2</button>
      <button type="button" onClick={state.requestSetDefault}>open-set-default</button>
      <button type="button" onClick={state.runSimulation}>run-sim</button>
      <button
        type="button"
        onClick={() => state.importAllRules({
          target: {
            files: [new File([JSON.stringify(BACKUP)], "backup.json", { type: "application/json" })],
            value: "backup.json",
          },
        })}
      >
        import-all
      </button>
      <button
        type="button"
        onClick={() => state.handleRestoreEntry({
          id: "h1",
          snapshot: { ...SAVED, version: 3 },
          updatedAt: "2026-12-01T00:00:00.000Z",
        })}
      >
        restore-in-force
      </button>
      <button
        type="button"
        onClick={() => state.handleRestoreEntry({
          id: "h2",
          snapshot: { ...OTHER, version: 2 },
          updatedAt: "2026-12-01T00:00:00.000Z",
        })}
      >
        restore-other
      </button>
      <pre data-testid="sim-result">{JSON.stringify(state.simResult)}</pre>
      <RuleImpactDialog
        open={state.impactDialog.open}
        saving={state.saving}
        impact={state.impactDialog.impact}
        preview={state.impactDialog.preview}
        applyFrom={state.impactDialog.effectiveFrom}
        effectiveFrom={state.impactDialog.effectiveFrom}
        warnings={state.impactDialog.warnings}
        confirmLabel={state.impactDialog.confirmLabel}
        onEffectiveFromChange={state.setEffectiveFrom}
        onClose={state.closeImpactDialog}
        onConfirm={state.confirmImpactDialog}
      />
      <RuleEffectiveDateDialog
        open={state.effectiveDateDialog.open}
        title={state.effectiveDateDialog.title}
        description={state.effectiveDateDialog.description}
        confirmLabel={state.effectiveDateDialog.confirmLabel}
        onConfirm={state.confirmEffectiveDateDialog}
        onClose={state.closeEffectiveDateDialog}
      />
    </>
  );
}

describe("C3: dat mac dinh/restore/xoa hoi ngay ap dung", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-12-20T10:00:00Z"));
    // restoreAllMocks của afterEach xóa luôn implementation của vi.fn() — đặt lại cho mỗi test.
    appDialogAlertMock.mockReset().mockResolvedValue(undefined);
    appDialogConfirmMock.mockReset().mockResolvedValue(true);
    vi.spyOn(rulesModule, "saveRules").mockResolvedValue({ ...SAVED, version: 11 });
    vi.spyOn(rulesModule, "previewRuleReconcile").mockResolvedValue({ summary: { changed: 0, stamped: 0, alreadyCurrent: 0 } });
    vi.spyOn(rulesModule, "setDefaultRule").mockResolvedValue({ version: 2, activeId: "rule-v2", sets: [] });
    vi.spyOn(rulesModule, "restoreRuleVersion").mockResolvedValue({ ...SAVED, version: 11 });
    vi.spyOn(rulesModule, "restoreRuleCollection").mockResolvedValue({ version: 2, activeId: "rule-v2", sets: [{ ...SAVED, version: 10 }] });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('"Đặt mặc định" mở hộp thoại tác động và xác nhận gửi effectiveFrom', async () => {
    // Bo dang ap dung la rule-x; nguoi dung mo tab rule-v2 (bo KHONG mac dinh) roi bam "Dat mac dinh".
    seedCollection([], "rule-x");
    render(<WorkflowHarness />);
    fireEvent.click(screen.getByText("enter-edit"));
    fireEvent.click(screen.getByText("select-tab-v2"));
    fireEvent.click(screen.getByText("open-set-default"));

    await waitFor(() => expect(screen.getByLabelText("Áp dụng từ ngày")).toBeTruthy());
    fireEvent.change(screen.getByLabelText("Áp dụng từ ngày"), { target: { value: "2027-01-05" } });
    fireEvent.click(screen.getByText("Đặt làm mặc định"));

    await waitFor(() => expect(rulesModule.setDefaultRule).toHaveBeenCalled());
    expect(rulesModule.setDefaultRule).toHaveBeenCalledWith("rule-v2", expect.objectContaining({ effectiveFrom: "2027-01-05" }));
  });

  it("khôi phục phiên bản của bộ đang áp dụng hỏi ngày và gửi effectiveFrom", async () => {
    seedCollection([]);
    render(<WorkflowHarness />);
    fireEvent.click(screen.getByText("enter-edit"));
    fireEvent.click(screen.getByText("restore-in-force"));

    await waitFor(() => expect(screen.getByLabelText("Áp dụng từ ngày")).toBeTruthy());
    fireEvent.change(screen.getByLabelText("Áp dụng từ ngày"), { target: { value: "2026-12-25" } });
    fireEvent.click(screen.getByText("Khôi phục"));

    await waitFor(() => expect(rulesModule.restoreRuleVersion).toHaveBeenCalled());
    expect(rulesModule.restoreRuleVersion).toHaveBeenCalledWith(
      expect.objectContaining({ id: "rule-v2", version: 3 }),
      expect.objectContaining({ effectiveFrom: "2026-12-25" })
    );
  });

  it("khôi phục phiên bản của bộ KHÁC không hỏi ngày", async () => {
    seedCollection([]);
    render(<WorkflowHarness />);
    fireEvent.click(screen.getByText("enter-edit"));
    fireEvent.click(screen.getByText("restore-other"));

    await waitFor(() => expect(rulesModule.restoreRuleVersion).toHaveBeenCalled());
    expect(screen.queryByLabelText("Áp dụng từ ngày")).toBeNull();
    const callArgs = rulesModule.restoreRuleVersion.mock.calls[0][1] || {};
    expect(callArgs.effectiveFrom).toBeUndefined();
  });

  it('"Khôi phục toàn bộ" hỏi ngày áp dụng và gửi effectiveFrom', async () => {
    seedCollection([]);
    render(<WorkflowHarness />);
    fireEvent.click(screen.getByText("enter-edit"));
    fireEvent.click(screen.getByText("import-all"));

    await waitFor(() => expect(screen.getByLabelText("Áp dụng từ ngày")).toBeTruthy());
    fireEvent.change(screen.getByLabelText("Áp dụng từ ngày"), { target: { value: "2026-12-25" } });
    fireEvent.click(screen.getByText("Khôi phục"));

    await waitFor(() => expect(rulesModule.restoreRuleCollection).toHaveBeenCalled());
    const callArgs = rulesModule.restoreRuleCollection.mock.calls[0][1] || {};
    expect(callArgs.effectiveFrom).toBe("2026-12-25");
  });

  it("nút Xóa bị khóa trên bộ đang áp dụng kèm title của design 6.3", () => {
    render(
      <RuleSaveBar
        changes={[]}
        isReadOnly={false}
        saving={false}
        canDeleteRule={true}
        isDefaultRule={true}
        onSave={() => {}}
        onReset={() => {}}
        onExportCurrentRule={() => {}}
        onImportCurrentRule={() => {}}
        onExportAllRules={() => {}}
        onImportAllRules={() => {}}
        onDeleteRule={() => {}}
      />
    );
    fireEvent.click(screen.getByLabelText("Thao tác khác"));
    const deleteButton = screen.getByText("Xóa bộ quy tắc").closest("button");
    expect(deleteButton.disabled).toBe(true);
    expect(deleteButton.getAttribute("title")).toBe("Hãy đặt bộ khác làm mặc định trước khi xóa bộ đang áp dụng.");
  });

  it("mô phỏng 'điểm hiện tại' của tờ A và B theo lịch: phần giấy phép là 0.9", async () => {
    const timeline = [
      entryOf("e-base", null, ruleSet("rule-v2", 0.4)),
      entryOf("e-new", "2026-12-10", ruleSet("rule-v2", 0.5)),
    ];
    seedCollection(timeline);
    render(<WorkflowHarness />);
    fireEvent.click(screen.getByText("run-sim"));

    await waitFor(() => {
      const text = screen.getByTestId("sim-result").textContent;
      expect(text).not.toBe("null");
    });
    const sim = JSON.parse(screen.getByTestId("sim-result").textContent);
    // Moi diem khac deu la 0: tong ben "hien tai" = 0.4 (to A theo moc goc) + 0.5 (to B theo moc 10/12).
    expect(sim.baseline.total).toBeCloseTo(0.9, 6);
  });
});

describe("C3: day chuyen API chuyen tiep effectiveFrom", () => {
  it("saveRuleSet/activateRuleSet/restoreRuleCollection deu dua effectiveFrom vao body", async () => {
    const calls = [];
    const api = createRulesApi({
      request: async (method, path, body) => {
        calls.push({ method, path, body });
        return { collection: { version: 2, activeId: "rule-v2", sets: [] } };
      },
    });

    await api.saveRuleSet("rule-v2", { ruleSet: { id: "rule-v2" }, effectiveFrom: "2027-01-05" });
    await api.activateRuleSet("rule-x", { effectiveFrom: "2027-01-06" });
    await api.restoreRuleCollection({ version: 2, activeId: "rule-v2", sets: [] }, { effectiveFrom: "2027-01-07" });

    expect(calls[0].body.effectiveFrom).toBe("2027-01-05");
    expect(calls[1].body.effectiveFrom).toBe("2027-01-06");
    expect(calls[2].body.effectiveFrom).toBe("2027-01-07");
  });
});
