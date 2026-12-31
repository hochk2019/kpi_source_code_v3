import { describe, expect, it, vi } from "vitest";
import fc from "fast-check";
import request from "supertest";
import * as XLSX from "xlsx";

import { DEFAULT_ROLE, getPermissionTemplate } from "../../packages/domain/src/accountRoles.js";
import { toFileImportRow } from "../../src/components/dataImporter/dataImporterFileCommit.js";
import { parseDataImporterWorkbookSync } from "../../src/components/dataImporter/dataImporterWorkbookParser.js";
import { mapSheetRows } from "../../src/components/importWorkspace/importWizard/excelImportParsing.ts";
import { toFileImportPayloadRow } from "../../src/components/importWorkspace/importWorkspaceApi.ts";
import { getItem, updateCachedItem } from "../../src/lib/storageClient.js";
import { buildV4App } from "../../server-v4/src/index.ts";
import { computeRawRowsHash } from "../../server-v4/src/modules/declarations/declarationsImportPreviewPayload.ts";
import { mapImportedDeclaration } from "../../server-v4/src/modules/declarations/declarationsImportService.ts";
import { declarationsModule } from "../../server-v4/src/modules/declarations/declarations.module.ts";

const PREVIEW_ROUTE = "/api/v4/declarations/imports/file-preview";
const COMMIT_ROUTE = "/api/v4/declarations/imports/file-commit";
const TEST_CSRF_TOKEN = "test-csrf-token";

function mappedRow(overrides = {}) {
  return {
    date: "2026-02-14",
    raw_date: "14/02/2026",
    so_tk: "00000012345", phan_luong: "Xanh",
    so_tk_full: "000000123452",
    so_tk_suffix: "2",
    soToKhai: "000000123452",
    nhanh: "Chi nhanh A",
    ma_hq: "01PR",
    loai_hinh: "A11",
    loaiHinh: "A11",
    mst: "01012345671",
    cong_ty: "Công ty A",
    customer: "Công ty A",
    nhan_vien: "Tran Thi Lan",
    team: "Blue Team",
    licenses: 0,
    licenseCodes: [],
    licenseSourceCodes: [],
    licenseExcludedCodes: [],
    ...overrides,
  };
}

describe("server-v4 declarations file-preview route", () => {
  it("đọc ô Đại lý trong Excel rồi để máy chủ xác định bên thuê theo vai trò có hiệu lực", async () => {
    const mst = "0999000016";
    const key = "hq_agencies_v1";
    const previous = getItem(key);
    updateCachedItem(key, [{ mst, agent: "FCL", company: "Công ty theo hồ sơ" }]);
    const sheet = XLSX.utils.aoa_to_sheet([
      ["Số tờ khai", "Ngày đăng ký", "MST", "Công ty", "Đại lý HQ", "Phân luồng"],
      ["105123456710", "20/12/2026", mst, "Công ty trong file", "", "Xanh"],
      ["105123456720", "29/12/2026", mst, "Công ty trong file", "", "Xanh"],
      ["105123456730", "29/12/2026", mst, "Công ty trong file", "JNB", "Xanh"],
      ["105123456740", "29/12/2026", mst, "Công ty trong file", "FCL", "Xanh"],
      ["105123456750", "29/12/2026", mst, "Công ty trong file", "G&B", "Xanh"],
    ]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sheet, "ToKhai");
    const buffer = XLSX.write(workbook, { type: "array", bookType: "xlsx" });
    try {
      const parsed = parseDataImporterWorkbookSync(new Uint8Array(buffer), { xlsx: XLSX });
      const rows = mapSheetRows(parsed.rows, { autoAssignStaff: false }).map(toFileImportPayloadRow);
      expect(rows.map(r => r.agency)).toEqual(["", "", "JNB", "FCL", "G&B"]);
      expect(rows[0].cong_ty).toBe("Công ty theo hồ sơ");
      const runtime = createRuntimeStub([]);
      const jnb = { taxCode: "0107332632", name: "JNB" };
      const fcl = { taxCode: "0110161401", name: "FCL" };
      runtime.store.readPayerRoles = vi.fn(async () => [
        { mst, day: "2026-12-28", source: "role", revision: "1", opens: true, direct: true, candidates: [jnb, fcl] },
        { mst, day: "2026-12-01", source: "legacy", revision: "legacy", opens: true, direct: false, candidates: [fcl] },
      ]);
      const app = createApp(runtime);
      const preview = await request(app).post(PREVIEW_ROUTE).set(sessionHeaders("session-uploader")).send({ rows });
      expect(preview.status).toBe(200);
      const expected = [["agency", "FCL"], ["pending", ""], ["agency", "JNB"], ["agency", "FCL"], ["pending", ""]];
      const byNumber = (a, b) => a.so_tk.localeCompare(b.so_tk);
      expect(preview.body.preview.rows.sort(byNumber).map(r => [r.payerState, r.agency])).toEqual(expected);
      const commit = await request(app).post(COMMIT_ROUTE).set(sessionHeaders("session-uploader"))
        .send({ rows, previewHash: preview.body.preview.previewHash });
      expect(commit.status).toBe(200);
      const recorded = runtime.store.commitImportedDeclarations.mock.calls[0][0].entries.map(e => e.nextRecord).sort(byNumber);
      expect(recorded.map(r => [r.payerState, r.agency_text])).toEqual(expected);
      expect(recorded[1].payerDecision.rawAgency).toBe("");
      expect(recorded[4].payerDecision.rawAgency).toBe("G&B");
    } finally {
      updateCachedItem(key, previous);
    }
  });

  it("returns an E4 preview with source 'file' and never writes to the store", async () => {
    const runtime = createRuntimeStub([]);
    const app = createApp(runtime);
    const rows = [
      toFileImportRow(mappedRow()),
      toFileImportRow(mappedRow({ so_tk: "10712345678", so_tk_full: "107123456781", nhanh: "", mst: "0109999999" })),
    ];

    const response = await request(app)
      .post(PREVIEW_ROUTE)
      .set(sessionHeaders("session-uploader"))
      .send({ rows, fileName: "a.xlsx", rowsLimit: 1 });

    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
    expect(response.body.preview).toMatchObject({
      source: "file",
      fetched: 2,
      limited: false,
      rowsTruncated: true,
      issuesTruncated: false,
      summary: { received: 2, toInsert: 2, toUpdate: 0, invalid: 0 },
      range: expect.any(Object),
      previewHash: computeRawRowsHash(rows),
    });
    expect(response.body.preview.rows).toHaveLength(1);
    expect(response.body.preview.rows[0].action).toBe("insert");
    expect(runtime.store.commitImportedDeclarations).not.toHaveBeenCalled();
  });

  it("uses source_row_number as issues[].rowNumber", async () => {
    const app = createApp(createRuntimeStub([]));
    const rows = [toFileImportRow(mappedRow()), { so_tk: "", source_row_number: 42 }];

    const response = await request(app)
      .post(PREVIEW_ROUTE)
      .set(sessionHeaders("session-uploader"))
      .send({ rows });

    expect(response.status).toBe(200);
    expect(response.body.preview.summary.invalid).toBe(1);
    expect(response.body.preview.issues[0]).toMatchObject({ rowNumber: 42 });
  });

  it("returns a previewHash equal to the hash file-commit verifies", async () => {
    const runtime = createRuntimeStub([]);
    const app = createApp(runtime);
    const rows = [toFileImportRow(mappedRow())];

    const preview = await request(app).post(PREVIEW_ROUTE).set(sessionHeaders("session-uploader")).send({ rows });
    const commit = await request(app)
      .post(COMMIT_ROUTE)
      .set(sessionHeaders("session-uploader"))
      .send({ rows, previewHash: preview.body.preview.previewHash });

    expect(commit.status).toBe(200);
    expect(commit.body.result.imported).toBe(preview.body.preview.summary.toInsert);
  });

  it("rejects missing permission (403), anonymous (401) and invalid bodies (400)", async () => {
    const runtime = createRuntimeStub([]);
    const app = createApp(runtime);
    const rows = [toFileImportRow(mappedRow())];

    const forbidden = await request(app).post(PREVIEW_ROUTE).set(sessionHeaders("session-staff")).send({ rows });
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error).toMatchObject({ code: "forbidden" });

    const anonymous = await request(app)
      .post(PREVIEW_ROUTE)
      .set({ Cookie: `kpi_csrf=${TEST_CSRF_TOKEN}`, "X-CSRF-Token": TEST_CSRF_TOKEN })
      .send({ rows });
    expect(anonymous.status).toBe(401);

    const oversized = Array.from({ length: 5001 }, () => ({ so_tk: "1" }));
    for (const body of [{ rows: [] }, { rows: oversized }, { rows, rowsLimit: 0 }]) {
      const response = await request(app).post(PREVIEW_ROUTE).set(sessionHeaders("session-uploader")).send(body);
      expect(response.status).toBe(400);
    }
    expect(runtime.store.commitImportedDeclarations).not.toHaveBeenCalled();
  });
});

describe("file-preview: ô ngày dạng số serial Excel (cng-q2t)", () => {
  it("file xlsx có ô 46208 không định dạng: gửi ngày 2026-07-05, bước Kiểm tra cảnh báo, không lỗi ngày", async () => {
    const sheet = XLSX.utils.aoa_to_sheet([
      ["Số tờ khai", "Ngày đăng ký", "MST", "Phân luồng"],
      ["105123456780", 46208, "0101234567", "Xanh"],
      ["105123456781", 73051, "0101234567", "Xanh"],
    ]);
    expect(sheet.B2).toMatchObject({ t: "n", v: 46208 });
    expect(sheet.B2.z).toBeUndefined();
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sheet, "ToKhai");
    const buffer = XLSX.write(workbook, { type: "array", bookType: "xlsx" });

    const parsed = parseDataImporterWorkbookSync(new Uint8Array(buffer), { xlsx: XLSX });
    expect(parsed.rows[0]["Ngày đăng ký"]).toBe("46208");
    const rows = mapSheetRows(parsed.rows, { autoAssignStaff: false }).map(toFileImportPayloadRow);
    expect(rows[0]).toMatchObject({ so_tk: "105123456780", date: "2026-07-05", raw_date: "46208", source_row_number: 2 });
    expect(rows[1]).toMatchObject({ so_tk: "105123456781", date: "", source_row_number: 3 });

    const app = createApp(createRuntimeStub([]));
    const response = await request(app)
      .post(PREVIEW_ROUTE)
      .set(sessionHeaders("session-uploader"))
      .send({ rows, fileName: "serial.xlsx" });

    expect(response.status).toBe(200);
    const { summary, issues, rows: previewRows } = response.body.preview;
    expect(summary).toMatchObject({ received: 2, toInsert: 1, invalid: 1, warnings: 1 });
    expect(previewRows.map((row) => row.date)).toEqual(["2026-07-05"]);
    expect(issues.filter((issue) => issue.rowNumber === 2)).toEqual([
      { rowNumber: 2, code: "date_serial_converted", severity: "warning", message: "Ô ngày dạng số 46208 đã được hiểu là 05/07/2026." },
    ]);
    expect(issues.filter((issue) => issue.code === "invalid_date").map((issue) => issue.rowNumber)).toEqual([3]);
  });
});

describe("server-v4 file-preview vs file-commit consistency property", () => {
  /**
   * Property 3 (phần preview–commit): số liệu preview khớp kết quả commit trên cùng store.
   * **Validates: Requirements 2.1, 4.4, 4.7**
   */
  it("commit imported/updated/reviewLocked/skipped match preview summary", async () => {
    const runtime = createRuntimeStub([]);
    const app = createApp(runtime);
    const rowArb = fc.record({
      kind: fc.constantFrom("valid", "valid", "valid", "no_so_tk", "no_date", "garbage"),
      id: fc.integer({ min: 0, max: 5 }),
      variant: fc.constantFrom("a", "b"),
    });
    const existingArb = fc.record({
      id: fc.integer({ min: 0, max: 5 }),
      reviewed: fc.boolean(),
      variant: fc.constantFrom("a", "b"),
    });
    const base = (id, variant) => ({
      so_tk: `1051234560${id}`, phan_luong: "Xanh",
      nhanh: "1",
      date: "2026-05-08",
      mst: "0100000001",
      ten_dn: `Cong ty ${variant}`,
    });
    const toRaw = (r) => {
      const row = base(r.id, r.variant);
      if (r.kind === "no_so_tk") return { ...row, so_tk: "" };
      if (r.kind === "no_date") return { ...row, date: "bad" };
      if (r.kind === "garbage") return { junk: true };
      return row;
    };

    await fc.assert(
      fc.asyncProperty(
        fc.array(rowArb, { minLength: 1, maxLength: 15 }),
        fc.array(existingArb, { maxLength: 6 }),
        async (rows, seeds) => {
          const existing = seeds
            .map((seed) => ({ ...mapImportedDeclaration(base(seed.id, seed.variant)), reviewed: seed.reviewed }))
            .filter((row, i, all) => all.findIndex((other) => other.key === row.key) === i);
          runtime.reader.readDeclarationRows.mockImplementation(async () => JSON.parse(JSON.stringify(existing)));
          runtime.store.commitImportedDeclarations.mockClear();
          const rawRows = rows.map(toRaw);

          const preview = await request(app).post(PREVIEW_ROUTE).set(sessionHeaders("session-uploader")).send({ rows: rawRows });
          expect(preview.status).toBe(200);
          const { summary, issues } = preview.body.preview;
          expect(runtime.store.commitImportedDeclarations).not.toHaveBeenCalled();
          expect(summary.received).toBe(
            summary.toInsert + summary.toUpdate + summary.unchanged + summary.reviewLocked + summary.invalid + summary.filteredByTaxCode,
          );
          expect(issues.filter((issue) => issue.severity === "error").length).toBe(summary.invalid);

          const commit = await request(app)
            .post(COMMIT_ROUTE)
            .set(sessionHeaders("session-uploader"))
            .send({ rows: rawRows, previewHash: preview.body.preview.previewHash });
          expect(commit.status).toBe(200);
          const result = commit.body.result;
          expect(result.imported).toBe(summary.toInsert);
          expect(result.updated).toBe(summary.toUpdate);
          expect(result.reviewLocked).toBe(summary.reviewLocked);
          expect(result.skipped).toBe(summary.unchanged + summary.invalid + summary.filteredByTaxCode);
        },
      ),
      { numRuns: 200 },
    );
  }, 120_000);
});
function createApp(runtime) {
  return buildV4App({
    modules: [declarationsModule],
    persistence: {
      mode: "postgres",
      sourceKind: "relational-store",
      declarationsReader: runtime.reader,
      declarationsStore: runtime.store,
      authStore: createAuthStore([
        createAccount("uploader", { importUpload: true, syncManage: false }),
        createAccount("staff", { importUpload: false, syncManage: false }),
      ]),
      dispose: async () => {},
    },
  });
}

function createRuntimeStub(seedRows) {
  const rows = seedRows.map((row) => JSON.parse(JSON.stringify(row)));
  return {
    reader: {
      getSourceKind: () => "relational-store",
      getHotPathKeys: () => [],
      getLegacyDbFile: () => null,
      readDeclarationRows: vi.fn(async () => rows.map((row) => JSON.parse(JSON.stringify(row)))),
    },
    store: {
      readEcusSyncConfig: vi.fn(async () => null),
      commitImportedDeclarations: vi.fn(async () => {}),
    },
  };
}

function createAccount(username, permissionOverrides) {
  return {
    username,
    passwordHash: "unused-for-route-tests",
    role: DEFAULT_ROLE,
    name: username,
    permissions: { ...getPermissionTemplate(DEFAULT_ROLE), ...permissionOverrides },
    memberId: null,
    memberName: null,
    teamId: null,
    teamName: null,
    updatedAt: "2026-03-14T00:00:00.000Z",
  };
}

function createAuthStore(accounts) {
  const createdAt = Date.now();
  // Keep the simulated session valid for the full 120-second property test.
  const expiresAt = createdAt + 5 * 60_000;
  const sessions = new Map(
    accounts.map((account) => [
      `session-${account.username}`,
      { token: `session-${account.username}`, username: account.username, createdAt, expiresAt },
    ]),
  );
  return {
    async listAccounts() { return JSON.parse(JSON.stringify(accounts)); },
    async saveAccounts() {},
    async readSession(token) { return sessions.get(token) ?? null; },
    async createSession() { throw new Error("not used"); },
    async deleteSession(token) { sessions.delete(token); },
    async deleteSessionsForUser() {},
  };
}

function sessionHeaders(sessionToken) {
  return {
    Cookie: `kpi_session=${sessionToken}; kpi_csrf=${TEST_CSRF_TOKEN}`,
    "X-CSRF-Token": TEST_CSRF_TOKEN,
  };
}
