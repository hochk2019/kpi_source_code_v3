// Test bộ lọc đã lưu + menu Công cụ + nút Xuất Excel trên toolbar trang Tờ khai (task C8).
// Preset lưu query của các tham số có quản TRỪ page/decl/dtab (design 7.7);
// áp dụng preset khôi phục bộ lọc; xoá được.
import React from "react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const presetsState = {
  presets: [
    { id: "p1", name: "Tờ chưa gán của tổ 2", filters: { range: "month", month: "2026-11", team: "Tổ 2", flags: "unassigned" } },
    { id: "p2", name: "Tờ về muộn", filters: { range: "all", flags: "late" } },
  ],
  loading: false,
  error: "",
  clearError: vi.fn(),
  refresh: vi.fn(),
  createPreset: vi.fn(async () => ({})),
  updatePreset: vi.fn(async () => ({})),
  deletePreset: vi.fn(async () => ({})),
};

const hookCalls = [];
vi.mock("../src/hooks/useFilterPresets.js", () => ({
  useFilterPresets: (scope, options) => {
    hookCalls.push({ scope, options });
    return presetsState;
  },
  default: (scope, options) => {
    hookCalls.push({ scope, options });
    return presetsState;
  },
}));

import DeclToolbar from "../src/components/declarations/DeclToolbar.jsx";

const urlParams = {
  range: "month",
  month: "2026-11",
  q: "abc",
  staff: "An",
  sort: "date_desc",
  page: "3",
  size: "50",
  decl: "1001_HCM",
  dtab: "kpi",
};

const renderToolbar = (extra = {}) =>
  render(
    <DeclToolbar
      urlParams={extra.urlParams ?? urlParams}
      onApplyParams={extra.onApplyParams ?? vi.fn()}
      onReload={extra.onReload ?? vi.fn()}
      onExport={extra.onExport ?? vi.fn()}
      exportProgress={extra.exportProgress ?? null}
      {...(extra.canSavePresets === undefined ? {} : { canSavePresets: extra.canSavePresets })}
      {...(extra.props ?? {})}
    />,
  );

const openFilters = () => {
  fireEvent.click(screen.getByRole("button", { name: /^Bộ lọc/ }));
};

beforeEach(() => {
  presetsState.createPreset.mockClear();
  presetsState.deletePreset.mockClear();
});

afterEach(() => cleanup());

describe("bộ lọc đã lưu — khách", () => {
  it("chưa đăng nhập: không có ô Bộ lọc đã lưu và hook không gọi máy chủ (tránh 401)", () => {
    hookCalls.length = 0;
    renderToolbar({ canSavePresets: false });
    expect(screen.queryByLabelText("Bộ lọc đã lưu")).toBeNull();
    expect(hookCalls.at(-1)?.options?.enabled).toBe(false);
  });
});

describe("bộ lọc đã lưu", () => {
  it("select có placeholder, các preset và mục lưu", () => {
    renderToolbar();
    openFilters();
    const select = screen.getByLabelText("Bộ lọc đã lưu");
    const labels = Array.from(select.querySelectorAll("option")).map((o) => o.textContent);
    expect(labels).toContain("Bộ lọc đã lưu");
    expect(labels).toContain("Tờ chưa gán của tổ 2");
    expect(labels).toContain("Lưu bộ lọc hiện tại…");
  });

  it("lưu preset: query cất KHÔNG có page, decl, dtab", async () => {
    renderToolbar();
    openFilters();
    fireEvent.change(screen.getByLabelText("Bộ lọc đã lưu"), { target: { value: "__save__" } });
    const input = await screen.findByPlaceholderText("Tên bộ lọc");
    fireEvent.change(input, { target: { value: "Tờ của tổ 2" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu bộ lọc" }));
    expect(presetsState.createPreset).toHaveBeenCalledTimes(1);
    const arg = presetsState.createPreset.mock.calls[0][0];
    expect(arg.name).toBe("Tờ của tổ 2");
    expect(arg.filters).toEqual({
      range: "month",
      month: "2026-11",
      q: "abc",
      staff: "An",
      sort: "date_desc",
      size: "50",
    });
    expect(arg.filters).not.toHaveProperty("page");
    expect(arg.filters).not.toHaveProperty("decl");
    expect(arg.filters).not.toHaveProperty("dtab");
  });

  it("áp dụng preset: khôi phục bộ lọc qua onApplyParams", () => {
    const onApplyParams = vi.fn();
    renderToolbar({ onApplyParams });
    openFilters();
    fireEvent.change(screen.getByLabelText("Bộ lọc đã lưu"), { target: { value: "p1" } });
    expect(onApplyParams).toHaveBeenCalledTimes(1);
    expect(onApplyParams).toHaveBeenCalledWith({
      range: "month",
      month: "2026-11",
      team: "Tổ 2",
      flags: "unassigned",
      from: "",
      to: "",
      q: "",
      staff: "",
      type: "",
      hq: "",
      kind: "",
      deleted: "",
      sort: "",
      page: "",
    });
  });

  it("áp dụng preset không chứa hq: xoá bộ lọc chi cục đang có (khôi phục đúng trạng thái đã lưu)", () => {
    const onApplyParams = vi.fn();
    renderToolbar({ onApplyParams });
    openFilters();
    fireEvent.change(screen.getByLabelText("Bộ lọc đã lưu"), { target: { value: "p2" } });
    expect(onApplyParams.mock.calls[0][0].hq).toBe("");
  });

  it("áp dụng preset có hq: khôi phục chi cục đã lưu", async () => {
    presetsState.presets.push({ id: "p3", name: "Tờ tại HQ Bắc Ninh", filters: { range: "month", hq: "18A3" } });
    try {
      const onApplyParams = vi.fn();
      renderToolbar({ onApplyParams });
      openFilters();
      fireEvent.change(screen.getByLabelText("Bộ lọc đã lưu"), { target: { value: "p3" } });
      expect(onApplyParams.mock.calls[0][0].hq).toBe("18A3");
    } finally {
      presetsState.presets.pop();
    }
  });

  it("xoá preset đang chọn: hai nhấp xác nhận gọi deletePreset", async () => {
    renderToolbar();
    openFilters();
    fireEvent.change(screen.getByLabelText("Bộ lọc đã lưu"), { target: { value: "p1" } });
    const deleteButton = await screen.findByRole("button", { name: /Xoá bộ lọc/ });
    fireEvent.click(deleteButton);
    fireEvent.click(screen.getByRole("button", { name: /Bấm lại/ }));
    expect(presetsState.deletePreset).toHaveBeenCalledTimes(1);
    expect(presetsState.deletePreset.mock.calls[0][0]).toBe("p1");
  });
});

describe("menu Công cụ", () => {
  it("mở lại được Xử lý lệch ECUS từ Công cụ mà không còn nút riêng", () => {
    const onOpenOperatorReview = vi.fn();
    const onOpenPayers = vi.fn();
    renderToolbar({ props: { onOpenOperatorReview, onOpenPayers } });
    const tools = screen.getByRole("combobox", { name: "Công cụ" });
    const option = screen.getByRole("option", { name: "Xử lý lệch ECUS" });
    expect(tools.contains(option)).toBe(true);
    expect(screen.queryByRole("button", { name: "Xử lý lệch ECUS" })).toBeNull();
    for (let n = 1; n <= 2; n++) {
      fireEvent.change(tools, { target: { value: option.value } });
      expect(onOpenOperatorReview).toHaveBeenCalledTimes(n);
      expect(tools.value).toBe("");
    }
    expect(onOpenPayers).not.toHaveBeenCalled();
  });

  it("không hiện Xử lý lệch ECUS khi thiếu quyền sửa tờ", () => {
    renderToolbar();
    expect(screen.queryByText("Xử lý lệch ECUS")).toBeNull();
  });

  it("Hiện tờ khai đã xoá bật deleted=1 qua onApplyParams", () => {
    const onApplyParams = vi.fn();
    renderToolbar({ onApplyParams });
    fireEvent.change(screen.getByLabelText("Công cụ"), { target: { value: "deleted" } });
    expect(onApplyParams).toHaveBeenCalledWith({ deleted: "1", page: "" });
  });

  it("Tải lại danh sách gọi onReload", () => {
    const onReload = vi.fn();
    renderToolbar({ onReload });
    fireEvent.change(screen.getByLabelText("Công cụ"), { target: { value: "reload" } });
    expect(onReload).toHaveBeenCalledTimes(1);
  });
});

describe("nút Xuất Excel", () => {
  it("bấm gọi onExport", () => {
    const onExport = vi.fn();
    renderToolbar({ onExport });
    fireEvent.click(screen.getByRole("button", { name: "Xuất Excel" }));
    expect(onExport).toHaveBeenCalledTimes(1);
  });

  it("đang xuất thì nút hiện tiến độ và khoá", () => {
    renderToolbar({ exportProgress: "Đang xuất 200/450…" });
    const button = screen.getByRole("button", { name: "Đang xuất 200/450…" });
    expect(button.disabled).toBe(true);
  });

  it("danh sách đang tải hoặc lỗi thì khoá nút Xuất Excel", () => {
    renderToolbar({ props: { listLoading: true } });
    expect(screen.getByRole("button", { name: "Xuất Excel" }).disabled).toBe(true);
    cleanup();
    renderToolbar({ props: { listError: true } });
    expect(screen.getByRole("button", { name: "Xuất Excel" }).disabled).toBe(true);
  });
});
