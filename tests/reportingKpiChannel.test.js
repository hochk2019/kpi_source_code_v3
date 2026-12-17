import { describe, expect, it } from "vitest";

import { computeKPI, DEFAULT_RULES } from "../shared/reportingKpiComputation.js";
import { computeKPI as computeKPIRules } from "../src/lib/rules.js";

const channelRules = {
  ...DEFAULT_RULES,
  bonuses: {
    ...DEFAULT_RULES.bonuses,
    channel: { enabled: true, label: "Cộng điểm theo phân luồng", xanh: 0, vang: 0.1, do: 0.3 },
  },
};

const sampleRows = [
  { loaiHinh: "E11", num_items: 1, customs_channel: "xanh" },
  { loaiHinh: "E11", num_items: 1, customs_channel: "vang" },
  { loaiHinh: "E11", num_items: 1, customs_channel: "do" },
];

describe("computeKPI phân luồng (lô I10–I13)", () => {
  const baseRow = { loaiHinh: "E41", num_items: 1, co_line_count: 5, has_co: true };
  const withoutChannel = computeKPI(baseRow, DEFAULT_RULES);

  it("tờ đỏ cộng thêm 0.3 khi bật mức đỏ", () => {
    const withDo = computeKPI({ ...baseRow, customs_channel: "do" }, channelRules);
    expect(withDo).toBeCloseTo(withoutChannel + 0.3, 10);
    expect(computeKPIRules({ ...baseRow, customs_channel: "do" }, channelRules)).toBe(withDo);
  });

  it("quy tắc không có channel hoặc mọi mức 0 thì điểm như cũ", () => {
    const rulesNoChannel = { ...DEFAULT_RULES, bonuses: { co: DEFAULT_RULES.bonuses.co } };
    for (const row of sampleRows) {
      expect(computeKPI(row, rulesNoChannel)).toBe(computeKPI(row, DEFAULT_RULES));
    }
    const rulesZero = {
      ...DEFAULT_RULES,
      bonuses: {
        ...DEFAULT_RULES.bonuses,
        channel: { enabled: true, xanh: 0, vang: 0, do: 0 },
      },
    };
    for (const row of sampleRows) {
      expect(computeKPI(row, rulesZero)).toBe(computeKPI(row, DEFAULT_RULES));
    }
  });

  it("tắt công tắc hoặc luồng rỗng thì không cộng", () => {
    const row = { loaiHinh: "E11", num_items: 1, customs_channel: "vang" };
    const disabled = {
    ...channelRules,
    bonuses: {
      ...channelRules.bonuses,
      channel: { ...channelRules.bonuses.channel, enabled: false },
    },
  };
    expect(computeKPI(row, disabled)).toBe(computeKPI(row, DEFAULT_RULES));
    expect(computeKPI({ ...row, customs_channel: "" }, channelRules)).toBe(computeKPI(row, DEFAULT_RULES));
  });
});