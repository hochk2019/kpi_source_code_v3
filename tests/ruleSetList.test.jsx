import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import RuleSetList from "@/components/rules-editor/RuleSetList.jsx";

function narrowMatchMedia() {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query) => ({
      matches: String(query).includes("max-width"),
      media: query,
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

function wideMatchMedia() {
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

const COLLECTION = {
  activeId: "rule-1",
  sets: [
    { id: "rule-1", name: "Rule v2" },
    { id: "rule-2", name: "Thử nghiệm" },
  ],
};

describe("RuleSetList", () => {
  beforeEach(() => {
    wideMatchMedia();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("bấm một bộ gọi handleSelectTab với id của bộ đó", () => {
    const handleSelectTab = vi.fn();
    render(
      <RuleSetList
        collection={COLLECTION}
        activeTab="rule-1"
        unsaved={false}
        isReadOnly={false}
        isDefaultRule={true}
        onSelectTab={handleSelectTab}
        onAddRule={vi.fn()}
        onSetDefault={vi.fn()}
        onSetDefaultButton={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /thử nghiệm/i }));
    expect(handleSelectTab).toHaveBeenCalledWith("rule-2");
  });

  it("bấm Thêm bộ quy tắc gọi handleAddRule", () => {
    const handleAddRule = vi.fn();
    render(
      <RuleSetList
        collection={COLLECTION}
        activeTab="rule-1"
        unsaved={false}
        isReadOnly={false}
        isDefaultRule={true}
        onSelectTab={vi.fn()}
        onAddRule={handleAddRule}
        onSetDefault={vi.fn()}
        onSetDefaultButton={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Thêm bộ quy tắc" }));
    expect(handleAddRule).toHaveBeenCalledTimes(1);
  });

  it("hiện huy hiệu Đang áp dụng đúng trên bộ đang áp dụng", () => {
    render(
      <RuleSetList
        collection={COLLECTION}
        activeTab="rule-2"
        unsaved={false}
        isReadOnly={false}
        isDefaultRule={false}
        onSelectTab={vi.fn()}
        onAddRule={vi.fn()}
        onSetDefault={vi.fn()}
        onSetDefaultButton={vi.fn()}
      />
    );

    const badges = screen.getAllByText("Đang áp dụng");
    expect(badges).toHaveLength(1);
    // Huy hiệu phải thuộc về nút "Rule v2", không phải nút đang mở.
    expect(screen.getByRole("button", { name: /Rule v2/i })).toContainElement(badges[0]);
  });

  it("bộ đang mở có thay đổi chưa lưu thì hiện huy hiệu Chưa lưu", () => {
    render(
      <RuleSetList
        collection={COLLECTION}
        activeTab="rule-2"
        unsaved
        isReadOnly={false}
        isDefaultRule={false}
        onSelectTab={vi.fn()}
        onAddRule={vi.fn()}
        onSetDefault={vi.fn()}
        onSetDefaultButton={vi.fn()}
      />
    );

    const badge = screen.getByText("Chưa lưu");
    expect(screen.getByRole("button", { name: /thử nghiệm/i })).toContainElement(badge);
  });

  it("chỉ đọc: mọi điều khiển ghi đều tắt", () => {
    render(
      <RuleSetList
        collection={COLLECTION}
        activeTab="rule-1"
        unsaved
        isReadOnly
        isDefaultRule={true}
        onSelectTab={vi.fn()}
        onAddRule={vi.fn()}
        onSetDefault={vi.fn()}
        onSetDefaultButton={vi.fn()}
      />
    );

    // Không có nút "Thêm bộ quy tắc"; nút chọn bộ vẫn bấm được (xem là quyền đọc);
    // các điều khiển ghi: select đặt mặc định và nút đặt mặc định bị tắt hoặc ẩn.
    expect(screen.queryByRole("button", { name: "Thêm bộ quy tắc" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Đặt bộ đang mở làm mặc định" })).not.toBeInTheDocument();
    const select = screen.getByRole("combobox");
    expect(select).toBeDisabled();
  });

  it("ở màn hẹp 390px danh sách trở thành một ô chọn phía trên", () => {
    narrowMatchMedia();
    const handleSelectTab = vi.fn();
    render(
      <RuleSetList
        collection={COLLECTION}
        activeTab="rule-2"
        unsaved={false}
        isReadOnly={false}
        isDefaultRule={false}
        onSelectTab={handleSelectTab}
        onAddRule={vi.fn()}
        onSetDefault={vi.fn()}
        onSetDefaultButton={vi.fn()}
      />
    );

    const selects = screen.getAllByRole("combobox");
    // Ô chọn bộ đang mở (rule-2) — giá trị khớp activeTab.
    const setSelect = selects.find((el) => el.value === "rule-2");
    expect(setSelect).toBeTruthy();
    fireEvent.change(setSelect, { target: { value: "rule-1" } });
    expect(handleSelectTab).toHaveBeenCalledWith("rule-1");
  });

  it("nút đặt mặc định chỉ hiện khi bộ đang mở chưa phải bộ áp dụng", () => {
    const handleSetDefaultButton = vi.fn();
    render(
      <RuleSetList
        collection={COLLECTION}
        activeTab="rule-2"
        unsaved={false}
        isReadOnly={false}
        isDefaultRule={false}
        onSelectTab={vi.fn()}
        onAddRule={vi.fn()}
        onSetDefault={vi.fn()}
        onSetDefaultButton={handleSetDefaultButton}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Đặt bộ đang mở làm mặc định" }));
    expect(handleSetDefaultButton).toHaveBeenCalledTimes(1);
  });
});