import { describe, expect, it, vi } from "vitest";
import request from "supertest";

import { DEFAULT_ROLE, getPermissionTemplate } from "../../packages/domain/src/accountRoles.js";
import { toFileImportRow } from "../../src/components/dataImporter/dataImporterFileCommit.js";
import { buildV4App } from "../../server-v4/src/index.ts";
import { computeRawRowsHash } from "../../server-v4/src/modules/declarations/declarationsImportPreviewPayload.ts";
import { declarationsModule } from "../../server-v4/src/modules/declarations/declarations.module.ts";

const FILE_COMMIT_ROUTE = "/api/v4/declarations/imports/file-commit";
const TEST_CSRF_TOKEN = "test-csrf-token";

// Hàng đúng shape `mapRow` (src/lib/importer.js) + `ensureLicenseFields` mà importer tạo ra.
function createMappedImporterRow(overrides = {}) {
  return {
    date: "2026-02-14",
    raw_date: "14/02/2026",
    so_tk: "00000012345",
    so_tk_full: "000000123452",
    so_tk_suffix: "2",
    soToKhai: "000000123452",
    nhanh: "Chi nhanh A",
    ma_hq: "01PR",
    loai_hinh: "A11",
    loaiHinh: "A11",
    so_hoa_don: "HD-01",
    van_don: "VD-01",
    phuong_thuc_vc: "Đường biển",
    so_luong_kien: 4,
    gross: 120,
    so_luong: 10,
    phan_luong: "Xanh",
    muc_hang: 5,
    num_items: 5,
    mst: "01012345671",
    cong_ty: "Công ty A",
    customer: "Công ty A",
    nhan_vien: "Tran Thi Lan",
    team: "Blue Team",
    agency: "Agency B",
    dai_ly: "Agency B",
    licenses: 2,
    so_luong_gp: 2,
    licenseCodes: ["GP01", "ZN02"],
    licenseSourceCodes: ["GP01", "ZN02"],
    licenseExcludedCodes: [],
    co_line_count: 0,
    co: "",
    has_co: false,
    co_codes: [],
    ...overrides,
  };
}

describe("server-v4 declarations file import route", () => {
  it("commits importer-shaped rows for importUpload users through the shared ECUS pipeline", async () => {
    const runtime = createRuntimeStub([
      {
        declaration_id: "decl-existing",
        so_tk: "00000012345",
        so_tk_full: "12345",
        nhanh: "Chi nhanh A",
        date: "2026-02-14",
        mst: "01012345671",
        ma_loai_hinh: "A11",
        reviewed: false,
        nhan_vien: "",
        team: "",
        agency: "",
        licenses: 0,
        licenseCodes: [],
        licenseSourceCodes: [],
        licenseExcludedCodes: [],
      },
    ]);
    const app = createApp(runtime);
    const rows = [
      createMappedImporterRow(),
      createMappedImporterRow({
        date: "2026-02-21",
        raw_date: "21/02/2026",
        so_tk: "10712345678",
        so_tk_full: "107123456781",
        so_tk_suffix: "1",
        nhanh: "",
        loai_hinh: "B11",
        loaiHinh: "B11",
        muc_hang: 3,
        num_items: 3,
        mst: "0109999999",
        cong_ty: "Công ty B",
        nhan_vien: "Le Van New",
        team: "Green Team",
        agency: "Agency C",
        dai_ly: "Agency C",
        licenses: 1,
        so_luong_gp: 1,
        licenseCodes: ["GP77"],
        licenseSourceCodes: ["GP77", "EX01"],
        licenseExcludedCodes: ["EX01"],
        co_line_count: 2,
        co: "Có",
        has_co: true,
        co_codes: [],
      }),
    ].map(toFileImportRow);

    const response = await request(app)
      .post(FILE_COMMIT_ROUTE)
      .set(sessionHeaders("session-uploader"))
      .send({ rows, fileName: "imports.xlsx" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      ok: true,
      result: {
        fetched: 2,
        imported: 1,
        updated: 1,
        skipped: 0,
        reviewLocked: 0,
        deletedSkipped: 0,
        restored: 0,
        runAt: expect.any(String),
        actor: "uploader",
        reason: "file-import:imports.xlsx",
        updatesCount: 1,
        mstRegistration: { added: 0, failed: false },
        licenseReconcile: null,
        unknownTypeCodes: [],
        jobId: expect.stringMatching(/^file-import-job-/),
      },
    });
    expect(runtime.store.commitImportedDeclarations).toHaveBeenCalledTimes(1);

    const [{ entries, actor, reason }] = runtime.store.commitImportedDeclarations.mock.calls[0];
    expect(actor).toBe("uploader");
    expect(reason).toBe("file-import:imports.xlsx");

    const updateEntry = entries.find((entry) => entry.kind === "update");
    expect(updateEntry.key).toBe("00000012345_Chi nhanh A");
    expect(updateEntry.nextRecord).toMatchObject({
      so_tk: "00000012345",
      so_tk_full: "000000123452",
      so_tk_suffix: "2",
      nhanh: "Chi nhanh A",
      agency: "Agency B",
      dai_ly: "Agency B",
      nhan_vien: "Tran Thi Lan",
      team: "Blue Team",
      licenses: 2,
      licenseCodes: ["GP01", "ZN02"],
    });

    const insertEntry = entries.find((entry) => entry.kind === "insert");
    expect(insertEntry.key).toBe("10712345678_");
    expect(insertEntry.nextRecord).toMatchObject({
      so_tk: "10712345678",
      so_tk_full: "107123456781",
      so_tk_suffix: "1",
      nhanh: "",
      date: "2026-02-21",
      mst: "0109999999",
      cong_ty: "Công ty B",
      loai_hinh: "B11",
      num_items: 3,
      licenses: 1,
      licenseCodes: ["GP77"],
      licenseSourceCodes: ["GP77", "EX01"],
      licenseExcludedCodes: ["EX01"],
      agency: "Agency C",
      dai_ly: "Agency C",
      nhan_vien: "Le Van New",
      team: "Green Team",
      co: "Có",
      has_co: true,
      co_codes: [],
      co_line_count: 2,
      is_export: true,
    });

    const listResponse = await request(app).get("/api/v4/declarations");
    expect(listResponse.status).toBe(200);
    expect(listResponse.body.data.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ so_tk: "10712345678", mst: "0109999999", team: "Green Team" }),
        expect.objectContaining({ so_tk: "00000012345", agency: "Agency B", nhan_vien: "Tran Thi Lan" }),
      ]),
    );
  });

  it("wires persistence.mstAssignmentsStore into the file commit registration port", async () => {
    const runtime = createRuntimeStub([]);
    const mstAssignmentsStore = {
      registerDiscoveredTaxCodes: vi.fn(async () => ({ added: ["0999000012"], rows: [] })),
    };
    const app = createApp(runtime, createInMemoryJobStore(), { mstAssignmentsStore });
    const rows = [toFileImportRow(createMappedImporterRow({ mst: "0999000012" }))];

    const response = await request(app)
      .post(FILE_COMMIT_ROUTE)
      .set(sessionHeaders("session-uploader"))
      .send({ rows, fileName: "mst.xlsx" });

    expect(response.status).toBe(200);
    expect(response.body.result.mstRegistration).toEqual({ added: 1, failed: false });
    expect(mstAssignmentsStore.registerDiscoveredTaxCodes).toHaveBeenCalledWith({
      items: [{ mst: "0999000012", company: "Công ty A" }],
      actor: "uploader",
      source: "file",
      now: expect.any(String),
    });
  });

  it("accepts syncManage-only accounts and rejects accounts without importUpload or syncManage", async () => {
    const runtime = createRuntimeStub([]);
    const app = createApp(runtime);
    const rows = [toFileImportRow(createMappedImporterRow())];

    const forbidden = await request(app)
      .post(FILE_COMMIT_ROUTE)
      .set(sessionHeaders("session-staff"))
      .send({ rows });

    expect(forbidden.status).toBe(403);
    expect(forbidden.body).toEqual({
      ok: false,
      error: {
        code: "forbidden",
        message: expect.stringContaining("Bạn không có quyền import tờ khai từ file Excel"),
      },
    });
    expect(runtime.store.commitImportedDeclarations).not.toHaveBeenCalled();

    const unauthenticated = await request(app)
      .post(FILE_COMMIT_ROUTE)
      .set({ Cookie: `kpi_csrf=${TEST_CSRF_TOKEN}`, "X-CSRF-Token": TEST_CSRF_TOKEN })
      .send({ rows });

    expect(unauthenticated.status).toBe(401);
    expect(unauthenticated.body.error).toMatchObject({ code: "auth_required" });

    const syncManager = await request(app)
      .post(FILE_COMMIT_ROUTE)
      .set(sessionHeaders("session-syncer"))
      .send({ rows, reason: "manual-file" });

    expect(syncManager.status).toBe(200);
    expect(syncManager.body.result).toMatchObject({ imported: 1, actor: "syncer", reason: "manual-file" });
    expect(runtime.store.commitImportedDeclarations).toHaveBeenCalledTimes(1);
  });

  it("rejects malformed bodies with 400 before touching the store", async () => {
    const runtime = createRuntimeStub([]);
    const app = createApp(runtime);
    const oversized = Array.from({ length: 5001 }, () => ({ so_tk: "1" }));

    for (const body of [{}, { rows: [] }, { rows: "x" }, { rows: [1, 2] }, { rows: oversized }]) {
      const response = await request(app)
        .post(FILE_COMMIT_ROUTE)
        .set(sessionHeaders("session-uploader"))
        .send(body);

      expect(response.status).toBe(400);
      expect(response.body.error).toMatchObject({ code: "VALIDATION_FAILED" });
    }

    expect(runtime.store.commitImportedDeclarations).not.toHaveBeenCalled();
  });

  it("records a completed source:file job and accepts a matching previewHash", async () => {
    const runtime = createRuntimeStub([]);
    const jobStore = createInMemoryJobStore();
    const app = createApp(runtime, jobStore);
    const rows = [toFileImportRow(createMappedImporterRow())];

    const response = await request(app)
      .post(FILE_COMMIT_ROUTE)
      .set(sessionHeaders("session-uploader"))
      .send({ rows, fileName: "a.xlsx", previewHash: computeRawRowsHash(rows) });

    expect(response.status).toBe(200);
    const job = await jobStore.readJob(response.body.result.jobId);
    expect(job).toMatchObject({
      source: "file",
      status: "completed",
      fileName: "a.xlsx",
      rowCount: 1,
      ownerUsername: "uploader",
      result: { imported: 1 },
    });
    expect(job.finishedAt).toEqual(expect.any(String));
  });

  it("stores per-declaration update details in the job and serves them via GET /imports/jobs/:jobId", async () => {
    const existing = {
      declaration_id: "decl-existing",
      so_tk: "00000012345",
      so_tk_full: "000000123452",
      nhanh: "Chi nhanh A",
      date: "2026-02-14",
      mst: "01012345671",
      cong_ty: "Công ty Cũ",
      reviewed: false,
      nhan_vien: "",
      updated_at: "2026-02-01T00:00:00.000Z",
    };
    const runtime = createRuntimeStub([existing]);
    const jobStore = createInMemoryJobStore();
    const app = createApp(runtime, jobStore);

    const response = await request(app)
      .post(FILE_COMMIT_ROUTE)
      .set(sessionHeaders("session-uploader"))
      .send({ rows: [toFileImportRow(createMappedImporterRow())], fileName: "u.xlsx" });

    expect(response.status).toBe(200);
    expect(response.body.result).toMatchObject({ updated: 1, updatesCount: 1 });
    expect(response.body.result).not.toHaveProperty("updates");

    const detail = await request(app)
      .get(`/api/v4/declarations/imports/jobs/${response.body.result.jobId}`)
      .set(sessionHeaders("session-uploader"));
    expect(detail.status).toBe(200);
    expect(detail.body.job.result).toMatchObject({ updatesCount: 1, updatesTruncated: false });
    const [update] = detail.body.job.result.updates;
    expect(update).toMatchObject({ key: "00000012345_Chi nhanh A", reason: "source_changed", inBatch: false });
    expect(update.fields).toEqual(
      expect.arrayContaining([
        { field: "cong_ty", before: "Công ty Cũ", after: "Công ty A" },
        { field: "nhan_vien", before: "", after: "Tran Thi Lan" },
      ]),
    );
    const reportedFields = update.fields.map((f) => f.field);
    for (const hidden of ["updated_at", "source_row_number", "company_name", "id", "key"]) {
      expect(reportedFields).not.toContain(hidden);
    }

    const other = await request(app)
      .get(`/api/v4/declarations/imports/jobs/${response.body.result.jobId}`)
      .set(sessionHeaders("session-staff"));
    expect(other.status).toBe(403);
  });

  it("returns 409 preview_stale on hash mismatch without writing a job or committing", async () => {
    const runtime = createRuntimeStub([]);
    const jobStore = createInMemoryJobStore();
    const app = createApp(runtime, jobStore);
    const rows = [toFileImportRow(createMappedImporterRow())];

    const response = await request(app)
      .post(FILE_COMMIT_ROUTE)
      .set(sessionHeaders("session-uploader"))
      .send({ rows, previewHash: "0".repeat(32) });

    expect(response.status).toBe(409);
    expect(response.body.error).toMatchObject({ code: "preview_stale" });
    expect(runtime.store.commitImportedDeclarations).not.toHaveBeenCalled();
    expect(await jobStore.listJobs()).toEqual([]);

    const malformed = await request(app)
      .post(FILE_COMMIT_ROUTE)
      .set(sessionHeaders("session-uploader"))
      .send({ rows, previewHash: "xyz" });
    expect(malformed.status).toBe(400);
  });

  it("marks the job failed and rethrows when the commit fails", async () => {
    const runtime = createRuntimeStub([]);
    runtime.store.commitImportedDeclarations.mockRejectedValueOnce(new Error("db down"));
    const jobStore = createInMemoryJobStore();
    const app = createApp(runtime, jobStore);

    const response = await request(app)
      .post(FILE_COMMIT_ROUTE)
      .set(sessionHeaders("session-uploader"))
      .send({ rows: [toFileImportRow(createMappedImporterRow())] });

    expect(response.status).toBe(500);
    const [job] = await jobStore.listJobs();
    expect(job).toMatchObject({ source: "file", status: "failed", error: { message: "db down" } });
  });
});

function createApp(runtime, jobStore = createInMemoryJobStore(), { mstAssignmentsStore } = {}) {
  return buildV4App({
    modules: [declarationsModule],
    persistence: {
      mode: "postgres",
      sourceKind: "relational-store",
      declarationsReader: runtime.reader,
      declarationsStore: runtime.store,
      declarationsImportJobStore: jobStore,
      ...(mstAssignmentsStore ? { mstAssignmentsStore } : {}),
      authStore: createAuthStore([
        createAccount("uploader", { importUpload: true, syncManage: false }),
        createAccount("syncer", { importUpload: false, syncManage: true }),
        createAccount("staff", { importUpload: false, syncManage: false }),
      ]),
      dispose: async () => {},
    },
  });
}

function createRuntimeStub(seedRows) {
  const rows = seedRows.map((row) => clone(row));
  const rowKey = (row) => `${row.so_tk ?? ""}_${row.nhanh ?? row.branch ?? ""}`;

  return {
    reader: {
      getSourceKind: () => "relational-store",
      getHotPathKeys: () => [],
      getLegacyDbFile: () => null,
      readDeclarationRows: vi.fn(async () => rows.map((row) => clone(row))),
    },
    store: {
      readEcusSyncConfig: vi.fn(async () => null),
      commitImportedDeclarations: vi.fn(async (input) => {
        for (const entry of input.entries ?? []) {
          const index = rows.findIndex((row) => rowKey(row) === entry.key);
          if (index >= 0) {
            rows[index] = clone(entry.nextRecord);
          } else {
            rows.push(clone(entry.nextRecord));
          }
        }
      }),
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
  const sessions = new Map(
    accounts.map((account) => [
      `session-${account.username}`,
      {
        token: `session-${account.username}`,
        username: account.username,
        createdAt: Date.now(),
        expiresAt: Date.now() + 60_000,
      },
    ]),
  );

  return {
    async listAccounts() {
      return clone(accounts);
    },
    async saveAccounts() {},
    async readSession(token) {
      return clone(sessions.get(token) ?? null);
    },
    async createSession() {
      throw new Error("not used");
    },
    async deleteSession(token) {
      sessions.delete(token);
    },
    async deleteSessionsForUser() {},
  };
}

function createInMemoryJobStore() {
  const jobs = new Map();
  return {
    async writeJob(job) { jobs.set(job.id, clone(job)); },
    async readJob(id) { return jobs.get(id) ?? null; },
    async listJobs(limit = 50) { return [...jobs.values()].slice(0, limit); },
    async deleteJob(id) { jobs.delete(id); },
  };
}

function sessionHeaders(sessionToken) {
  return {
    Cookie: `kpi_session=${sessionToken}; kpi_csrf=${TEST_CSRF_TOKEN}`,
    "X-CSRF-Token": TEST_CSRF_TOKEN,
  };
}

function clone(value) {
  return value === null ? null : JSON.parse(JSON.stringify(value));
}

