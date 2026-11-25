import { beforeEach, describe, expect, it, vi } from "vitest";

const getHQAgenciesMock = vi.hoisted(() => vi.fn());
const getDeclRowsMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/store.js", async () => {
  const actual = await vi.importActual("@/lib/store.js");
  return {
    ...actual,
    getHQAgencies: getHQAgenciesMock,
    getDeclRows: getDeclRowsMock,
  };
});

import {
  clampColumnWidth,
  collectAgencyMstEntries,
  computeRowState,
  createEmptyDraft,
  formatHistoryTimestamp,
  mapAgencyImportRows,
  mergeRows,
  readDraftsFromStore,
  suggestCompanyByMST,
} from "@/components/hq-agency-manager/hqAgencyManagerModel.js";

describe("hqAgencyManagerModel", () => {
  beforeEach(() => {
    getHQAgenciesMock.mockReset();
    getDeclRowsMock.mockReset();
  });

  it("clamps widths and falls back to defaults for invalid input", () => {
    expect(clampColumnWidth("mst", 10)).toBe(180);
    expect(clampColumnWidth("agency", 900)).toBe(720);
    expect(clampColumnWidth("company", "oops")).toBe(320);
  });

  it("reads drafts from store and normalizes agent lists", () => {
    getHQAgenciesMock.mockReturnValue([{ mst: "0101234567", company: "Alpha", agent: "AIR, SEA" }]);

    const result = readDraftsFromStore();

    expect(result.error).toBeNull();
    expect(result.drafts).toEqual([
      {
        mst: "0101234567",
        company: "Alpha",
        agents: ["AIR", "SEA"],
        agent: "AIR, SEA",
        _originalMst: "0101234567",
        _isNew: false,
      },
    ]);
  });

  it("preserves unsaved rows while merging imported rows into existing drafts", () => {
    const newDraft = {
      ...createEmptyDraft(),
      company: "Tạm",
      agent: "MANUAL",
      agents: ["MANUAL"],
    };
    const existingDraft = {
      mst: "0101234567",
      company: "Cũ",
      agent: "AIR",
      agents: ["AIR"],
      _originalMst: "0101234567",
      _isNew: false,
    };

    const merged = mergeRows(
      [newDraft, existingDraft],
      [
        { mst: "0101234567", company: "Mới", agent: "SEA" },
        { mst: "0201234567", company: "Beta", agent: "AIR" },
      ],
    );

    expect(merged).toEqual([
      {
        mst: "0201234567",
        company: "Beta",
        agent: "AIR",
        agents: ["AIR"],
        _originalMst: "",
        _isNew: true,
      },
      {
        mst: "0101234567",
        company: "Mới",
        agent: "AIR, SEA",
        agents: ["AIR", "SEA"],
        _originalMst: "0101234567",
        _isNew: false,
      },
      newDraft,
    ]);
  });

  it("computes row state from baseline and history metadata", () => {
    const row = {
      mst: "0101234567",
      company: "Alpha",
      agent: "AIR, SEA",
      agents: ["AIR", "SEA"],
      _originalMst: "0101234567",
      _isNew: false,
    };
    const baselineMap = new Map([
      [
        "0101234567",
        {
          ...row,
          agent: "AIR",
          agents: ["AIR"],
        },
      ],
    ]);
    const historyMap = new Map([["0101234567", [{ timestamp: "2026-03-20T10:00:00.000Z" }]]]);

    const state = computeRowState(
      row,
      baselineMap,
      historyMap,
      new Date("2026-03-27T09:00:00.000Z").getTime(),
    );

    expect(state.hasChanges).toBe(true);
    expect(state.hasAgents).toBe(true);
    expect(state.hasHistory).toBe(true);
    expect(state.isRecent).toBe(true);
    expect(state.lastTimestamp).toBe(new Date("2026-03-20T10:00:00.000Z").getTime());
  });

  it("suggests company names from declaration rows using normalized MST", () => {
    getDeclRowsMock.mockReturnValue([
      { mst: "0101234567", cong_ty: "Công Ty Demo" },
      { mst: "0101234567", cong_ty: "Công Ty Demo" },
      { mst: "0101234567", cong_ty: "Tên khác" },
    ]);

    expect(suggestCompanyByMST("0101 234 567")).toBe("Công Ty Demo");
    expect(suggestCompanyByMST("999")).toBe("");
  });

  it("formats history timestamps and leaves invalid values unchanged", () => {
    expect(formatHistoryTimestamp("not-a-date")).toBe("not-a-date");
    expect(formatHistoryTimestamp("2026-03-27T10:15:00.000Z")).toMatch(/2026|27/);
  });
});

describe("mapAgencyImportRows", () => {
  const summarize = (json) => {
    const { mapped, warnings } = mapAgencyImportRows(json);
    return {
      msts: mapped.map((row) => row.mst),
      warnings: warnings.map((warning) => [warning.where, warning.raw, warning.leadingZeroLost]),
    };
  };

  it("giữ dòng MST nghi sai, thêm số 0 đầu cho MST 9 chữ số và bỏ dòng thiếu MST", () => {
    const json = [
      { MST: "0201234567", "Công ty": "Alpha", "Đại lý HQ": "AIR" },
      { MST: "301234567", "Công ty": "Beta", "Đại lý HQ": "AIR" },
      { MST: "123", "Công ty": "Gamma" },
      { MST: "", "Công ty": "Delta" },
    ];

    expect(summarize(json)).toEqual({
      msts: ["0201234567", "0301234567", "123"],
      warnings: [
        ["Dòng 3", "301234567", true],
        ["Dòng 4", "123", false],
      ],
    });
    expect(mapAgencyImportRows(json).mapped[0]).toEqual({
      mst: "0201234567",
      company: "Alpha",
      agents: ["AIR"],
      agent: "AIR",
    });
  });

  it("nhận MST không có MST và MST chi nhánh có gạch mà không cảnh báo", () => {
    expect(
      summarize([
        { MST: "9999999999998", "Công ty": "Cá nhân" },
        { MST: "0105817335-001", "Công ty": "CN Hà Nội" },
      ]),
    ).toEqual({ msts: ["9999999999998", "0105817335001"], warnings: [] });
  });

  it("trả mảng rỗng khi đầu vào không phải mảng", () => {
    expect(summarize(null)).toEqual({ msts: [], warnings: [] });
  });
});

describe("collectAgencyMstEntries", () => {
  it("chỉ lấy dòng mới hoặc dòng đã đổi MST", () => {
    expect(
      collectAgencyMstEntries([
        { mst: "123", company: "Beta", _isNew: true },
        { mst: "0201234567", company: "Alpha", _originalMst: "0201234567", _isNew: false },
      ]),
    ).toEqual([{ where: "Beta", raw: "123" }]);
  });

  it("ghi nhãn thay thế khi thiếu tên công ty và không ném lỗi với null", () => {
    expect(collectAgencyMstEntries([{ mst: "456", _originalMst: "0201234567", _isNew: false }])).toEqual([
      { where: "(chưa có tên công ty)", raw: "456" },
    ]);
    expect(collectAgencyMstEntries(null)).toEqual([]);
  });
});
