import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import RulesGeneralInfoPanel from "@/components/rules-editor/RulesGeneralInfoPanel.jsx";

describe("RulesGeneralInfoPanel", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("cập nhật tên và ghi chú qua onRuleChange", () => {
    const handleRuleChange = vi.fn();
    render(
      <RulesGeneralInfoPanel
        rule={{ id: "rule-1", name: "Bộ A", description: "", applyFrom: "" }}
        isReadOnly={false}
        currentVersion={7}
        savedVersion={7}
        formatTimestamp={() => "01/12/2026"}
        onRuleChange={handleRuleChange}
      />
    );

    const [nameInput, descriptionInput] = screen.getAllByRole("textbox");

    fireEvent.change(nameInput, { target: { value: "Bộ mới" } });
    fireEvent.change(descriptionInput, {
      target: { value: "Ghi chú mới" },
    });

    expect(handleRuleChange).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Bộ mới" })
    );
    expect(handleRuleChange).toHaveBeenCalledWith(
      expect.objectContaining({ description: "Ghi chú mới" })
    );
  });

  it("Áp dụng từ ngày là ô chọn ngày lưu yyyy-mm-dd", () => {
    const handleRuleChange = vi.fn();
    render(
      <RulesGeneralInfoPanel
        rule={{ id: "rule-1", name: "Bộ A", description: "", applyFrom: "2026-11-01" }}
        isReadOnly={false}
        currentVersion={7}
        savedVersion={7}
        onRuleChange={handleRuleChange}
      />
    );

    const dateInput = screen.getByDisplayValue("2026-11-01");
    expect(dateInput).toHaveAttribute("type", "date");
    fireEvent.change(dateInput, { target: { value: "2026-12-05" } });
    expect(handleRuleChange).toHaveBeenCalledWith(
      expect.objectContaining({ applyFrom: "2026-12-05" })
    );
  });

  it("hiện dòng phiên bản: Phiên bản N · lưu ngày", () => {
    render(
      <RulesGeneralInfoPanel
        rule={{
          id: "rule-1",
          name: "Bộ A",
          description: "",
          applyFrom: "",
          updatedAt: "2026-12-01T08:00:00.000Z",
        }}
        isReadOnly={false}
        currentVersion={7}
        savedVersion={7}
        onRuleChange={vi.fn()}
      />
    );

    expect(screen.getByText(/Phiên bản 7/i)).toBeInTheDocument();
    expect(screen.getByText(/01\/12\/2026/)).toBeInTheDocument();
  });

  it("chỉ đọc: mọi ô nhập đều tắt", () => {
    render(
      <RulesGeneralInfoPanel
        rule={{ id: "rule-1", name: "Bộ A", description: "", applyFrom: "" }}
        isReadOnly
        currentVersion={7}
        savedVersion={7}
        onRuleChange={vi.fn()}
      />
    );

    screen.getAllByRole("textbox").forEach((el) => {
      expect(el).toBeDisabled();
    });
    const dateInput = document.querySelector('input[type="date"]');
    expect(dateInput).toBeDisabled();
  });
});