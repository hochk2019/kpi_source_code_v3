import React from "react";

import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

import { cleanup, render, screen, waitFor, within } from "@testing-library/react";

import userEvent from "@testing-library/user-event";

import HQAgencyManager from "@/components/HQAgencyManager.tsx";
import { AppDialogProvider } from "@/hooks/useAppDialog.tsx";

import { HQ_KEY, DECL_KEY, MST_KEY } from "@/lib/store.js";

import {
  clearStorageCache,
  getItem as sharedGetItem,
  setItem as sharedSetItem,
} from "@/lib/storageClient.js";

const historyMock = vi.hoisted(() => vi.fn().mockResolvedValue([]));
const xlsxModuleMock = vi.hoisted(() => ({
  read: vi.fn(() => ({
    SheetNames: ["Sheet1"],

    Sheets: { Sheet1: { mock: true } },
  })),

  utils: {
    sheet_to_json: vi.fn(() => []),
  },
}));

// vitest.setup.js thay useAppDialog bằng stub (alert/confirm resolve ngay). Test hộp thoại MST bật `real` để dùng
// AppDialogProvider thật (Radix alertdialog); test cũ giữ stub.
const dialogMode = vi.hoisted(() => ({ real: false }));

vi.mock("@/hooks/useAppDialog.tsx", async () => {
  const actual = await vi.importActual("@/hooks/useAppDialog.tsx");
  const { createElement } = await vi.importActual("react");
  const stub = { alert: () => Promise.resolve(), confirm: () => Promise.resolve(true) };
  return {
    useAppDialog: () => (dialogMode.real ? actual.useAppDialog() : stub),
    AppDialogProvider: (props) => (dialogMode.real ? createElement(actual.AppDialogProvider, props) : props.children),
  };
});

vi.mock("@/lib/hqHistoryClient.js", () => ({
  refreshHQHistoryCache: historyMock,
}));

vi.mock("@/lib/loadXlsx.js", () => ({
  loadXlsx: vi.fn(async () => xlsxModuleMock),
}));

vi.mock("@/lib/storageClient.js", async () => {
  const actual = await vi.importActual("@/lib/storageClient.js");
  return {
    ...actual,
    setItem: vi.fn(async (key, value) => {
      actual.updateCachedItem(key, value);
      return value;
    }),
  };
});

import { loadXlsx } from "@/lib/loadXlsx.js";

async function importAgencyFile(user) {
  const { container } = render(<AppDialogProvider><HQAgencyManager canEdit currentUser={{ username: "admin" }} /></AppDialogProvider>);
  const fileInput = container.querySelector('[data-testid="hq-file-input"]');
  const fakeFile = new File(["dummy"], "hq.xlsx", {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  fakeFile.arrayBuffer = vi.fn().mockResolvedValue(new ArrayBuffer(8));

  await user.upload(fileInput, fakeFile);
  await user.click(screen.getByRole("button", { name: /^Import$/i }));
}

/** Hộp thoại useAppDialog (Radix, role="alertdialog"); tìm bằng selector vì truy vấn role trên cả trang chậm. */
async function findAppDialog(text) {
  let dialog = null;
  await waitFor(() => {
    dialog = document.querySelector('[role="alertdialog"]');
    expect(dialog).not.toBeNull();
    if (text) expect(dialog).toHaveTextContent(text);
  });
  return dialog;
}

describe("HQAgencyManager", () => {
  let alertMock;

  let confirmMock;

  beforeEach(() => {
    clearStorageCache();

    sharedSetItem(HQ_KEY, "[]");

    sharedSetItem(DECL_KEY, "[]");

    xlsxModuleMock.utils.sheet_to_json.mockReset();
    loadXlsx.mockClear();

    alertMock = vi.spyOn(window, "alert").mockImplementation(() => {});

    confirmMock = vi.spyOn(window, "confirm").mockImplementation(() => true);

    historyMock.mockClear();

    historyMock.mockResolvedValue([]);

    dialogMode.real = false;
  });

  afterEach(() => {
    cleanup();

    alertMock.mockRestore();

    confirmMock.mockRestore();
  });

  it("import Excel rồi lưu cấu hình Đại lý HQ vào store", async () => {
    const user = userEvent.setup();

    xlsxModuleMock.utils.sheet_to_json.mockReturnValue([
      { MST: "0201234567", "Công ty": "Alpha Trading", "Đại lý HQ": "AIR" },

      { MST: "0101234567", "Công Ty": "Beta Logistics", "Đại lý": "FCL" },
    ]);

    const { container } = render(<AppDialogProvider><HQAgencyManager canEdit currentUser={{ username: "admin" }} /></AppDialogProvider>);

    const fileInput = container.querySelector('[data-testid="hq-file-input"]');

    const fakeFile = new File(["dummy"], "hq.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    fakeFile.arrayBuffer = vi.fn().mockResolvedValue(new ArrayBuffer(8));

    await user.upload(fileInput, fakeFile);

    await user.click(screen.getByRole("button", { name: /^Import$/i }));

    await waitFor(() => {
      expect(loadXlsx).toHaveBeenCalledTimes(1);
      expect(xlsxModuleMock.utils.sheet_to_json).toHaveBeenCalled();

      expect(screen.getByDisplayValue("Alpha Trading")).toBeInTheDocument();

      expect(screen.getByDisplayValue("Beta Logistics")).toBeInTheDocument();
    });

    const saveButtons = screen.getAllByRole("button", { name: /Lưu cấu hình/i });

    await user.click(saveButtons[0]);

    const saved = JSON.parse(sharedGetItem(HQ_KEY) || "[]");

    expect(Array.isArray(saved)).toBe(true);

  });

  it("import giữ dòng MST nghi sai và hiện cảnh báo MST theo số dòng", async () => {
    dialogMode.real = true;
    const user = userEvent.setup();

    xlsxModuleMock.utils.sheet_to_json.mockReturnValue([
      { MST: "0201234567", "Công ty": "Alpha", "Đại lý HQ": "AIR" },
      { MST: "123", "Công ty": "Beta", "Đại lý HQ": "AIR" },
    ]);

    await importAgencyFile(user);

    await waitFor(() => {
      expect(screen.getByDisplayValue("Alpha")).toBeInTheDocument();
      expect(screen.getByDisplayValue("Beta")).toBeInTheDocument();
    });

    const dialog = await findAppDialog();

    expect(dialog).toHaveTextContent(
      "Cảnh báo MST (1 dòng, vẫn giữ trong bảng): Dòng 3: 123 (nghi sai định dạng).",
    );
    expect(xlsxModuleMock.read).toHaveBeenCalledWith(expect.anything(), { type: "array", cellNF: true });
  });

  it("lưu toàn bảng có MST nghi sai thì hỏi Vẫn lưu/Hủy; Hủy không lưu, Vẫn lưu thì lưu", async () => {
    dialogMode.real = true;
    const user = userEvent.setup();

    xlsxModuleMock.utils.sheet_to_json.mockReturnValue([
      { MST: "0201234567", "Công ty": "Alpha", "Đại lý HQ": "AIR" },
      { MST: "123", "Công ty": "Beta", "Đại lý HQ": "AIR" },
    ]);

    await importAgencyFile(user);

    const importNotice = await findAppDialog("Cảnh báo MST");
    await user.click(within(importNotice).getByRole("button", { name: "OK" }));
    await waitFor(() => expect(document.querySelector('[role="alertdialog"]')).toBeNull());

    await user.click(screen.getAllByRole("button", { name: /Lưu cấu hình/i })[0]);

    const confirmDialog = await findAppDialog("MST nghi sai định dạng");
    expect(within(confirmDialog).getByRole("heading", { name: "MST nghi sai định dạng" })).toBeInTheDocument();
    expect(confirmDialog).toHaveTextContent("Beta: 123");
    expect(within(confirmDialog).getByRole("button", { name: "Vẫn lưu" })).toBeInTheDocument();

    await user.click(within(confirmDialog).getByRole("button", { name: "Hủy" }));
    await waitFor(() => expect(document.querySelector('[role="alertdialog"]')).toBeNull());

    expect(JSON.parse(sharedGetItem(HQ_KEY) || "[]")).toEqual([]);

    await user.click(screen.getAllByRole("button", { name: /Lưu cấu hình/i })[0]);

    const secondConfirm = await findAppDialog("MST nghi sai định dạng");
    await user.click(within(secondConfirm).getByRole("button", { name: "Vẫn lưu" }));

    await waitFor(() => {
      const saved = JSON.parse(sharedGetItem(HQ_KEY) || "[]");
      expect(saved.map((row) => row.mst).sort()).toEqual(["0201234567", "123"]);
    });
  });

  it("tự động gợi ý tên công ty dựa trên dữ liệu tờ khai khi lưu MST mới", async () => {
    sharedSetItem(
      DECL_KEY,
      JSON.stringify([
        {
          so_tk: "TK001",

          nhanh: "",

          date: "2025-01-01",

          mst: "0101234567",

          cong_ty: "Công Ty Demo",
        },
      ]),
    );

    sharedSetItem(HQ_KEY, JSON.stringify([{ mst: "0101234567", company: "", agent: "" }]));

    const user = userEvent.setup();

    render(<AppDialogProvider><HQAgencyManager canEdit currentUser={{ username: "admin" }} /></AppDialogProvider>);

    const saveButtons = screen.getAllByRole("button", { name: /Lưu cấu hình/i });

    await user.click(saveButtons[0]);

    const saved = JSON.parse(sharedGetItem(HQ_KEY) || "[]");

    expect(Array.isArray(saved)).toBe(true);

  });

  // v4-save-paths 8.26: Đại lý HQ đã lưu nhưng bước kéo theo lỗi thì báo đích danh bước đó; lỗi lưu thường giữ câu cũ.
  describe("báo kết quả lưu (v4-save-paths 8.26)", () => {
    let fetchSpy;
    const respond = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => "" });
    async function saveImported(user) {
      dialogMode.real = true;
      xlsxModuleMock.utils.sheet_to_json.mockReturnValue([{ MST: "0201234567", "Công ty": "Alpha Trading", "Đại lý HQ": "AIR" }]);
      await importAgencyFile(user);
      await user.click(within(await findAppDialog("Đã đọc 1 dòng")).getByRole("button", { name: "OK" }));
      await waitFor(() => expect(document.querySelector('[role="alertdialog"]')).toBeNull());
      await user.click(screen.getAllByRole("button", { name: /Lưu cấu hình/i })[0]);
    }
    afterEach(() => fetchSpy?.mockRestore());

    it("đổi tên công ty ở Gán MST bị từ chối: nói rõ Đại lý HQ đã lưu và bước chưa xong", async () => {
      sharedSetItem(MST_KEY, JSON.stringify([{ mst: "0201234567", company: "Tên cũ", effective_from: "2026-01-01" }]));
      fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (url) =>
        String(url).includes("/mst-assignments/company-sync")
          ? respond(403, { ok: false, error: { code: "forbidden", message: "Bạn không có quyền cập nhật gán MST." } })
          : respond(200, { ok: true, data: {} }));

      await saveImported(userEvent.setup());

      await findAppDialog("Đã lưu Đại lý HQ. Chưa cập nhật được: tên công ty ở Gán MST (Bạn không có quyền cập nhật gán MST.). Vui lòng thử lại.");
      expect(JSON.parse(sharedGetItem(HQ_KEY) || "[]").map((row) => row.mst)).toEqual(["0201234567"]);
    });

    it("lưu Đại lý HQ lỗi: giữ câu cũ, không báo là đã lưu", async () => {
      fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) =>
        String(url).includes("/api/v4/hq-agencies") && init?.method === "POST"
          ? respond(500, { ok: false, error: { code: "internal_error", message: "boom" } })
          : respond(200, { ok: true, data: {} }));

      await saveImported(userEvent.setup());

      const dialog = await findAppDialog("Không thể lưu cấu hình Đại lý HQ. Vui lòng thử lại.");
      expect(dialog).not.toHaveTextContent("Đã lưu Đại lý HQ");
      expect(JSON.parse(sharedGetItem(HQ_KEY) || "[]")).toEqual([]);
    });
  });
});
