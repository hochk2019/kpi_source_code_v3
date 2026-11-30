import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as xlsx from "xlsx";
import ImportAgenciesDialog from "../src/components/hq-agency-catalog/ImportAgenciesDialog.jsx";
import { toast } from "@/shared/toast";

vi.mock("@/shared/toast", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("@/lib/loadXlsx.js", async () => {
  const actual = await vi.importActual("xlsx");
  return { loadXlsx: vi.fn().mockResolvedValue(actual) };
});

function workbookFile(rows, name = "agencies.xlsx") {
  const worksheet = xlsx.utils.json_to_sheet(rows);
  const workbook = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(workbook, worksheet, "Dai ly HQ");
  const data = xlsx.write(workbook, { type: "array", bookType: "xlsx" });
  const buffer = data instanceof ArrayBuffer ? data : data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
  return {
    name,
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    arrayBuffer: async () => buffer,
  };
}

async function uploadFile(file) {
  const input = screen.getByTestId("agency-import-file");
  fireEvent.change(input, { target: { files: [file] } });
  await waitFor(() => expect(screen.getByText(/mới,/)).toBeTruthy());
}

function renderDialog({ items = [], api = { create: vi.fn().mockResolvedValue({}), update: vi.fn().mockResolvedValue({}) }, reload = vi.fn().mockResolvedValue(undefined), onClose = vi.fn() } = {}) {
  render(<ImportAgenciesDialog open items={items} api={api} reload={reload} onClose={onClose} />);
  return { api, reload, onClose };
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(cleanup);

describe("ImportAgenciesDialog", () => {
  it("preview hai dòng mới và một dòng lỗi với đúng số dòng Excel", async () => {
    renderDialog();
    await uploadFile(workbookFile([
      { MST: "0999000021", "Tên đại lý": "Công ty TNHH ZZ-TEST Một Việt Nam", "Tên viết tắt": "" },
      { MST: "0999000022", "Tên đại lý": "Công ty Cổ phần ZZ-TEST Hai", "Tên viết tắt": "ZZ-TEST-2" },
      { MST: "12", "Tên đại lý": "Công ty ZZ-TEST dòng lỗi", "Tên viết tắt": "" },
    ]));

    expect(screen.getByText("2 mới, 0 cập nhật, 0 không đổi, 1 lỗi")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tiếp tục với 2 dòng hợp lệ" })).toBeTruthy();
    const errorCell = screen.getByText("MST đại lý phải có 10 hoặc 13 chữ số.");
    expect(errorCell.closest("tr").textContent).toContain("4");
  });

  it("server từ chối một dòng: các dòng còn lại tiếp tục, lỗi có số dòng và toast chỉ đếm dòng đã lưu", async () => {
    const api = {
      create: vi.fn()
        .mockResolvedValueOnce({})
        .mockRejectedValueOnce(new Error("MST đã thuộc đại lý khác.")),
      update: vi.fn(),
    };
    const reload = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    renderDialog({ api, reload, onClose });
    await uploadFile(workbookFile([
      { MST: "0999000021", "Tên đại lý": "Công ty TNHH ZZ-TEST Một Việt Nam", "Tên viết tắt": "" },
      { MST: "0999000022", "Tên đại lý": "Công ty Cổ phần ZZ-TEST Hai", "Tên viết tắt": "ZZ-TEST-2" },
    ]));

    fireEvent.click(screen.getByRole("button", { name: "Tiếp tục với 2 dòng hợp lệ" }));

    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("Dòng 3: MST đã thuộc đại lý khác.")).toBeTruthy();
    expect(toast.success).toHaveBeenCalledWith("Đã nhập 1 đại lý", { prefix: false });
    expect(reload).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("toàn dòng lỗi thì không ghi gì và hiện đúng empty text", async () => {
    const api = { create: vi.fn(), update: vi.fn() };
    renderDialog({ api });
    await uploadFile(workbookFile([
      { MST: "12", "Tên đại lý": "Công ty sai MST", "Tên viết tắt": "" },
    ]));

    expect(screen.getByText("Không có dòng nào hợp lệ — chưa ghi gì.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tiếp tục với 0 dòng hợp lệ" }).disabled).toBe(true);
    expect(api.create).not.toHaveBeenCalled();
    expect(api.update).not.toHaveBeenCalled();
  });
});
