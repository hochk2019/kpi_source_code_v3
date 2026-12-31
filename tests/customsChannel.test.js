import { describe, expect, it } from "vitest";

import {
  customsChannelBonusPoints,
  customsChannelExplainLabel,
  normalizeCustomsChannel,
} from "../packages/domain/src/customsChannel.js";

describe("normalizeCustomsChannel (lô I1)", () => {
  it.each([
    ["Xanh", "xanh"],
    ["Luồng Xanh", "xanh"],
    ["luong vang", "vang"],
    ["Luồng đỏ", "do"],
    ["VÀNG", "vang"],
    [" Đỏ ", "do"],
    ["Do", "do"],
    ["x", "xanh"],
    ["red", "do"],
    ["", ""],
    [null, ""],
    ["tím", ""],
  ])("%s → %s", (input, expected) => {
    expect(normalizeCustomsChannel(input)).toBe(expected);
  });
});

describe("customsChannelBonusPoints", () => {
  const rules = { enabled: true, xanh: 0, vang: 0.1, do: 0.3 };

  it("cộng đúng mức đỏ", () => {
    expect(customsChannelBonusPoints({ customs_channel: "do" }, rules)).toBe(0.3);
  });

  it("enabled false hoặc luồng rỗng thì 0", () => {
    expect(customsChannelBonusPoints({ customs_channel: "vang" }, { ...rules, enabled: false })).toBe(0);
    expect(customsChannelBonusPoints({ customs_channel: "" }, rules)).toBe(0);
  });
});

describe("customsChannelExplainLabel", () => {
  it("nhãn tiếng Việt theo luồng", () => {
    expect(customsChannelExplainLabel("vang")).toBe("Phân luồng Vàng");
  });
});
