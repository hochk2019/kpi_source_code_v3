import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import RuleBonusSection from "@/components/rules-editor/RuleBonusSection.jsx";

const RULE = {
  id: "rule-1",
  bonuses: { co: { enabled: true, points: 0.5, perLine: 0.1 } },
};

function renderSection(overrides = {}) {
  const props = {
    rule: RULE,
    isReadOnly: false,
    onRuleChange: vi.fn(),
    ...overrides,
  };
  render(<RuleBonusSection {...props} />);
  return props;
}

describe("RuleBonusSection", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("bật/tắt C/O gọi onRuleChange với bonuses.co.enabled", () => {
    const props = renderSection();
    const toggle = screen.getByRole("checkbox");
    fireEvent.click(toggle);
    expect(props.onRuleChange).toHaveBeenCalled();
    const arg = props.onRuleChange.mock.calls.at(-1)[0];
    expect(arg.bonuses.co.enabled).toBe(false);
  });

  it("đổi điểm mỗi tờ khai gọi onRuleChange với bonuses.co.points", () => {
    const props = renderSection();
    const inputs = screen.getAllByRole("spinbutton");
    fireEvent.change(inputs[0], { target: { value: "0.7" } });
    const arg = props.onRuleChange.mock.calls.at(-1)[0];
    expect(arg.bonuses.co.points).toBe(0.7);
  });

  it("đổi điểm mỗi dòng gọi onRuleChange với bonuses.co.perLine", () => {
    const props = renderSection();
    const inputs = screen.getAllByRole("spinbutton");
    fireEvent.change(inputs[1], { target: { value: "0.2" } });
    const arg = props.onRuleChange.mock.calls.at(-1)[0];
    expect(arg.bonuses.co.perLine).toBe(0.2);
  });

  it("chỉ đọc: checkbox và mọi ô nhập đều tắt", () => {
    renderSection({ isReadOnly: true });
    expect(screen.getByRole("checkbox")).toBeDisabled();
    screen.getAllByRole("spinbutton").forEach((el) => {
      expect(el).toBeDisabled();
    });
  });
});