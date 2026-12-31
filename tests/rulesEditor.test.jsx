import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import RulesEditor from "@/components/RulesEditor.tsx";
import * as rulesModule from "@/lib/rules.js";
import { DECL_KEY, HQ_KEY, RULES_KEY } from "@/lib/store.js";
import { clearStorageCache, setItem as sharedSetItem, updateCachedItem } from "@/lib/storageClient.js";
import { toast } from "@/shared/toast";
import { AppDialogProvider } from "@/hooks/useAppDialog.tsx";
import { downloadRuleSetWorkbook } from "@/components/rules-editor/ruleSetWorkbook.js";

vi.mock("@/components/rules-editor/ruleSetWorkbook.js", () => ({
  downloadRuleSetWorkbook: vi.fn().mockResolvedValue(undefined),
}));
const admin = { username: "admin", role: "admin", permissions: { rulesEdit: true } };

vi.mock("@/components/rules-editor/hooks/useRuleEditorCatalog.js", () => ({
  default: () => ({
    typeOptions: [{ value: "A11", count: 1 }],
    licenseOptions: [],
    agencyOptions: [{ value: "G&B", count: 1, hint: "Công ty A" }],
    excludedDeclarationsCount: 0,
  }),
}));

vi.mock("@/components/rules-editor/hooks/useRuleEditorTestDeclarations.js", () => ({
  default: () => ({ loading: false, rows: [], error: "" }),
}));

vi.mock("@/shared/toast", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  },
}));

function ensureTestGlobals() {
  if (!globalThis.ResizeObserver) {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    );
  }
  if (!window.matchMedia) {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: () => ({
        matches: false,
        media: "",
        onchange: null,
        addListener() {},
        removeListener() {},
        addEventListener() {},
        removeEventListener() {},
        dispatchEvent() {
          return false;
        },
      }),
    });
  }
  if (typeof Element !== "undefined" && !Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => {};
  }
}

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

describe("RulesEditor", () => {
  beforeEach(() => {
    ensureTestGlobals();
    window.localStorage.clear();
    clearStorageCache();

    sharedSetItem(
      DECL_KEY,
      JSON.stringify([
        {
          so_tk: "TK001",
          date: "2025-01-01",
          mst: "0101234567",
          cong_ty: "Công ty A",
          loai_hinh: "A11",
          num_items: 3,
          licenseCodes: [],
        },
      ])
    );
    sharedSetItem(HQ_KEY, JSON.stringify([]));

    vi.spyOn(window, "alert").mockImplementation(() => {});
    vi.spyOn(window, "confirm").mockImplementation(() => true);

    const historyEntry = createHistoryEntry();
    vi.spyOn(rulesModule, "fetchRulesHistoryFromServer").mockResolvedValue([historyEntry]);
    vi.spyOn(rulesModule, "getRulesHistory").mockReturnValue([historyEntry]);
    vi.spyOn(rulesModule, "restoreRuleVersion").mockImplementation((snapshot) => ({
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

  it("quản lý có thể mở hộp xuất bộ đã lưu và không được sửa", async () => {
    const snapshot = rulesModule.DEFAULT_RULES;
    updateCachedItem(RULES_KEY, { version: 2, activeId: snapshot.id, sets: [snapshot] });
    render(<AppDialogProvider><RulesEditor currentUser={{
      username: "ql", role: "manager", permissions: { rulesEdit: true },
    }} /></AppDialogProvider>);
    expect(screen.queryByRole("button", { name: "Chỉnh sửa" })).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: "Xuất Excel để in" }));
    const dialog = await screen.findByRole("dialog", { name: "Xuất Excel để in" });
    expect(within(dialog).getByLabelText("Bộ quy tắc cần in")).toBeTruthy();
    expect(within(dialog).getByText(/Một sheet/)).toBeTruthy();
  });

  it("không xuất bộ mẫu khi chưa có dữ liệu đã lưu", () => {
    render(<AppDialogProvider><RulesEditor currentUser={admin} /></AppDialogProvider>);
    expect(screen.getByRole("button", { name: "Xuất Excel để in" })).toBeDisabled();
  });

  it("xuất đúng bộ đã lưu được chọn khi bộ đang xem có thay đổi chưa lưu", async () => {
    const current = { ...rulesModule.DEFAULT_RULES, name: "Bộ tháng này", version: 4 };
    const other = { ...current, id: "rule-alt", name: "Bộ dự phòng", version: 2 };
    updateCachedItem(RULES_KEY, { version: 2, activeId: current.id, sets: [current, other] });
    render(<AppDialogProvider><RulesEditor currentUser={admin} /></AppDialogProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Chỉnh sửa" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Tên", exact: true }), { target: { value: "Tên chưa lưu" } });
    fireEvent.click(screen.getByRole("button", { name: "Xuất Excel để in" }));
    const dialog = await screen.findByRole("dialog", { name: "Xuất Excel để in" });
    expect(within(dialog).getByRole("heading", { name: current.name })).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText("Bộ quy tắc cần in"), { target: { value: other.id } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Tải Excel" }));
    await waitFor(() => expect(downloadRuleSetWorkbook).toHaveBeenCalledWith(expect.objectContaining({
      snapshot: expect.objectContaining({ id: other.id, name: other.name, version: 2 }),
      isDefault: false,
    })));
    expect(screen.getByRole("textbox", { name: "Tên", exact: true })).toHaveValue("Tên chưa lưu");
  });

  it("giu duoc flow refresh lich su va khoi phuc phien ban", async () => {
    render(
      <AppDialogProvider>
        <RulesEditor currentUser={admin} />
      </AppDialogProvider>
    );

    await screen.findAllByText(/Quy tắc KPI/i);

    const elements = await screen.findAllByText(/Phiên bản \d+/i);
    expect(elements.length).toBeGreaterThan(0);

    await userEvent.click(screen.getByRole("tab", { name: "Lịch sử phiên bản" }));
    expect(await screen.findByText(/Bộ lịch sử test/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Làm mới" }));
    await waitFor(() => {
      expect(rulesModule.fetchRulesHistoryFromServer).toHaveBeenCalledTimes(2);
    });

    fireEvent.click(screen.getByRole("button", { name: "Chỉnh sửa" }));
    fireEvent.click(screen.getByRole("button", { name: "Khôi phục" }));
    // doi co chu dinh (C3 design 6.3): khoi phuc phien ban cua bo dang ap dung hoi "Ap dung tu ngay"
    // trong hop thoai truoc khi chay — ngay mac dinh hom nay hop le nen chi can xac nhan.
    const dateDialog = await screen.findByRole("dialog");
    fireEvent.click(within(dateDialog).getByRole("button", { name: "Khôi phục" }));
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalled();
    });

    await waitFor(() => {
      expect(rulesModule.restoreRuleVersion).toHaveBeenCalledWith(
        expect.objectContaining({ version: 3, name: "Bộ lịch sử test" }),
        expect.objectContaining({ actor: "admin", setAsDefault: true })
      );
    });
  });

  it("D8: tab lich su mac dinh chi hien rows cua bo dang mo", async () => {
    const currentRule = rulesModule.loadRules();
    const ownEntry = {
      id: "h-own",
      ruleId: currentRule.id,
      version: 2,
      name: "Bản của bộ đang mở",
      updatedAt: "2026-03-25T10:00:00.000Z",
      applyFrom: "",
      actor: "lan",
      action: "save",
      snapshot: { ...currentRule, name: "Bản của bộ đang mở", version: 2 },
    };
    const otherEntry = {
      id: "h-other",
      ruleId: "bo-khac",
      version: 5,
      name: "Bộ khác xa lạ",
      updatedAt: "2026-03-24T10:00:00.000Z",
      applyFrom: "",
      actor: "lan",
      action: "save",
      snapshot: { ...currentRule, id: "bo-khac", name: "Bộ khác xa lạ", version: 5 },
    };
    vi.spyOn(rulesModule, "fetchRulesHistoryFromServer").mockResolvedValue([ownEntry, otherEntry]);
    vi.spyOn(rulesModule, "getRulesHistory").mockReturnValue([ownEntry, otherEntry]);

    render(
      <AppDialogProvider>
        <RulesEditor currentUser={admin} />
      </AppDialogProvider>
    );

    await screen.findAllByText(/Quy tắc KPI/i);
    await userEvent.click(screen.getByRole("tab", { name: "Lịch sử phiên bản" }));

    expect(await screen.findByText("Bản của bộ đang mở")).toBeInTheDocument();
    expect(screen.queryByText("Bộ khác xa lạ")).not.toBeInTheDocument();
  });

  it("D7: tab mang ten moi Bo quy tac, Lich su phien ban, Thu tinh diem", async () => {
    render(
      <AppDialogProvider>
        <RulesEditor currentUser={admin} />
      </AppDialogProvider>
    );

    await screen.findAllByText(/Quy tắc KPI/i);
    screen.getByRole("tab", { name: "Bộ quy tắc", selected: true }).focus();
    expect(screen.getByRole("tab", { name: "Lịch sử phiên bản" })).toBeInTheDocument();
    await userEvent.keyboard("{End}");
    await waitFor(() => expect(screen.getByRole("tab", { name: "Thử tính điểm", selected: true })).toHaveFocus());
    expect(screen.getByRole("tabpanel", { name: "Thử tính điểm" })).toBeVisible();
  });

  it("hien ba canh bao cau hinh cua design 7.3 phia tren thanh luu (R6.8)", async () => {
    const badRule = {
      ...rulesModule.DEFAULT_RULES,
      id: "rule-v2",
      name: "Rule v2",
      version: 3,
      groups: {
        group1: { key: "group1", title: "Nhóm 1", codes: ["A11"], base: 1, perItem: 0.1, tiers: [] },
        group2: { key: "group2", title: "Nhóm 2", codes: ["A11", "G13"], base: 1, perItem: 0.1, tiers: [] },
      },
      license: {
        defaultPoints: 0.3,
        codePoints: [{ code: "ZB02", points: 0.4 }],
        exclude: {
          codes: ["ZB02"],
          agencies: [{ agency: "HQ BAC NINH", codes: ["ZB02"] }],
        },
      },
    };
    updateCachedItem(RULES_KEY, { version: 2, activeId: "rule-v2", sets: [badRule] });
    sharedSetItem(
      DECL_KEY,
      JSON.stringify([
        { so_tk: "TK001", date: "2025-01-01", mst: "0101234567", cong_ty: "Công ty A", loai_hinh: "X99", num_items: 3, licenseCodes: [] },
      ])
    );

    render(
      <AppDialogProvider>
        <RulesEditor currentUser={admin} />
      </AppDialogProvider>
    );

    expect(await screen.findByText(/Mã loại hình A11 nằm ở cả Nhóm 1/)).toBeInTheDocument();
    // Chuẩn hóa bộ quy tắc gộp thêm nhóm mặc định (A11 cũng nằm trong Nhóm 3 của bộ mẫu),
    // nên chỉ ghim phần đầu câu: loại mã nằm ở nhiều nhóm.
    expect(await screen.findByText(/Mã loại hình A11 nằm ở cả Nhóm 1/)).toBeInTheDocument();
    // spec unknown-type-codes C3: cảnh báo code_without_group cũ đã bỏ — mã chưa phân loại
    // giờ hiện ở khối UnknownTypeCodesPanel riêng (test riêng trong unknownTypeCodesRulesPage.test.jsx).
    expect(screen.getByText("Mã giấy phép ZB02 vừa bị loại trừ vừa có điểm riêng; mã này sẽ không được tính điểm.")).toBeInTheDocument();
    // Cảnh báo đại lý: chuẩn hóa bỏ mục đại lý không còn mã khi nạp, nên sinh tình huống
    // bằng cách gỡ mã của đại lý ngay trên bản nháp (giống người dùng xóa mã trong UI).
    // Thao tác ghi nên phải vào chế độ chỉnh sửa trước (mặc định màn chỉ xem).
    fireEvent.click(screen.getByRole("button", { name: "Chỉnh sửa" }));
    fireEvent.click(within(screen.getByRole("table", { name: "Loại trừ theo đại lý" })).getByRole("button", { name: "ZB02" }));
    const zMatches = await screen.findAllByText("ZB02");
    const zItem = zMatches.find((el) => el.closest('[data-testid="mock-command-item"]'));
    fireEvent.click(zItem);
    expect(await screen.findByText("Đại lý HQ BAC NINH chưa có mã giấy phép loại trừ nào.")).toBeInTheDocument();
  });

  // ui-refresh 4.3 (R1.4, R9.2): endpoint ma loai hinh chua co trong quy tac chi cho nguoi co
  // quyen sua quy tac hoac quan ly tai khoan — khach va tai khoan chi doc khong duoc goi.
  it("khach va tai khoan chi doc khong goi unknown-type-codes; nguoi co rulesEdit thi goi", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      new Response(JSON.stringify({ ok: true, items: [], total: 0 }), { status: 200, headers: { "Content-Type": "application/json" } }),
    );
    const unknownCalls = () => fetchSpy.mock.calls.filter(([url]) => String(url).includes("/api/v4/kpi-rules/unknown-type-codes"));

    render(
      <AppDialogProvider>
        <RulesEditor canEdit={false} currentUser={null} />
      </AppDialogProvider>
    );
    await screen.findAllByText(/Quy tắc KPI/i);
    cleanup();
    render(
      <AppDialogProvider>
        <RulesEditor canEdit={false} currentUser={{ username: "nv", permissions: { importEdit: true } }} />
      </AppDialogProvider>
    );
    await screen.findAllByText(/Quy tắc KPI/i);
    expect(unknownCalls()).toHaveLength(0);
    cleanup();

    render(
      <AppDialogProvider>
        <RulesEditor currentUser={admin} />
      </AppDialogProvider>
    );
    await waitFor(() => expect(unknownCalls().length).toBeGreaterThan(0));
  });

  it("khach chi xem: khong co dieu khien ghi nao bat (R6.11)", async () => {
    render(
      <AppDialogProvider>
        <RulesEditor canEdit={false} currentUser={{ username: "viewer" }} />
      </AppDialogProvider>
    );

    await screen.findAllByText(/Quy tắc KPI/i);

    // Huy hiệu cảnh báo chỉ đọc, không có nút ghi.
    expect(screen.getByText(/Chế độ chỉ đọc|chỉ xem/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Thêm bộ quy tắc" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Lưu" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Hoàn tác" })).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("spinbutton")).toBeNull();
    // design 6.4 spec kpi-date-effective-scoring: o nhap ngay da bi bo — khong con input date nao trong panel.
    expect(document.querySelector('input[type="date"]')).toBeNull();
    expect(screen.getByTestId("import-rule-json")).toBeDisabled();
  });

  it("E1: mac dinh trang o che do xem — hien nut Chinh sua, khong co o nhap ten nhom", async () => {
    render(
      <AppDialogProvider>
        <RulesEditor currentUser={admin} />
      </AppDialogProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Chỉnh sửa" })).toBeTruthy();
    });
    expect(screen.queryByDisplayValue("Nhóm 1")).toBeNull();
  });

  it("E1: bam Chinh sua thi form mo — xuat hien o nhap ten nhom va nut Xong", async () => {
    render(
      <AppDialogProvider>
        <RulesEditor currentUser={admin} />
      </AppDialogProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Chỉnh sửa" })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole("button", { name: "Chỉnh sửa" }));
    await waitFor(() => {
      expect(screen.getByDisplayValue("Nhóm 1")).toBeTruthy();
    });
    expect(screen.getByRole("button", { name: "Xong" })).toBeTruthy();
  });

  it("E1: khach khong quyen khong thay nut Chinh sua", async () => {
    render(
      <AppDialogProvider>
        <RulesEditor currentUser={admin} canEdit={false} />
      </AppDialogProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Quy tắc KPI" })).toBeTruthy();
    });
    expect(screen.queryByRole("button", { name: "Chỉnh sửa" })).toBeNull();
  });
});
