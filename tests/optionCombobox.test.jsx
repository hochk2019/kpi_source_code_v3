import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import OptionCombobox from "@/components/rules-editor/controls/OptionCombobox.jsx";

const CODE_OPTIONS = [
  { value: "ZB02", count: 3 },
  { value: "ZN02", count: 2 },
  { value: "HDGC", count: 1 },
];

const AGENCY_OPTIONS = [
  { value: "G&B", hint: "Công ty Giao nhận G&B", keywords: ["Công ty Giao nhận G&B", "0101234567"] },
];

function itemFor(text) {
  const el = screen.getByText(text);
  return el.closest('[data-testid="mock-command-item"]');
}

describe("OptionCombobox", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("mở rồi gõ: chỉ còn mã khớp, kèm số tờ", async () => {
    const handleChange = vi.fn();
    render(
      <OptionCombobox
        value=""
        onChange={handleChange}
        options={CODE_OPTIONS}
        placeholder="Chọn mã"
        searchPlaceholder="Tìm mã"
        addLabel="Thêm mã"
        listHeading="Mã giấy phép đã ghi nhận"
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Chọn mã" }));
    fireEvent.change(screen.getByPlaceholderText("Tìm mã"), { target: { value: "zn" } });

    expect(await screen.findByText("ZN02")).toBeInTheDocument();
    expect(itemFor("ZN02")).toHaveTextContent("2 tờ");
    expect(screen.queryByText("ZB02")).not.toBeInTheDocument();
    expect(screen.queryByText("HDGC")).not.toBeInTheDocument();
  });

  it("bấm một mã: gọi onChange với mã đó và đóng danh sách", async () => {
    const handleChange = vi.fn();
    render(
      <OptionCombobox
        value=""
        onChange={handleChange}
        options={CODE_OPTIONS}
        placeholder="Chọn mã"
        searchPlaceholder="Tìm mã"
        addLabel="Thêm mã"
        listHeading="Mã giấy phép đã ghi nhận"
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Chọn mã" }));
    fireEvent.click(await screen.findByText("ZN02"));

    expect(handleChange).toHaveBeenCalledWith("ZN02");
    expect(screen.queryByText("ZB02")).not.toBeInTheDocument();
  });

  it("gõ mã chưa từng có: dòng Thêm mã hiện đầu danh sách và gọi onChange với mã mới", async () => {
    const handleChange = vi.fn();
    render(
      <OptionCombobox
        value=""
        onChange={handleChange}
        options={CODE_OPTIONS}
        placeholder="Chọn mã"
        searchPlaceholder="Tìm mã"
        addLabel="Thêm mã"
        listHeading="Mã giấy phép đã ghi nhận"
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Chọn mã" }));
    fireEvent.change(screen.getByPlaceholderText("Tìm mã"), { target: { value: "zz99" } });

    const customRow = await screen.findByText('Thêm mã "zz99"');
    expect(customRow).toBeInTheDocument();
    fireEvent.click(customRow);
    expect(handleChange).toHaveBeenCalledWith("zz99");
  });

  it("excludeValues loại các mã đã có dòng riêng khỏi danh sách", async () => {
    render(
      <OptionCombobox
        value=""
        onChange={vi.fn()}
        options={CODE_OPTIONS}
        excludeValues={["ZB02"]}
        placeholder="Chọn mã"
        searchPlaceholder="Tìm mã"
        addLabel="Thêm mã"
        listHeading="Mã giấy phép đã ghi nhận"
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Chọn mã" }));
    expect(await screen.findByText("ZN02")).toBeInTheDocument();
    expect(screen.queryByText("ZB02")).not.toBeInTheDocument();
  });

  it("tìm đại lý theo tên đầy đủ, hiện tên đầy đủ dưới tên tắt, bấm chọn gọi onChange", async () => {
    const handleChange = vi.fn();
    render(
      <OptionCombobox
        value=""
        onChange={handleChange}
        options={AGENCY_OPTIONS}
        placeholder="Chọn đại lý"
        searchPlaceholder="Tìm đại lý"
        addLabel="Thêm đại lý"
        listHeading="Đại lý đã ghi nhận"
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Chọn đại lý" }));
    fireEvent.change(screen.getByPlaceholderText("Tìm đại lý"), { target: { value: "giao nhan" } });

    const row = itemFor("G&B");
    expect(row).toHaveTextContent("Công ty Giao nhận G&B");
    fireEvent.click(row);
    expect(handleChange).toHaveBeenCalledWith("G&B");
  });

  it("tắt: nút không bấm được", () => {
    render(
      <OptionCombobox
        value="ZB02"
        onChange={vi.fn()}
        options={CODE_OPTIONS}
        placeholder="Chọn mã"
        disabled
      />
    );
    expect(screen.getByRole("button", { name: "ZB02" })).toBeDisabled();
  });
});