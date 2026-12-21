import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// Mock đúng boundary: API máy tính (qua prop hoặc module), store roster, toast. Component thật.
const mocks = vi.hoisted(() => ({
  listMachines: vi.fn(),
  updateMachine: vi.fn(),
  markExternal: vi.fn(),
  markExternalItems: vi.fn(),
  triage: vi.fn(),
  saveTriageSettings: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

vi.mock("@/lib/store.js", () => ({
  getTeamRoster: () => ({
    version: 1,
    teams: [{ id: "t1", name: "Tổ 1", members: [{ id: "m1", name: "Nguyễn Văn Học" }, { id: "m2", name: "Lê Thị Thanh" }] }],
  }),
  subscribeTeamRoster: () => () => {},
}));
vi.mock("@/shared/toast", () => ({ toast: mocks.toast }));
vi.mock("@/components/ecus-machines/ecusMachinesApi.js", () => ({
  createEcusMachinesApi: () => ({
    listMachines: mocks.listMachines,
    updateMachine: mocks.updateMachine,
    markExternal: mocks.markExternal,
    markExternalItems: mocks.markExternalItems,
    triage: mocks.triage,
    saveTriageSettings: mocks.saveTriageSettings,
  }),
}));
vi.mock("@/components/mst-periods/MstPeriodsTab.jsx", () => ({ default: () => <div data-testid="mst-tab-stub" /> }));
vi.mock("@/components/hq-agency-catalog/HqAgencyCatalogTab.jsx", () => ({ default: () => <div data-testid="hq-tab-stub" /> }));
vi.unmock("@/hooks/useAppDialog.tsx");

import { AppDialogProvider } from "@/hooks/useAppDialog";
import MachinesTab from "@/components/ecus-machines/MachinesTab.jsx";
import MstHqContainer from "@/components/MstHqContainer.tsx";

const MACHINES = [
  {
    pcName: "MRHOC",
    kind: "staff",
    note: "",
    owners: [{ id: "1", staffName: "Nguyễn Văn Học", effectiveFrom: "", effectiveTo: "" }],
    currentOwner: "Nguyễn Văn Học",
    declarations90: 628,
    lastTransmitAt: "2026-12-01 17:13:12",
    suggestion: { kind: "", staffName: "" },
  },
  {
    pcName: "MRONE",
    kind: "shared",
    note: "",
    owners: [],
    currentOwner: "",
    declarations90: 50,
    lastTransmitAt: "2026-12-01 10:00:00",
    suggestion: { kind: "", staffName: "" },
  },
  {
    pcName: "NEWPC",
    kind: "pending",
    note: "",
    owners: [],
    currentOwner: "",
    declarations90: 12,
    lastTransmitAt: "2026-12-01 16:10:00",
    suggestion: { kind: "staff", staffName: "Lê Thị Thanh" },
  },
  {
    pcName: "ZQ7-KHACH",
    kind: "pending",
    note: "",
    owners: [],
    currentOwner: "",
    declarations90: 4,
    lastTransmitAt: "2026-11-27 00:00:00",
    suggestion: { kind: "external", staffName: "" },
  },
  {
    pcName: "PG3-PC",
    kind: "external",
    note: "",
    owners: [],
    currentOwner: "",
    declarations90: 3,
    lastTransmitAt: "",
    suggestion: { kind: "", staffName: "" },
  },
];

// Phân loại máy (spec agency-machine-triage L2–L4).
const evidence = (pc, over = {}) => ({
  pc, declarations: 4, taxCodes: 1, xmlPct: 100, localPct: 0, lastDate: "2026-11-27",
  companies: [{ mst: "0100000001", company: "Công ty Kimsen", personImport: "", declarations: 4 }],
  staff: [{ name: "Lê Thị Thanh", declarations: 4 }], agencies: [], nameMatch: "", agency: "", agencyPct: 0, ...over,
});
const TRIAGE = {
  machines: [
    evidence("ZQ7-KHACH", { bucket: "agency", agency: "JNB", agencyPct: 100, autoExternal: true, proposal: { kind: "external", staffName: "", note: "Máy của đại lý JNB" } }),
    evidence("NEWPC", { bucket: "review", xmlPct: 0, localPct: 100, autoExternal: false, proposal: { kind: "staff", staffName: "Lê Thị Thanh", note: "" } }),
  ],
  gaps: [{ pc: "MRHOC", owner: "Nguyễn Văn Học", ownerFrom: "2026-01-01", declarations: 393, firstDate: "2025-11-01", lastDate: "2025-12-31", topName: "Nguyễn Văn Học", topPct: 99, fix: "extend", previousTo: "" }],
  settings: { autoExternal: true, updatedAt: "", updatedBy: "" },
};

function renderTab({ canEdit = true } = {}) {
  const api = {
    listMachines: mocks.listMachines,
    updateMachine: mocks.updateMachine,
    markExternal: mocks.markExternal,
    markExternalItems: mocks.markExternalItems,
    triage: mocks.triage,
    saveTriageSettings: mocks.saveTriageSettings,
  };
  return render(
    <AppDialogProvider>
      <MachinesTab canEdit={canEdit} api={api} />
    </AppDialogProvider>,
  );
}

const rowNames = () => screen.getAllByTestId(/^machine-row-/).map((row) => row.getAttribute("data-testid").replace("machine-row-", ""));

beforeEach(() => {
  mocks.listMachines.mockResolvedValue(structuredClone(MACHINES));
  mocks.triage.mockResolvedValue(structuredClone(TRIAGE));
  window.history.replaceState(null, "", "/");
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("MachinesTab (design 6.1)", () => {
  it("bảng: máy chờ quy đổi trước; gợi ý hiện kèm nút Gán; dòng đếm đúng dạng", async () => {
    renderTab();
    await screen.findByTestId("machine-row-NEWPC");
    expect(rowNames()).toEqual(["NEWPC", "ZQ7-KHACH", "MRHOC", "MRONE", "PG3-PC"]);
    const pending = screen.getByTestId("machine-row-NEWPC");
    expect(within(pending).getByText("Gợi ý: Lê Thị Thanh")).toBeTruthy();
    expect(within(pending).getByRole("button", { name: "Gán máy NEWPC cho Lê Thị Thanh" })).toBeTruthy();
    expect(screen.getByTestId("machines-counts").textContent).toBe("1 của nhân viên · 1 máy chung · 1 máy ngoài · 2 chờ quy đổi");
  });

  it("máy chung: badge Máy chung, cột người phụ trách trống", async () => {
    renderTab();
    const row = await screen.findByTestId("machine-row-MRONE");
    expect(within(row).getByText("Máy chung")).toBeTruthy();
    expect(within(row).getByText("—")).toBeTruthy();
  });

  it("Gán trên gợi ý, máy chủ 200: PUT kind staff với người gợi ý; toast sau phản hồi; dòng đổi thành Nhân viên", async () => {
    const user = userEvent.setup();
    let resolvePut;
    mocks.updateMachine.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvePut = resolve;
        }),
    );
    renderTab();
    await user.click(await screen.findByRole("button", { name: "Gán máy NEWPC cho Lê Thị Thanh" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Lưu" }));

    expect(mocks.updateMachine).toHaveBeenCalledWith("NEWPC", {
      kind: "staff",
      note: "",
      owners: [{ staffName: "Lê Thị Thanh", effectiveFrom: "", effectiveTo: "" }],
    });
    expect(mocks.toast.success).not.toHaveBeenCalled();
    resolvePut({ ...MACHINES[2], kind: "staff", currentOwner: "Lê Thị Thanh", owners: [{ id: "9", staffName: "Lê Thị Thanh", effectiveFrom: "", effectiveTo: "" }], suggestion: { kind: "", staffName: "" } });
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith("Đã lưu người phụ trách máy NEWPC.", { prefix: false }));
    const row = screen.getByTestId("machine-row-NEWPC");
    expect(within(row).getByText("Nhân viên")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("máy chủ trả 409: câu lỗi hiện trong dialog, dialog vẫn mở, không toast", async () => {
    const user = userEvent.setup();
    mocks.updateMachine.mockRejectedValue(
      Object.assign(new Error("Máy NEWPC có hai người phụ trách trùng ngày: 01/01/2026–… và 01/06/2026–…."), { status: 409, code: "machine_owner_overlap" }),
    );
    renderTab();
    await user.click(await screen.findByRole("button", { name: "Gán máy NEWPC cho Lê Thị Thanh" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Lưu" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Máy NEWPC có hai người phụ trách trùng ngày");
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(mocks.toast.success).not.toHaveBeenCalled();
  });

  it("Phân loại máy: xác nhận cả nhóm máy đại lý gửi kèm ghi chú, rồi tải lại phân loại và bảng", async () => {
    const user = userEvent.setup();
    mocks.markExternalItems.mockResolvedValue(1);
    renderTab();
    await user.click(await screen.findByRole("button", { name: "Đánh dấu 1 máy là máy ngoài" }));
    expect(mocks.markExternalItems).toHaveBeenCalledWith([{ pcName: "ZQ7-KHACH", note: "Máy của đại lý JNB" }]);
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith("Đã đánh dấu 1 máy là máy ngoài.", { prefix: false }));
    await waitFor(() => expect(mocks.triage).toHaveBeenCalledTimes(2));
    expect(mocks.listMachines.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it("Phân loại máy: Nối người phụ trách mở giai đoạn sớm nhất về từ đầu", async () => {
    const user = userEvent.setup();
    const list = structuredClone(MACHINES);
    list[0].owners = [{ id: "1", staffName: "Nguyễn Văn Học", effectiveFrom: "2026-01-01", effectiveTo: "" }];
    mocks.listMachines.mockResolvedValue(list);
    mocks.updateMachine.mockResolvedValue({ ...list[0] });
    renderTab();
    await screen.findByTestId("machine-row-MRHOC");
    await user.click(await screen.findByRole("button", { name: "Nối người phụ trách cho máy MRHOC" }));
    expect(mocks.updateMachine).toHaveBeenCalledWith("MRHOC", {
      kind: "staff",
      note: "",
      owners: [{ staffName: "Nguyễn Văn Học", effectiveFrom: "", effectiveTo: "" }],
    });
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith("Đã nối người phụ trách cho 1 máy.", { prefix: false }));
  });

  it("Phân loại máy: máy cần xem có nút gán đúng người đề xuất (mở hộp thoại) và nút máy ngoài từng máy", async () => {
    const user = userEvent.setup();
    renderTab();
    await screen.findByTestId("machine-row-NEWPC");
    await user.click(await screen.findByRole("button", { name: "Gán Lê Thị Thanh" }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
  });

  it("Phân loại máy: tắt tự phân loại máy mới lưu cài đặt", async () => {
    const user = userEvent.setup();
    mocks.saveTriageSettings.mockResolvedValue({ autoExternal: false });
    renderTab();
    await user.click(await screen.findByRole("switch", { name: "Tự phân loại máy mới" }));
    expect(mocks.saveTriageSettings).toHaveBeenCalledWith(false);
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith("Đã tắt tự phân loại máy mới.", { prefix: false }));
  });

  it("khách / không có quyền: thấy bảng, không có nút Gán, menu hay đánh dấu", async () => {
    renderTab({ canEdit: false });
    await screen.findByTestId("machine-row-NEWPC");
    expect(screen.getByText("Gợi ý: Lê Thị Thanh")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Gán máy/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Thao tác với máy/ })).toBeNull();
    expect(await screen.findByText("Máy của đại lý")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /là máy ngoài/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Nối/ })).toBeNull();
    expect(screen.getByRole("switch", { name: "Tự phân loại máy mới" }).disabled).toBe(true);
  });

  it("lọc Chờ quy đổi ghi vào URL và giữ sau khi mở lại", async () => {
    const user = userEvent.setup();
    renderTab();
    await screen.findByTestId("machine-row-NEWPC");
    await user.click(screen.getByRole("button", { name: /^Chờ quy đổi/ }));
    expect(rowNames()).toEqual(["NEWPC", "ZQ7-KHACH"]);
    expect(window.location.search).toContain("machineKind=pending");
    cleanup();
    renderTab();
    await screen.findByTestId("machine-row-NEWPC");
    expect(rowNames()).toEqual(["NEWPC", "ZQ7-KHACH"]);
  });
});

describe("MstHqContainer: tab Máy tính", () => {
  it("URL ?tab=mst-hq&mstTab=machines chọn tab Máy tính", async () => {
    window.history.replaceState(null, "", "/?tab=mst-hq&mstTab=machines");
    render(
      <AppDialogProvider>
        <MstHqContainer currentUser={{ username: "manager" }} canManageMst />
      </AppDialogProvider>,
    );
    expect(screen.getByRole("tab", { name: "Máy tính" }).getAttribute("aria-selected")).toBe("true");
    expect(await screen.findByTestId("machines-tab")).toBeTruthy();
    expect(screen.queryByTestId("mst-tab-stub")).toBeNull();
  });
});
