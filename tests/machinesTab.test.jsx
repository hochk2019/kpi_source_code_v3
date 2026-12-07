import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// Mock đúng boundary: API máy tính (qua prop hoặc module), store roster, toast. Component thật.
const mocks = vi.hoisted(() => ({
  listMachines: vi.fn(),
  updateMachine: vi.fn(),
  markExternal: vi.fn(),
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

function renderTab({ canEdit = true } = {}) {
  const api = { listMachines: mocks.listMachines, updateMachine: mocks.updateMachine, markExternal: mocks.markExternal };
  return render(
    <AppDialogProvider>
      <MachinesTab canEdit={canEdit} api={api} />
    </AppDialogProvider>,
  );
}

const rowNames = () => screen.getAllByTestId(/^machine-row-/).map((row) => row.getAttribute("data-testid").replace("machine-row-", ""));

beforeEach(() => {
  mocks.listMachines.mockResolvedValue(structuredClone(MACHINES));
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

  it("Đánh dấu N máy gợi ý là máy ngoài: một POST với đúng các tên", async () => {
    const user = userEvent.setup();
    mocks.markExternal.mockResolvedValue(1);
    renderTab();
    await user.click(await screen.findByRole("button", { name: "Đánh dấu 1 máy gợi ý là máy ngoài" }));
    expect(mocks.markExternal).toHaveBeenCalledTimes(1);
    expect(mocks.markExternal).toHaveBeenCalledWith(["ZQ7-KHACH"]);
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith("Đã đánh dấu 1 máy là máy ngoài.", { prefix: false }));
  });

  it("khách / không có quyền: thấy bảng, không có nút Gán, menu hay đánh dấu", async () => {
    renderTab({ canEdit: false });
    await screen.findByTestId("machine-row-NEWPC");
    expect(screen.getByText("Gợi ý: Lê Thị Thanh")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Gán máy/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Thao tác với máy/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /máy gợi ý là máy ngoài/ })).toBeNull();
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
