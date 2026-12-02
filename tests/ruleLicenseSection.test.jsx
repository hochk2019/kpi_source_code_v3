import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import RuleLicenseSection from "@/components/rules-editor/RuleLicenseSection.jsx";

const LICENSE_CONFIG = {
  defaultPoints: 0.5,
  codePoints: [{ code: "ZB02", points: 0.4 }],
  exclude: {
    codes: ["ZN02"],
    agencies: [{ agency: "G&B", codes: ["ZB02"] }],
  },
};

const LICENSE_OPTIONS = [
  { value: "ZB02", count: 3 },
  { value: "ZN02", count: 2 },
  { value: "HDGC", count: 1 },
];

function renderSection(overrides = {}) {
  const props = {
    licenseConfig: LICENSE_CONFIG,
    isReadOnly: false,
    onLicenseChange: vi.fn(),
    licenseOptions: LICENSE_OPTIONS,
    agencyOptions: [],
    onAgencyChange: vi.fn(),
    excludedDeclarationsCount: 412,
    ...overrides,
  };
  render(<RuleLicenseSection {...props} />);
  return props;
}

describe("RuleLicenseSection", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("đổi mã loại trừ gọi handleLicenseChange với danh sách mới và giữ đại lý", () => {
    const props = renderSection();
    // Có hai CodeMultiSelect cùng nhãn "1 mã đã chọn" (mã loại trừ và mã của đại lý) — ô đầu là mã loại trừ.
    fireEvent.click(screen.getAllByRole("button", { name: /1 mã đã chọn/i })[0]);
    const matches = screen.getAllByText("ZN02");
    fireEvent.click(matches[0]);
    expect(props.onLicenseChange).toHaveBeenCalled();
    const arg = props.onLicenseChange.mock.calls.at(-1)[0];
    expect(arg.exclude.codes).toEqual([]);
    expect(arg.exclude.agencies).toEqual([{ agency: "G&B", codes: ["ZB02"] }]);
  });

  it("đổi điểm mặc định gọi handleLicenseChange với defaultPoints mới", () => {
    const props = renderSection();
    fireEvent.change(screen.getAllByRole("spinbutton")[0], { target: { value: "0.7" } });
    expect(props.onLicenseChange).toHaveBeenCalledWith(
      expect.objectContaining({ defaultPoints: 0.7 })
    );
  });

  it("hiện dòng đếm số tờ khai có mã bị loại trừ kèm đường dẫn Tờ khai", () => {
    renderSection({ excludedDeclarationsCount: 412 });
    expect(screen.getByText(/412 tờ khai đang có mã bị loại trừ/i)).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /Xem trong Tờ khai/i });
    expect(link).toHaveAttribute("href", "?tab=import&importTab=list");
  });

  it("chỉ đọc: mọi ô nhập và nút đều tắt", () => {
    renderSection({ isReadOnly: true });
    screen.getAllByRole("spinbutton").forEach((el) => {
      expect(el).toBeDisabled();
    });
    const buttons = screen.getAllByRole("button").filter((el) => !el.getAttribute("aria-label")?.startsWith("Giải thích:"));
    expect(buttons.length).toBeGreaterThan(0);
    buttons.forEach((el) => {
      expect(el).toBeDisabled();
    });
  });

  it("D7: Điểm theo mã là bảng có tiêu đề và nút xóa có tên rõ", () => {
    const props = renderSection();
    const table = screen.getByRole("table", { name: "Điểm theo mã" });
    expect(within(table).getByText("Mã giấy phép")).toBeInTheDocument();
    expect(within(table).getByText("Điểm")).toBeInTheDocument();
    fireEvent.click(within(table).getByRole("button", { name: "Xóa mã ZB02" }));
    expect(props.onLicenseChange).toHaveBeenCalled();
    const arg = props.onLicenseChange.mock.calls.at(-1)[0];
    expect(arg.codePoints).toEqual([]);
  });

  it("D7: Loại trừ theo đại lý là bảng có tiêu đề và nút xóa có tên rõ", () => {
    const props = renderSection();
    const table = screen.getByRole("table", { name: "Loại trừ theo đại lý" });
    expect(within(table).getByText("Đại lý")).toBeInTheDocument();
    expect(within(table).getByText("Mã giấy phép")).toBeInTheDocument();
    fireEvent.click(within(table).getByRole("button", { name: "Xóa đại lý G&B" }));
    expect(props.onAgencyChange).toHaveBeenCalled();
    const arg = props.onAgencyChange.mock.calls.at(-1)[0];
    expect(arg).toEqual([]);
  });

  it("D8b: tooltip hiện đủ mã bị loại trừ và mã loại trừ của từng đại lý", async () => {
    renderSection({
      licenseConfig: {
        ...LICENSE_CONFIG,
        exclude: { codes: ["ZN02", "HDGC"], agencies: [{ agency: "G&B", codes: ["ZN02", "HDGC"] }] },
      },
    });
    const [excludedTrigger, agencyTrigger] = screen.getAllByRole("button", { name: "2 mã đã chọn" });
    act(() => excludedTrigger.focus());
    expect((await screen.findByRole("tooltip")).textContent).toBe("Mã bị loại trừ: ZN02, HDGC");
    act(() => agencyTrigger.focus());
    await waitFor(() => expect(screen.getByRole("tooltip").textContent).toBe("G&B: ZN02, HDGC"));
  });

  it("D8b: chưa chọn mã nào thì không có tooltip danh sách", async () => {
    renderSection({ licenseConfig: { ...LICENSE_CONFIG, exclude: { codes: [], agencies: [] } } });
    act(() => screen.getByRole("button", { name: "Chọn giấy phép" }).focus());
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("D7: ô mã loại trừ vẫn bày các thẻ mã đã chọn", () => {
    renderSection();
    // Mã loại trừ ZN02 hiện dưới dạng thẻ (badge), không cần mở bảng chọn.
    expect(screen.getByText("ZN02")).toBeInTheDocument();
  });
});