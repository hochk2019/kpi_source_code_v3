import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { axe } from "vitest-axe";
import { toHaveNoViolations } from "vitest-axe/matchers";

import RuleBonusSection from "@/components/rules-editor/RuleBonusSection.jsx";

expect.extend({ toHaveNoViolations });

const RULE = {
  id: "rule-1",
  bonuses: {
    co: { enabled: true, points: 0.5, perLine: 0.1 },
    channel: { enabled: true, label: "Cộng điểm theo phân luồng", xanh: 0, vang: 0.1, do: 0.3 },
  },
};

function renderSection(overrides = {}) {
  const props = {
    rule: RULE,
    isReadOnly: false,
    onRuleChange: vi.fn(),
    ...overrides,
  };
  const view = render(<RuleBonusSection {...props} />);
  return { ...props, ...view };
}

describe("RuleBonusSection", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("bật/tắt C/O gọi onRuleChange với bonuses.co.enabled", () => {
    const props = renderSection();
    const coRegion = screen.getByRole("region", { name: "Thưởng C/O" });
    const toggle = within(coRegion).getByRole("checkbox", { name: "Bật" });
    fireEvent.click(toggle);
    expect(props.onRuleChange).toHaveBeenCalled();
    const arg = props.onRuleChange.mock.calls.at(-1)[0];
    expect(arg.bonuses.co.enabled).toBe(false);
  });

  it("đổi điểm mỗi tờ khai gọi onRuleChange với bonuses.co.points", () => {
    const props = renderSection();
    const coRegion = screen.getByRole("region", { name: "Thưởng C/O" });
    const inputs = within(coRegion).getAllByRole("spinbutton");
    fireEvent.change(inputs[0], { target: { value: "0.7" } });
    const arg = props.onRuleChange.mock.calls.at(-1)[0];
    expect(arg.bonuses.co.points).toBe(0.7);
  });

  it("đổi điểm mỗi dòng gọi onRuleChange với bonuses.co.perLine", () => {
    const props = renderSection();
    const coRegion = screen.getByRole("region", { name: "Thưởng C/O" });
    const inputs = within(coRegion).getAllByRole("spinbutton");
    fireEvent.change(inputs[1], { target: { value: "0.2" } });
    const arg = props.onRuleChange.mock.calls.at(-1)[0];
    expect(arg.bonuses.co.perLine).toBe(0.2);
  });

  it("chỉ đọc: checkbox và mọi ô nhập đều tắt", () => {
    renderSection({ isReadOnly: true });
    const checkboxes = screen.getAllByRole("checkbox");
    expect(checkboxes.length).toBeGreaterThanOrEqual(2);
    checkboxes.forEach((el) => {
      expect(el).toBeDisabled();
    });
    screen.getAllByRole("spinbutton").forEach((el) => {
      expect(el).toBeDisabled();
    });
  });

  it("K5: khối Cộng điểm theo phân luồng sắp lại 1 hàng, gợi ý dưới tiêu đề, aria-describedby và cùng class container ô C/O", () => {
    renderSection();
    const coRegion = screen.getByRole("region", { name: "Thưởng C/O" });
    const coInputContainer = within(coRegion).getByRole("spinbutton", { name: "Mỗi tờ khai" }).parentElement;

    const region = screen.getByRole("region", { name: "Cộng điểm theo phân luồng" });
    const heading = within(region).getByRole("heading", { name: "Cộng điểm theo phân luồng" });
    const hintText =
      "Điểm cộng thêm cho mỗi tờ khai theo luồng hải quan. Để 0 nếu không cộng. Tờ khai chưa có thông tin luồng không được cộng.";
    const hint = within(region).getByText(hintText);
    expect(heading.nextElementSibling).toBe(hint);
    expect(hint.className).toContain("text-sm");
    expect(hint.className).toContain("text-ds-text-muted");
    expect(hint.id).toBeTruthy();

    const toggle = within(region).getByRole("checkbox", { name: "Bật" });
    expect(toggle).toBeChecked();
    const row = toggle.closest("div");
    expect(row.className).toContain("flex");
    expect(row.className).toContain("flex-wrap");
    expect(row.className).toContain("items-end");
    expect(row.className).toContain("gap-6");

    const xanhInput = within(region).getByRole("spinbutton", { name: "Luồng xanh" });
    const vangInput = within(region).getByRole("spinbutton", { name: "Luồng vàng" });
    const doInput = within(region).getByRole("spinbutton", { name: "Luồng đỏ" });
    expect(xanhInput).toHaveValue(0);
    expect(vangInput).toHaveValue(0.1);
    expect(doInput).toHaveValue(0.3);

    for (const input of [xanhInput, vangInput, doInput]) {
      expect(input.getAttribute("aria-describedby")).toBe(hint.id);
      expect(input.parentElement.className).toBe(coInputContainer.className);
      expect(input.parentElement.parentElement).toBe(row);
    }
  });

  it("J2: bộ quy tắc không có channel hiển thị Bật và 0/0/0", () => {
    renderSection({
      rule: {
        id: "rule-legacy",
        bonuses: { co: { enabled: true, points: 0.5, perLine: 0.1 } },
      },
    });
    const region = screen.getByRole("region", { name: "Cộng điểm theo phân luồng" });
    expect(within(region).getByRole("checkbox", { name: "Bật" })).toBeChecked();
    expect(within(region).getByRole("spinbutton", { name: "Luồng xanh" })).toHaveValue(0);
    expect(within(region).getByRole("spinbutton", { name: "Luồng vàng" })).toHaveValue(0);
    expect(within(region).getByRole("spinbutton", { name: "Luồng đỏ" })).toHaveValue(0);
  });

  it("J3: gõ 0.15 vào Luồng đỏ gọi onRuleChange với bonuses.channel.do = 0.15 và giữ nguyên trường khác", () => {
    const props = renderSection();
    const region = screen.getByRole("region", { name: "Cộng điểm theo phân luồng" });
    fireEvent.change(within(region).getByRole("spinbutton", { name: "Luồng đỏ" }), {
      target: { value: "0.15" },
    });
    const arg = props.onRuleChange.mock.calls.at(-1)[0];
    expect(arg.bonuses.channel).toEqual({
      enabled: true,
      label: "Cộng điểm theo phân luồng",
      xanh: 0,
      vang: 0.1,
      do: 0.15,
    });
    expect(arg.bonuses.co).toEqual(RULE.bonuses.co);
  });

  it("J4: tắt công tắc phân luồng gọi onRuleChange với bonuses.channel.enabled = false", () => {
    const props = renderSection();
    const region = screen.getByRole("region", { name: "Cộng điểm theo phân luồng" });
    fireEvent.click(within(region).getByRole("checkbox", { name: "Bật" }));
    const arg = props.onRuleChange.mock.calls.at(-1)[0];
    expect(arg.bonuses.channel.enabled).toBe(false);
    expect(arg.bonuses.channel.vang).toBe(0.1);
    expect(arg.bonuses.channel.do).toBe(0.3);
  });

  it("K10: kiểm tra axe khối thưởng và phân luồng không có vi phạm", async () => {
    const { container } = renderSection();
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });
});