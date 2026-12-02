import { describe, expect, it } from "vitest";

import { buildHistoryRows, historyActionLabel } from "@/components/rules-editor/model/ruleHistory.js";

// Snapshot toi thieu theo cau truc rule chuan hoa ma diffRuleSets doc.
function snapshot(id, name, base) {
  return {
    id,
    name,
    version: 1,
    applyFrom: "",
    groups: {
      group1: { key: "group1", title: "Nhóm 1", codes: ["A11"], base, perItem: 0.1, tiers: [] },
    },
    license: { defaultPoints: 0.3, codePoints: [], exclude: { codes: [], agencies: [] } },
    bonuses: { co: { enabled: false, points: 0, perLine: 0 } },
  };
}

function entry(id, ruleId, version, name, base) {
  return {
    id,
    ruleId,
    version,
    name,
    updatedAt: "2026-12-01T10:00:00.000Z",
    applyFrom: "",
    snapshot: snapshot(ruleId, name, base),
  };
}

// Moi nhat len dau nhu may chu tra: A v3, B v2, A v2, A v1.
const ENTRIES = [
  entry("h4", "A", 3, "Bộ A v3", 2),
  entry("h3", "B", 2, "Bộ B v2", 1),
  entry("h2", "A", 2, "Bộ A v2", 1),
  entry("h1", "A", 1, "Bộ A v1", 1),
];

describe("buildHistoryRows", () => {
  it("loc theo bo quy tac: previous cua A v3 la A v2 (khong phai B v2), ban dau tien khong co previous", () => {
    const rows = buildHistoryRows(ENTRIES, { ruleId: "A" });
    expect(rows).toHaveLength(3);
    expect(rows[0].entry.id).toBe("h4");
    expect(rows[0].previous?.id).toBe("h2");
    expect(rows[1].entry.id).toBe("h2");
    expect(rows[1].previous?.id).toBe("h1");
    expect(rows[2].entry.id).toBe("h1");
    expect(rows[2].previous).toBeNull();
    expect(rows[2].changes).toBeNull();
  });

  it("ruleId null: giu nguyen 4 rows, previous theo dung bo cua moi row", () => {
    const rows = buildHistoryRows(ENTRIES, { ruleId: null });
    expect(rows).toHaveLength(4);
    expect(rows[0].previous?.id).toBe("h2");
    expect(rows[1].entry.ruleId).toBe("B");
    expect(rows[1].previous).toBeNull();
    expect(rows[1].changes).toBeNull();
  });

  it("hai ban khac ten va mot diem co ban: changes co dung 2 dong", () => {
    const rows = buildHistoryRows(ENTRIES, { ruleId: "A" });
    expect(rows[0].changes).toHaveLength(2);
  });

  it("hai ban giong het nhau: changes la mang rong", () => {
    const same = [
      entry("s2", "A", 2, "Bộ A", 1),
      entry("s1", "A", 1, "Bộ A", 1),
    ];
    const rows = buildHistoryRows(same, { ruleId: null });
    expect(rows[0].changes).toEqual([]);
  });
});

describe("historyActionLabel", () => {
  it("bon nhan theo design 7.6", () => {
    expect(historyActionLabel("save")).toBe("Lưu");
    expect(historyActionLabel("import")).toBe("Nhập từ file");
    expect(historyActionLabel("restore")).toBe("Khôi phục");
    expect(historyActionLabel("restore_collection")).toBe("Khôi phục toàn bộ");
  });

  it("hanh dong khong biet hoac thieu hien —", () => {
    expect(historyActionLabel(undefined)).toBe("—");
    expect(historyActionLabel("delete")).toBe("—");
  });
});
