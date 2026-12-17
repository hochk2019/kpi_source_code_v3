import { describe, expect, it } from "vitest";
import {
  computeRawRowsHash,
  toImportPreviewPayload,
} from "../../server-v4/src/modules/declarations/declarationsImportPreviewPayload.ts";

const range = { from: "2026-05-01", to: "2026-05-07" };

const row = (key, status, changedFields, locked = false) => ({ key, status, locked, changedFields });

function makePlan(previewRows, overrides = {}) {
  return {
    previewRows,
    commitEntries: [],
    fetched: previewRows.length,
    imported: 0,
    updated: 0,
    skipped: 0,
    reviewLocked: 0,
    invalid: 0,
    filteredByTaxCode: 0,
    unchanged: 0,
    issues: [],
    range,
    assignment: { unassigned: 0, newTaxCodes: [] },
    ...overrides,
  };
}

const baseOptions = { source: "ecus", fetched: 4, limited: false, range };

describe("toImportPreviewPayload", () => {
  it("carries reviewedFilled and restored counters into the summary (cng-p1w3, cng-fgum)", () => {
    const plan = makePlan([row("i1", "new", ["mst"])], { imported: 1, reviewedFilled: 2, restored: 3 });
    const payload = toImportPreviewPayload(plan, { ...baseOptions, rawRows: [1] });
    expect(payload.summary.reviewedFilled).toBe(2);
    expect(payload.summary.restored).toBe(3);
  });

  it("assigns actions and sorts update, insert, locked, unchanged (stable)", () => {
    const plan = makePlan(
      [
        row("u1", "existing", []),
        row("l1", "existing", [], true),
        row("i1", "new", ["mst"]),
        row("p1", "existing", ["nhan_vien"]),
        row("i2", "new", ["mst"]),
      ],
      { imported: 2, updated: 1, unchanged: 1, reviewLocked: 1 },
    );
    const payload = toImportPreviewPayload(plan, { ...baseOptions, rawRows: [1, 2, 3, 4, 5] });

    expect(payload.rows.map((r) => [r.key, r.action])).toEqual([
      ["p1", "update"],
      ["i1", "insert"],
      ["i2", "insert"],
      ["l1", "locked"],
      ["u1", "unchanged"],
    ]);
    expect(payload.summary).toEqual({
      received: 5,
      toInsert: 2,
      toUpdate: 1,
      unchanged: 1,
      reviewLocked: 1,
      reviewedFilled: 0,
      restored: 0,
      invalid: 0,
      filteredByTaxCode: 0,
      warnings: 0,
      unassigned: 0,
      newTaxCodes: 0,
    });
    expect(payload.source).toBe("ecus");
    expect(payload.rowsTruncated).toBe(false);
  });

  it("rowsLimit truncates rows but keeps summary and previewHash", () => {
    const plan = makePlan(
      [row("a", "new", ["mst"]), row("b", "new", ["mst"]), row("c", "new", ["mst"])],
      { imported: 3 },
    );
    const rawRows = [{ x: 1 }, { x: 2 }, { x: 3 }];
    const full = toImportPreviewPayload(plan, { ...baseOptions, rawRows });
    const cut = toImportPreviewPayload(plan, { ...baseOptions, rawRows, rowsLimit: 2 });

    expect(cut.rows).toHaveLength(2);
    expect(cut.rowsTruncated).toBe(true);
    expect(full.rowsTruncated).toBe(false);
    expect(cut.summary).toEqual(full.summary);
    expect(cut.previewHash).toBe(full.previewHash);
  });

  it("truncates issues at 1000", () => {
    const issues = Array.from({ length: 1001 }, (_, i) => ({
      rowNumber: i + 1,
      code: "invalid_row",
      message: "x",
    }));
    const payload = toImportPreviewPayload(makePlan([], { issues, invalid: 1001 }), {
      ...baseOptions,
      rawRows: [],
    });
    expect(payload.issues).toHaveLength(1000);
    expect(payload.issuesTruncated).toBe(true);
    expect(payload.summary.invalid).toBe(1001);
  });

  it("orders errors before warnings and reports summary.warnings", () => {
    const issues = [
      { rowNumber: 2, code: "so_tk_normalized", severity: "warning", message: "w" },
      { rowNumber: 3, code: "invalid_so_tk", severity: "error", message: "e" },
    ];
    const payload = toImportPreviewPayload(makePlan([], { invalid: 1, warnings: 1, issues }), {
      ...baseOptions,
      rawRows: [],
    });
    expect(payload.issues.map((issue) => issue.rowNumber)).toEqual([3, 2]);
    expect(payload.summary.warnings).toBe(1);
  });

  it("keeps errors when 1000+ warnings are truncated", () => {
    const warnings = Array.from({ length: 1001 }, (_, i) => ({
      rowNumber: i + 1,
      code: "so_tk_normalized",
      severity: "warning",
      message: "w",
    }));
    const error = { rowNumber: 1002, code: "invalid_so_tk", severity: "error", message: "e" };
    const payload = toImportPreviewPayload(makePlan([], { invalid: 1, warnings: 1001, issues: [...warnings, error] }), {
      ...baseOptions,
      rawRows: [],
    });
    expect(payload.issues).toHaveLength(1000);
    expect(payload.issues[0].severity).toBe("error");
    expect(payload.issuesTruncated).toBe(true);
  });

  it("same rawRows give the same 32-char hex hash", () => {
    const rawRows = [{ a: 1 }, { b: "2" }];
    expect(computeRawRowsHash(rawRows)).toBe(computeRawRowsHash([{ a: 1 }, { b: "2" }]));
    expect(computeRawRowsHash(rawRows)).toMatch(/^[a-f0-9]{32}$/);
    expect(computeRawRowsHash(rawRows)).not.toBe(computeRawRowsHash([{ a: 2 }]));
  });

  it("exposes summary.unassigned, summary.newTaxCodes as a count and at most 50 newTaxCodeSamples", () => {
    const newTaxCodes = Array.from({ length: 60 }, (_, index) => `0999000${String(index).padStart(3, "0")}`);
    const plan = makePlan([], { assignment: { unassigned: 3, newTaxCodes } });
    const payload = toImportPreviewPayload(plan, { ...baseOptions, rawRows: [] });

    expect(payload.summary.unassigned).toBe(3);
    expect(payload.summary.newTaxCodes).toBe(60);
    expect(payload.newTaxCodeSamples).toHaveLength(50);
    expect(payload.newTaxCodeSamples).toEqual(newTaxCodes.slice(0, 50));
  });

  it("defaults newTaxCodeSamples to an empty list when the plan has no new tax codes", () => {
    const payload = toImportPreviewPayload(makePlan([]), { ...baseOptions, rawRows: [] });
    expect(payload.summary.newTaxCodes).toBe(0);
    expect(payload.newTaxCodeSamples).toEqual([]);
  });
});

function rowsOf(action, count, prefix) {
  const shape = {
    update: ["existing", ["mst"], false],
    insert: ["new", ["mst"], false],
    locked: ["existing", [], true],
    unchanged: ["existing", [], false],
  }[action];
  return Array.from({ length: count }, (_, index) => row(`${prefix}-${index}`, shape[0], shape[1], shape[2]));
}

describe("toImportPreviewPayload chia đều theo trạng thái (lô G)", () => {
  it("G1 — 367 cập nhật, 2165 thêm mới, 56 không đổi, 0 bị khóa, giới hạn 2000", () => {
    const previewRows = [
      ...rowsOf("update", 367, "u"),
      ...rowsOf("insert", 2165, "i"),
      ...rowsOf("unchanged", 56, "n"),
    ];
    const payload = toImportPreviewPayload(makePlan(previewRows), {
      ...baseOptions,
      rawRows: previewRows,
      rowsLimit: 2000,
    });

    expect(payload.rows).toHaveLength(2000);
    expect(payload.rowsTruncated).toBe(true);
    expect(payload.rowsByAction).toEqual({ update: 367, insert: 1577, locked: 0, unchanged: 56 });
  });

  it("G2 — mỗi trạng thái 10 dòng, giới hạn 20, mỗi trạng thái 5", () => {
    const previewRows = [
      ...rowsOf("update", 10, "u"),
      ...rowsOf("insert", 10, "i"),
      ...rowsOf("locked", 10, "l"),
      ...rowsOf("unchanged", 10, "n"),
    ];
    const payload = toImportPreviewPayload(makePlan(previewRows), {
      ...baseOptions,
      rawRows: previewRows,
      rowsLimit: 20,
    });

    expect(payload.rowsByAction).toEqual({ update: 5, insert: 5, locked: 5, unchanged: 5 });
    expect(payload.rows).toHaveLength(20);
    expect(payload.rowsTruncated).toBe(true);
  });

  it("G3 — 3 cập nhật và 100 thêm mới, giới hạn 10", () => {
    const previewRows = [...rowsOf("update", 3, "u"), ...rowsOf("insert", 100, "i")];
    const payload = toImportPreviewPayload(makePlan(previewRows), {
      ...baseOptions,
      rawRows: previewRows,
      rowsLimit: 10,
    });

    expect(payload.rowsByAction).toEqual({ update: 3, insert: 7, locked: 0, unchanged: 0 });
  });

  it("G4 — phần dư chia theo thứ tự cập nhật, thêm mới, bị khóa, không đổi", () => {
    const previewRows = [
      ...rowsOf("update", 1, "u"),
      ...rowsOf("insert", 1, "i"),
      ...rowsOf("unchanged", 1, "n"),
    ];
    const payload = toImportPreviewPayload(makePlan(previewRows), {
      ...baseOptions,
      rawRows: previewRows,
      rowsLimit: 2,
    });

    expect(payload.rowsByAction).toEqual({ update: 1, insert: 1, locked: 0, unchanged: 0 });
  });

  it("G5 — tổng không vượt giới hạn thì trả đủ và rowsByAction bằng số đếm thật", () => {
    const previewRows = [...rowsOf("update", 2, "u"), ...rowsOf("insert", 1, "i")];
    const payload = toImportPreviewPayload(makePlan(previewRows), {
      ...baseOptions,
      rawRows: previewRows,
      rowsLimit: 10,
    });

    expect(payload.rows).toHaveLength(3);
    expect(payload.rowsTruncated).toBe(false);
    expect(payload.rowsByAction).toEqual({ update: 2, insert: 1, locked: 0, unchanged: 0 });
  });

  it("G6 — trong một trạng thái giữ thứ tự nguồn; các nhóm theo cập nhật, thêm mới, bị khóa, không đổi", () => {
    const previewRows = [
      row("n1", "existing", []),
      row("i1", "new", ["mst"]),
      row("u1", "existing", ["nhan_vien"]),
      row("l1", "existing", [], true),
      row("u2", "existing", ["mst"]),
      row("i2", "new", ["mst"]),
      row("n2", "existing", []),
      row("l2", "existing", [], true),
    ];
    const payload = toImportPreviewPayload(makePlan(previewRows), {
      ...baseOptions,
      rawRows: previewRows,
      rowsLimit: 6,
    });

    expect(payload.rows.map((item) => item.key)).toEqual(["u1", "u2", "i1", "i2", "l1", "n1"]);
    expect(payload.rowsByAction).toEqual({ update: 2, insert: 2, locked: 1, unchanged: 1 });
  });
});
