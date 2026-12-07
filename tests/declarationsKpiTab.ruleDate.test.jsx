import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

import { DEFAULT_RULES } from "../packages/domain/src/reportingKpiComputation.js";

// Hồi quy D2 (2026-12-07): tab Điểm KPI tự chọn bộ quy tắc khi không có prop `rules` — phải theo
// NGÀY TỜ KHAI (declared_at), như ô Điểm của bảng. Lỗi cũ: rulesForRow chỉ đọc row.date nên dòng
// chi tiết (chỉ có declared_at) luôn tính theo quy tắc hôm nay — tờ 30921316701 panel 0,5, bảng 0,4.
// Lịch quy tắc là ranh giới lưu trữ nên mock loadRuleTimeline/loadRules, giữ rulesForRow thật.

const OLD_RULES = { ...DEFAULT_RULES, name: "Quy tắc tháng 11" };
const NEW_RULES = {
  ...DEFAULT_RULES,
  name: "Quy tắc tháng 12",
  groups: { ...DEFAULT_RULES.groups, group3: { ...DEFAULT_RULES.groups.group3, base: 5 } },
};
const TIMELINE = [
  { id: "1", effectiveFrom: null, ruleSetId: "a", ruleVersion: 1, ruleName: "cũ", action: "save", actor: "admin", savedAt: "2026-01-01", rules: OLD_RULES },
  { id: "2", effectiveFrom: "2026-12-01", ruleSetId: "a", ruleVersion: 2, ruleName: "mới", action: "save", actor: "admin", savedAt: "2026-12-01", rules: NEW_RULES },
];

vi.mock("@/lib/rules.js", async () => {
  const actual = await vi.importActual("@/lib/rules.js");
  return { ...actual, loadRuleTimeline: () => TIMELINE, loadRules: () => NEW_RULES };
});

import DeclKpiTab from "../src/components/declarations/DeclKpiTab.jsx";

afterEach(cleanup);

const row = (declaredAt) => ({
  key: "309247361200_HCM",
  so_tk: "309247361200",
  customs_type_code: "A11",
  item_count: 25,
  license_count: 0,
  co_line_count: 0,
  declared_at: declaredAt,
});

describe("DeclKpiTab — bộ quy tắc theo ngày tờ khai", () => {
  it("tờ ngày 26/11/2026 tính theo quy tắc tháng 11 (base 0.2 + 25 x 0.2 = 5,2)", () => {
    const { container } = render(<DeclKpiTab row={row("2026-11-26")} slips={[]} isGuest={false} />);
    expect(screen.getByText("Theo bộ quy tắc: Quy tắc tháng 11")).toBeTruthy();
    expect(container.textContent).toContain("5,2");
  });

  it("tờ ngày 03/12/2026 tính theo quy tắc tháng 12 (base 5 + 25 x 0.2 = 10)", () => {
    render(<DeclKpiTab row={row("2026-12-03")} slips={[]} isGuest={false} />);
    expect(screen.getByText("Theo bộ quy tắc: Quy tắc tháng 12")).toBeTruthy();
  });
});
