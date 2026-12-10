// Test spec unknown-type-codes C3: hook useUnknownTypeCodes + UnknownTypeCodesPanel
// trên trang Quy tắc KPI (R4.3), và việc bỏ cảnh báo code_without_group cũ.
import { act, cleanup, render, renderHook, screen, fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { fetchStub } = vi.hoisted(() => ({ fetchStub: vi.fn() }));

vi.mock("../src/auth/localAuth.js", () => ({
  fetchWithAuth: fetchStub,
  getAuth: () => ({ username: "lan" }),
}));

import { useUnknownTypeCodes, RULES_SAVED_EVENT } from "../src/lib/useUnknownTypeCodes.js";
import { UnknownTypeCodesPanel } from "../src/components/rules-editor/UnknownTypeCodesPanel.jsx";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function settle() {
  await act(async () => {
    await Promise.resolve();
  });
}

const ITEMS = [
  { code: "E54", count: 1, firstDate: "2026-12-09", lastDate: "2026-12-09" },
  { code: "X99", count: 3, firstDate: "2026-11-01", lastDate: "2026-12-05" },
];

describe("useUnknownTypeCodes", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fetchStub.mockReset();
    fetchStub.mockResolvedValue({ ok: true, items: ITEMS, total: 4 });
  });

  it("enabled=false: không gọi API, danh sách rỗng", async () => {
    renderHook(() => useUnknownTypeCodes({ enabled: false }));
    await settle();
    expect(fetchStub).not.toHaveBeenCalled();
  });

  it("enabled=true: tải lúc mount và trả items", async () => {
    const { result } = renderHook(() => useUnknownTypeCodes({ enabled: true }));
    await settle();
    expect(fetchStub).toHaveBeenCalledTimes(1);
    expect(result.current.items).toEqual(ITEMS);
    expect(result.current.total).toBe(4);
  });

  it("tải lại khi có sự kiện kpi:rules-saved", async () => {
    renderHook(() => useUnknownTypeCodes({ enabled: true }));
    await settle();
    expect(fetchStub).toHaveBeenCalledTimes(1);
    act(() => {
      window.dispatchEvent(new Event(RULES_SAVED_EVENT));
    });
    await settle();
    expect(fetchStub).toHaveBeenCalledTimes(2);
  });

  it("60s một nhịp khi tài liệu hiện", async () => {
    renderHook(() => useUnknownTypeCodes({ enabled: true }));
    await settle();
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    await settle();
    expect(fetchStub).toHaveBeenCalledTimes(2);
  });

  it("lỗi API: danh sách rỗng, không ném ra ngoài", async () => {
    fetchStub.mockRejectedValue(new Error("403"));
    const { result } = renderHook(() => useUnknownTypeCodes({ enabled: true }));
    await settle();
    expect(result.current.items).toEqual([]);
    expect(result.current.total).toBe(0);
  });
});

const GROUPS = {
  group1: { key: "group1", title: "Nhập khẩu", codes: ["A11"] },
  group2: { key: "group2", title: "Xuất khẩu", codes: ["E31"] },
};

function renderPanel(over = {}) {
  return render(
    <UnknownTypeCodesPanel
      items={ITEMS}
      groups={GROUPS}
      canEdit
      onAddToGroup={() => {}}
      {...over}
    />,
  );
}

describe("UnknownTypeCodesPanel", () => {
  it("danh sách rỗng: không hiện gì", () => {
    const { container } = renderPanel({ items: [] });
    expect(container.firstChild).toBeNull();
  });

  it("hiện tiêu đề và từng dòng mã kèm số tờ, ngày dd/mm/yyyy", () => {
    renderPanel();
    expect(screen.getByText("Loại hình chưa có trong quy tắc KPI")).toBeTruthy();
    expect(screen.getByText(/X99: 3 tờ khai, từ 01\/11\/2026 đến 05\/12\/2026/)).toBeTruthy();
  });

  it("một ngày duy nhất thì hiện ngày thay vì khoảng trùng nhau", () => {
    renderPanel();
    expect(screen.getByText(/E54: 1 tờ khai, ngày 09\/12\/2026/)).toBeTruthy();
  });

  it("canEdit: mỗi dòng có select chọn nhóm và nút thêm; nút mở khi đã chọn nhóm", () => {
    const onAdd = vi.fn();
    renderPanel({ onAddToGroup: onAdd });
    const row = screen.getByText(/E54: 1 tờ khai/).closest("li");
    const select = row.querySelector("select");
    expect(select).toBeTruthy();
    const button = Array.from(row.querySelectorAll("button")).find((b) => b.textContent === "Thêm vào nhóm");
    expect(button).toBeTruthy();
    expect(button.disabled).toBe(true);
    fireEvent.change(select, { target: { value: "group2" } });
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    expect(onAdd).toHaveBeenCalledWith("E54", "group2");
  });

  it("sau khi thêm: dòng đổi thành thông báo đã thêm, không còn select", () => {
    const onAdd = vi.fn();
    renderPanel({ onAddToGroup: onAdd });
    const row = screen.getByText(/E54: 1 tờ khai/).closest("li");
    fireEvent.change(row.querySelector("select"), { target: { value: "group2" } });
    fireEvent.click(Array.from(row.querySelectorAll("button")).find((b) => b.textContent === "Thêm vào nhóm"));
    expect(screen.getByText(/E54: đã thêm vào Xuất khẩu, bấm Lưu để áp dụng\./)).toBeTruthy();
    expect(row.querySelector("select")).toBeNull();
  });

  it("read-only: thấy danh sách nhưng không có select hay nút", () => {
    renderPanel({ canEdit: false });
    expect(screen.getByText(/E54: 1 tờ khai/)).toBeTruthy();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByRole("button", { name: "Thêm vào nhóm" })).toBeNull();
  });
});
