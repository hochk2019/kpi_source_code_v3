import { describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";

import { normalizeCollection, rulesForRow, computeKPI } from "@/lib/rules.js";
import useDataImporterRowPresentation from "@/components/dataImporter/useDataImporterRowPresentation.js";

// kpi-date-effective-scoring C1 (design 6.1, bang test cua tasks.md): client giu lich ap dung trong
// collection va danh sach to khai tinh moi dong theo quy tac cua ngay dong do.
// Lich thu: moc goc ZZT1 = 0.4, moc tu 2026-12-10 ZZT1 = 0.5, moc tu 2026-12-18 ZZT1 = 0.6.

const ruleSet = (id, zzt1Points) => ({
  id,
  name: `Bo ${id}`,
  license: {
    defaultPoints: 0,
    codePoints: [{ code: "ZZT1", points: zzt1Points }],
    exclude: { codes: [], agencies: [] },
  },
});

const BASE = ruleSet("base", 0.4);
const ENTRY2 = ruleSet("e2", 0.5);
const ENTRY3 = ruleSet("e3", 0.6);

const entryOf = (id, effectiveFrom, rules) => ({
  id,
  effectiveFrom,
  ruleSetId: rules.id,
  ruleVersion: 1,
  ruleName: rules.name,
  action: "save",
  actor: "admin",
  savedAt: "2026-12-10T02:00:00.000Z",
  rules,
});

const B = entryOf("1", null, BASE);
const E2 = entryOf("2", "2026-12-10", ENTRY2);
const E3 = entryOf("3", "2026-12-18", ENTRY3);

describe("C1: normalizeCollection giu lich ap dung", () => {
  it("timeline duoc giu, sap xep theo ngay bat dau va moi rules duoc chuan hoa", () => {
    const collection = normalizeCollection({
      version: 2,
      activeId: "base",
      sets: [BASE],
      timeline: [E3, B, E2],
    });

    expect(Array.isArray(collection.timeline)).toBe(true);
    expect(collection.timeline.map((entry) => entry.effectiveFrom)).toEqual([null, "2026-12-10", "2026-12-18"]);
    // Moi ban chup rules trong moc phai qua normalizeRule: day du truong nhu mot bo quy tac thuong.
    for (const entry of collection.timeline) {
      expect(entry.rules).toEqual(expect.objectContaining({ id: expect.any(String), name: expect.any(String) }));
      expect(entry.rules.license).toEqual(expect.objectContaining({ defaultPoints: 0 }));
    }
    expect(collection.timeline[0].rules.license.codePoints[0].points).toBe(0.4);
    expect(collection.timeline[1].rules.license.codePoints[0].points).toBe(0.5);
  });

  it("collection khong co timeline: mang rong", () => {
    const collection = normalizeCollection({ version: 2, activeId: "base", sets: [BASE] });
    expect(collection.timeline).toEqual([]);
  });
});

describe("C1: rulesForRow chon quy tac theo ngay to khai", () => {
  const timeline = [B, E2, E3];

  it("to 20/11 dung moc goc (ZZT1 = 0.4)", () => {
    const rules = rulesForRow({ date: "2026-11-20" }, { timeline, fallback: ENTRY3, today: "2026-12-20" });
    expect(rules.license.codePoints[0].points).toBe(0.4);
  });

  it("to 15/12 dung moc tu 10/12 (ZZT1 = 0.5)", () => {
    const rules = rulesForRow({ date: "2026-12-15" }, { timeline, fallback: BASE, today: "2026-12-20" });
    expect(rules.license.codePoints[0].points).toBe(0.5);
  });

  it("to khong co ngay: dung ngay hom nay — moc moi nhat (ZZT1 = 0.6)", () => {
    const rules = rulesForRow({}, { timeline, fallback: BASE, today: "2026-12-20" });
    expect(rules.license.codePoints[0].points).toBe(0.6);
  });

  it("lich rong: dung fallback", () => {
    const rules = rulesForRow({ date: "2026-12-15" }, { timeline: [], fallback: BASE, today: "2026-12-20" });
    expect(rules).toBe(BASE);
  });
});

describe("C1: the KPI tren danh sach to khai theo ngay dong (vi du muc 7 thiet ke)", () => {
  const createHook = (rulesForRowFn) =>
    renderHook(() =>
      useDataImporterRowPresentation({
        isReadOnlyForEdits: false,
        editingRestrictionMessage: "",
        reviewLockMessage: "",
        isRowEditable: vi.fn(() => true),
        isRowReviewLocked: vi.fn(() => false),
        keyOfRow: vi.fn((row) => row.rowKey),
        normalizeStr: vi.fn((value) => String(value || "").trim()),
        rowDiffMap: new Map(),
        rowSaveStatus: {},
        rowHistoryEntries: {},
        rowHistoryExpanded: {},
        applyEdit: vi.fn(),
        coLineCount: vi.fn(() => 0),
        coLabel: vi.fn(() => ""),
        computeKPI,
        rules: ENTRY3,
        rulesForRow: rulesForRowFn,
      })
    );

  it("dong A (20/11) hien 0.4, dong B (15/12) hien 0.5 qua gia tri tra ve cua hook", () => {
    const timeline = [B, E2];
    const resolver = (row) => rulesForRow(row, { timeline, fallback: ENTRY3, today: "2026-12-20" });
    const { result } = createHook(resolver);

    const rowA = { rowKey: "a", date: "2026-11-20", licenseCodes: ["ZZT1"] };
    const rowB = { rowKey: "b", date: "2026-12-15", licenseCodes: ["ZZT1"] };

    expect(result.current.getCardKpiDisplay(rowA)).toBe("0.4");
    expect(result.current.getCardKpiDisplay(rowB)).toBe("0.5");
  });

  it("khong truyen rulesForRow: hook dung bo rules co dinh nhu truoc", () => {
    const { result } = createHook(undefined);
    const rowA = { rowKey: "a", date: "2026-11-20", licenseCodes: ["ZZT1"] };
    // ENTRY3 co ZZT1 = 0.6 cho moi dong bat ke ngay.
    expect(result.current.getCardKpiDisplay(rowA)).toBe("0.6");
  });
});
