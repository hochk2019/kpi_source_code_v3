import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

import useRulesEditorWorkflow from "@/components/rules-editor/hooks/useRulesEditorWorkflow.js";
import RuleImpactDialog from "@/components/rules-editor/RuleImpactDialog.jsx";
import RulesGeneralInfoPanel from "@/components/rules-editor/RulesGeneralInfoPanel.jsx";
import * as rulesModule from "@/lib/rules.js";
import { updateCachedItem } from "@/lib/storageClient.js";
import { summarizeRuleImpact } from "@/components/rules-editor/model/ruleImpact.js";

// kpi-date-effective-scoring C2 (design 6.2 + 6.4, bang test cua tasks.md): hop thoai luu hoi
// "Ap dung tu ngay", canh bao tac dong theo lich, thong bao ket thuc bang ngay ap dung,
// panel Thong tin chung hien "Dang ap dung tu" thay cho o nhap ngay.
// Du lieu design 7: to khai A ngay 2026-11-20, B ngay 2026-12-15; ZZT1 = 0.4 (bo dang ap dung),
// ban nhap ZZT1 = 0.5; hom nay la 2026-12-20 (fake timers).

const ROWS_REF = vi.hoisted(() => [
  { rowKey: "a", date: "2026-11-20", licenseCodes: ["ZZT1"], nhan_vien: "An", team: "T1" },
  { rowKey: "b", date: "2026-12-15", licenseCodes: ["ZZT1"], nhan_vien: "An", team: "T1" },
]);

const { appDialogAlertMock } = vi.hoisted(() => ({
  appDialogAlertMock: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/ruleEditorApi.js", async () => {
  const { createRuleEditorApiMock } = await import("./helpers/ruleEditorApiTestDouble.js");
  return createRuleEditorApiMock(ROWS_REF);
});

vi.mock("@/hooks/useAppDialog.tsx", () => ({
  useAppDialog: () => ({
    alert: appDialogAlertMock,
    confirm: vi.fn().mockResolvedValue(true),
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

function seedCollection(timeline) {
  window.localStorage.clear();
  updateCachedItem("kpi_rules_v2", {
    version: 2,
    activeId: "rule-v2",
    sets: [{ ...SAVED, version: 10 }],
    timeline,
  });
}

function WorkflowHarness() {
  const state = useRulesEditorWorkflow({ canEdit: true, currentUser: { username: "admin" } });
  return (
    <>
      <button type="button" onClick={state.enterEditMode}>enter-edit</button>
      <button
        type="button"
        onClick={() =>
          state.updateRule((prev) => ({
            ...prev,
            license: { ...prev.license, codePoints: [{ code: "ZZT1", points: 0.5 }] },
          }))
        }
      >
        make-draft
      </button>
      <button type="button" onClick={state.requestSave}>open-save</button>
      <RuleImpactDialog
        open={state.impactDialog.open}
        saving={state.saving}
        impact={state.impactDialog.impact}
        preview={state.impactDialog.preview}
        applyFrom={state.impactDialog.effectiveFrom}
        effectiveFrom={state.impactDialog.effectiveFrom}
        warnings={state.impactDialog.warnings}
        onEffectiveFromChange={state.setEffectiveFrom}
        onClose={state.closeImpactDialog}
        onConfirm={state.handleSave}
      />
    </>
  );
}

async function openDialog() {
  // Editor mac dinh chi xem: phai vao che do chinh sua, roi tao ban nhap ZZT1 = 0.5
  // khac ban da luu 0.4 (du lieu design 7) truoc khi mo hop thoai.
  fireEvent.click(screen.getByText("enter-edit"));
  fireEvent.click(screen.getByText("make-draft"));
  fireEvent.click(screen.getByText("open-save"));
  await waitFor(() => expect(screen.getByLabelText("Áp dụng từ ngày")).toBeTruthy());
}

describe("C2: hop thoai luu hoi Ap dung tu ngay", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-12-20T10:00:00Z"));
    vi.spyOn(rulesModule, "saveRules").mockResolvedValue({ ...SAVED, version: 11 });
    vi.spyOn(rulesModule, "previewRuleReconcile").mockResolvedValue({ summary: { changed: 0, stamped: 0, alreadyCurrent: 0 } });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("mo hop thoai: o ngay mac dinh la hom nay, nut xac nhan dung duoc", async () => {
    seedCollection([]);
    render(<WorkflowHarness />);
    await openDialog();

    const dateInput = screen.getByLabelText("Áp dụng từ ngày");
    expect(dateInput.value).toBe("2026-12-20");
    expect(screen.getByText("Lưu và áp dụng").disabled).toBe(false);
  });

  it("xoa trang o ngay: nut xac nhan bi khoa", async () => {
    seedCollection([]);
    render(<WorkflowHarness />);
    await openDialog();

    fireEvent.change(screen.getByLabelText("Áp dụng từ ngày"), { target: { value: "" } });
    expect(screen.getByText("Lưu và áp dụng").disabled).toBe(true);
  });

  it("ngay 2026-12-10, ban nhap ZZT1=0.5, lich rong: 1 dong doi diem va canh bao qua khu", async () => {
    seedCollection([]);
    render(<WorkflowHarness />);
    await openDialog();

    fireEvent.change(screen.getByLabelText("Áp dụng từ ngày"), { target: { value: "2026-12-10" } });
    await waitFor(() =>
      expect(screen.getByText("Điểm KPI của 1 tờ khai từ 10/12/2026 đến nay sẽ thay đổi.")).toBeTruthy()
    );
  });

  it("lich co moc 2026-12-10 ma chon 2026-12-01: canh bao thay the moc dang ap dung", async () => {
    const timeline = [entryOf("1", null, SAVED), entryOf("2", "2026-12-10", ruleSet("e2", 0.5))];
    seedCollection(timeline);
    render(<WorkflowHarness />);
    await openDialog();

    fireEvent.change(screen.getByLabelText("Áp dụng từ ngày"), { target: { value: "2026-12-01" } });
    await waitFor(() =>
      expect(screen.getByText("Lần lưu này thay quy tắc đang áp dụng từ 10/12/2026.")).toBeTruthy()
    );
  });

  it("ngay tuong lai 2027-01-01: canh bao tuong lai va 0 dong doi diem", async () => {
    seedCollection([]);
    render(<WorkflowHarness />);
    await openDialog();

    fireEvent.change(screen.getByLabelText("Áp dụng từ ngày"), { target: { value: "2027-01-01" } });
    await waitFor(() =>
      expect(
        screen.getByText("Quy tắc mới bắt đầu tính từ 01/01/2027; trước ngày đó giữ quy tắc hiện tại.")
      ).toBeTruthy()
    );
    expect(screen.queryByText(/đến nay sẽ thay đổi/)).toBeNull();
  });

  it("xac nhan: saveRules duoc goi voi effectiveFrom va thong bao ket thuc bang Ap dung tu", async () => {
    seedCollection([]);
    render(<WorkflowHarness />);
    await openDialog();

    fireEvent.change(screen.getByLabelText("Áp dụng từ ngày"), { target: { value: "2026-12-10" } });
    fireEvent.click(screen.getByText("Lưu và áp dụng"));

    await waitFor(() => expect(rulesModule.saveRules).toHaveBeenCalledTimes(1));
    const [, opts] = rulesModule.saveRules.mock.calls[0];
    expect(opts.effectiveFrom).toBe("2026-12-10");
    await waitFor(() => {
      const messages = appDialogAlertMock.mock.calls.map((call) => String(call[0] || ""));
      expect(messages.some((message) => message.endsWith("Áp dụng từ 10/12/2026."))).toBe(true);
    });
  });

  it("summarizeRuleImpact nhan hai bo quy tac thuong: ket qua nhu cu", () => {
    const rows = [{ nhan_vien: "An", team: "T1", base: 2 }];
    const fakeCompute = (row, rule) => row.base * rule.factor;
    const out = summarizeRuleImpact(rows, { factor: 1 }, { factor: 2 }, fakeCompute);
    expect(out.byStaff).toEqual([{ name: "An", team: "T1", count: 1, before: 2, after: 4, diff: 2 }]);
  });

  it("panel Thong tin chung cua bo dang ap dung: hien Dang ap dung tu, khong con o nhap ngay", () => {
    const timeline = [entryOf("1", null, SAVED), entryOf("2", "2026-12-10", ruleSet("e2", 0.5))];
    const label = rulesModule.buildInForceApplyLabel({ timeline, applyFrom: "", today: "2026-12-20" });
    expect(label).toBe("Đang áp dụng từ 10/12/2026");

    render(
      <RulesGeneralInfoPanel
        rule={{ ...SAVED, applyFrom: "2026-03-01" }}
        isReadOnly={false}
        currentVersion={10}
        savedVersion={10}
        inForceApplyLabel={label}
        onRuleChange={() => {}}
      />
    );
    expect(screen.getByText("Đang áp dụng từ 10/12/2026")).toBeTruthy();
    expect(screen.queryByLabelText("Áp dụng từ ngày", { selector: "input" })).toBeNull();
  });
});
