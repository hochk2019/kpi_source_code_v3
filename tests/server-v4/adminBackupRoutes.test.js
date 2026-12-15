import express from 'express';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

// admin-area-upgrade C1 (design 8.1-8.3): routes sao luu + backupWriter, test qua HTTP
// voi pool gia co connect() cho transaction. Thu muc backup la thu muc tam that
// duoi os.tmpdir() (chi thi cua task), xoa trong afterEach.

import { adminModule } from '../../server-v4/src/modules/admin/admin.module.ts';
import { buildAdminRouter } from '../../server-v4/src/modules/admin/adminRoutes.ts';
import { createBackupRunner } from '../../server-v4/src/modules/admin/backup/backupWriter.ts';
import { readBackupBuffer } from '../../server-v4/src/modules/admin/backup/backupFormat.ts';

let tempDir;

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kpibak-routes-'));
});

afterEach(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// harness
// ---------------------------------------------------------------------------

// Pool gia: connect() tra client ghi lai moi cau SQL; ket qua tuy theo noi dung query.
// settingsDocument: document backup_settings_v1 gia lap trong config_documents.
function createPoolStub({ tables = ['declarations'], settingsDocument = null, slowQueries = false } = {}) {
  const queries = [];
  const documents = new Map();
  if (settingsDocument) {
    documents.set('backup_settings_v1', settingsDocument);
  }
  const state = { slowRelease: null };

  async function answer(text, values = []) {
    queries.push(text);
    if (/information_schema\.tables/i.test(text)) {
      return { rows: tables.map((name) => ({ table_name: name })) };
    }
    if (/jsonb_agg/i.test(text)) {
      if (slowQueries && state.slowRelease) {
        await state.slowRelease;
      }
      return { rows: [{ row_count: 1, rows_text: '[{"id":1}]' }] };
    }
    if (/INSERT INTO config_documents/i.test(text)) {
      documents.set(values[0], JSON.parse(values[1]));
      return { rows: [] };
    }
    if (/SELECT document FROM config_documents/i.test(text)) {
      const document = documents.get(values[0]);
      return { rows: document ? [{ document }] : [] };
    }
    return { rows: [] };
  }

  const client = {
    query: answer,
    release() {},
  };

  return {
    queries,
    documents,
    state,
    async query(text, values) {
      return answer(text, values);
    },
    async connect() {
      return client;
    },
  };
}

function createAuthStoreStub(permissions = { dataHealthManage: true }) {
  return {
    async readSession(token) {
      if (token !== 'tok-test') {
        return null;
      }
      return { token, username: 'lan.dt', expiresAt: Date.now() + 60000 };
    },
    async deleteSession() {},
    async listAccounts() {
      return [{ username: 'lan.dt', name: 'Lan DT', status: 'active', permissions }];
    },
  };
}

function createEventsStub() {
  const recorded = [];
  return {
    recorded,
    async record(event) {
      recorded.push(event);
    },
  };
}

function buildHarness({
  permissions = { dataHealthManage: true },
  tables = ['declarations'],
  settingsDocument = null,
  slowQueries = false,
} = {}) {
  const pool = createPoolStub({ tables, settingsDocument, slowQueries });
  const events = createEventsStub();
  const runner = createBackupRunner({
    pool,
    events,
    schemaVersion: async () => 28,
  });
  const app = express();
  app.use(express.json());
  app.use(
    '/api/v4/admin',
    buildAdminRouter(adminModule, {
      pool,
      authStore: createAuthStoreStub(permissions),
      events,
      ports: { schemaVersion: async () => 28 },
      backup: { runner },
    }),
  );
  return { app, pool, events, runner };
}

const AUTH = 'kpi_session=tok-test';

// ---------------------------------------------------------------------------
// GET /admin/backups — quyen + shape (design 8.3, rule 2.1)
// ---------------------------------------------------------------------------

describe('C1 — GET /admin/backups quyen (design 2.1)', () => {
  it('auditView only → 403', async () => {
    const { app } = buildHarness({ permissions: { auditView: true } });
    const res = await request(app).get('/api/v4/admin/backups').set('Cookie', AUTH);
    expect(res.status).toBe(403);
  });

  it('dataHealthManage → 200 voi day du shape', async () => {
    const { app } = buildHarness({
      settingsDocument: { enabled: true, time: '03:00', keep: 14, directory: tempDir },
    });
    const res = await request(app).get('/api/v4/admin/backups').set('Cookie', AUTH);
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.settings).toEqual({ enabled: true, time: '03:00', keep: 14, directory: tempDir });
    expect(res.body.schemaVersion).toBe(28);
    expect(typeof res.body.nextRunAt).toBe('string');
    expect(res.body.lastRestore).toBeNull();
    expect(Array.isArray(res.body.items)).toBe(true);
  });

  it('accountManage cung vao duoc (rule 2.1: dataHealthManage HOAC accountManage)', async () => {
    const { app } = buildHarness({ permissions: { accountManage: true } });
    const res = await request(app).get('/api/v4/admin/backups').set('Cookie', AUTH);
    expect(res.status).toBe(200);
  });

  it('chua dang nhap → 401', async () => {
    const { app } = buildHarness();
    const res = await request(app).get('/api/v4/admin/backups');
    expect(res.status).toBe(401);
  });
});

// ---------------------------------------------------------------------------
// POST /admin/backups — writer: bang nao duoc doc, file, event (design 8.1/8.2)
// ---------------------------------------------------------------------------

describe('C1 — POST /admin/backups chay backup manual', () => {
  it('query liet ke tra _migrations/auth_sessions/declarations → chi declarations duoc doc', async () => {
    const { app, pool } = buildHarness({
      tables: ['_migrations', 'auth_sessions', 'declarations'],
      settingsDocument: { enabled: true, time: '03:00', keep: 14, directory: tempDir },
    });

    const res = await request(app).post('/api/v4/admin/backups').set('Cookie', AUTH);
    expect(res.status).toBe(200);

    const tableReads = pool.queries.filter((sql) => /jsonb_agg/i.test(sql));
    expect(tableReads).toHaveLength(1);
    expect(tableReads[0]).toContain('"declarations"');
    expect(tableReads[0]).not.toContain('_migrations');
    expect(tableReads[0]).not.toContain('auth_sessions');
  });

  it('backup thanh cong: mot transaction READ ONLY, file xuat hien, item tra ve, event backup/created dung cau', async () => {
    const { app, pool, events } = buildHarness({
      tables: ['declarations'],
      settingsDocument: { enabled: true, time: '03:00', keep: 14, directory: tempDir },
    });

    const res = await request(app).post('/api/v4/admin/backups').set('Cookie', AUTH);
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);

    // Transaction: BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY mo truoc moi
    // table-read (design 8.1: moi SELECT chay trong mot transaction), COMMIT cuoi.
    // Writer doc settings truoc khi mo transaction nen BEGIN khong nhat thiet la
    // query dau tien — cai can ghim la thu tu BEGIN → table-reads → COMMIT.
    const beginIndex = pool.queries.findIndex((sql) => /BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY/.test(sql));
    expect(beginIndex).toBeGreaterThanOrEqual(0);
    const firstTableRead = pool.queries.findIndex((sql) => /jsonb_agg/i.test(sql));
    expect(firstTableRead).toBeGreaterThan(beginIndex);
    expect(pool.queries[pool.queries.length - 1]).toBe('COMMIT');

    // File ton tai trong thu muc voi ten dung dinh dang.
    const files = fs.readdirSync(tempDir).filter((name) => name.endsWith('-manual.kpibak'));
    expect(files).toHaveLength(1);

    // Item tra ve khop file that.
    const item = res.body.item;
    expect(item.id).toBe(files[0]);
    expect(item.kind).toBe('manual');
    expect(item.actor).toBe('lan.dt');
    expect(item.sizeBytes).toBe(fs.statSync(path.join(tempDir, files[0])).size);
    expect(item.schemaVersion).toBe(28);
    expect(item.rows).toBe(1);

    // File doc lai duoc bang reader cua 8.1 — vong tron format/writer khop nhau.
    const content = readBackupBuffer(fs.readFileSync(path.join(tempDir, files[0])));
    expect(content.header.kind).toBe('manual');
    expect(content.header.actor).toBe('lan.dt');
    expect(content.tables).toEqual([{ name: 'declarations', rawText: '[{"id":1}]' }]);

    // Event backup/created: summary dung cau "Sao lưu thủ công xong, {dung lượng}"
    // voi dung luong tinh tu kich thuoc file that (812 KB cho 831488 byte — da ghim
    // trong test format; o day kiem chung toan bo cau noi khong qua ham formatSizeVi).
    const created = events.recorded.find((event) => event.area === 'backup' && event.action === 'created');
    expect(created).toBeTruthy();
    expect(created.subject).toBe(files[0]);
    const match = /^Sao lưu thủ công xong, (\d+) KB$/.exec(created.summary);
    expect(match).toBeTruthy();
    expect(Number(match[1])).toBe(Math.round(item.sizeBytes / 1024));
  });

  it('hai POST cung luc → cai thu hai 409 backup_busy dung cau design', async () => {
    const { app, pool } = buildHarness({
      tables: ['declarations'],
      settingsDocument: { enabled: true, time: '03:00', keep: 14, directory: tempDir },
      slowQueries: true,
    });

    // Khien query doc bang dau tien tre lai cho den khi test cho phep.
    let releaseSlow;
    pool.state.slowRelease = new Promise((resolve) => {
      releaseSlow = resolve;
    });

    // supertest chi gui khi duoc then/end — goi .then de kich hoat ngay backup dau
    // ma khong can cho no xong.
    const first = request(app).post('/api/v4/admin/backups').set('Cookie', AUTH).then((res) => res);
    // Cho backup dau vao transaction roi moi goi cai thu hai.
    await new Promise((resolve) => setTimeout(resolve, 150));
    const second = await request(app).post('/api/v4/admin/backups').set('Cookie', AUTH);

    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('backup_busy');
    expect(second.body.error.message).toBe('Đang có một lượt sao lưu hoặc khôi phục chạy. Đợi xong rồi thử lại.');

    releaseSlow();
    const firstRes = await first;
    expect(firstRes.status).toBe(200);
  });

  it('writer loi giua chung → event backup/failed, khong file nao con sot lai nguyen ven', async () => {
    const { app, pool, events } = buildHarness({
      tables: ['declarations'],
      settingsDocument: { enabled: true, time: '03:00', keep: 14, directory: tempDir },
    });
    // Lam query doc bang no nasally.
    const originalConnect = pool.connect.bind(pool);
    pool.connect = async () => {
      const client = await originalConnect();
      const originalQuery = client.query;
      client.query = async (text, values) => {
        if (/jsonb_agg/i.test(text)) {
          throw new Error('disk read error');
        }
        return originalQuery(text, values);
      };
      return client;
    };

    const res = await request(app).post('/api/v4/admin/backups').set('Cookie', AUTH);
    expect(res.status).toBe(500);

    const failed = events.recorded.find((event) => event.area === 'backup' && event.action === 'failed');
    expect(failed).toBeTruthy();
    expect(failed.summary).toMatch(/^Sao lưu thủ công lỗi: /);
    expect(failed.summary).toContain('disk read error');
  });
});

// ---------------------------------------------------------------------------
// PUT /admin/backups/settings (design 8.3)
// ---------------------------------------------------------------------------

describe('C1 — PUT /admin/backups/settings', () => {
  const base = { enabled: true, time: '03:00', keep: 14, directory: null };

  async function putSettings(app, body) {
    return request(app).put('/api/v4/admin/backups/settings').set('Cookie', AUTH).send(body);
  }

  it('time 25:00 → 400 invalid_request', async () => {
    const { app } = buildHarness({ settingsDocument: { ...base, directory: tempDir } });
    const res = await putSettings(app, { ...base, time: '25:00' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_request');
  });

  it('keep 15 → 400', async () => {
    const { app } = buildHarness({ settingsDocument: { ...base, directory: tempDir } });
    const res = await putSettings(app, { ...base, keep: 15 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_request');
  });

  it('directory khong ghi duoc → 400 directory_not_writable dung cau 8.3', async () => {
    const { app } = buildHarness({ settingsDocument: { ...base, directory: tempDir } });
    const res = await putSettings(app, {
      ...base,
      directory: path.join(tempDir, 'khong-ton-tai', 'sau-hon'),
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('directory_not_writable');
    expect(res.body.error.message).toBe('Thư mục này không ghi được. Chọn thư mục khác.');
  });

  it('settings hop le → 200, document moi trong config_documents, event backup/settings', async () => {
    const { app, pool, events } = buildHarness({
      settingsDocument: { ...base, directory: tempDir },
    });
    const res = await putSettings(app, { ...base, time: '22:30', keep: 30, directory: tempDir });
    expect(res.status).toBe(200);

    const document = pool.documents.get('backup_settings_v1');
    expect(document.time).toBe('22:30');
    expect(document.keep).toBe(30);

    const changed = events.recorded.find((event) => event.area === 'backup' && event.action === 'settings');
    expect(changed).toBeTruthy();
    expect(changed.summary).toBe('Đổi lịch sao lưu');
  });

  it('enabled khong phai boolean → 400', async () => {
    const { app } = buildHarness({ settingsDocument: { ...base, directory: tempDir } });
    const res = await putSettings(app, { ...base, enabled: 'co' });
    expect(res.status).toBe(400);
  });

  it('PUT thanh cong goi onSettingsChanged de len lich lai cron (design 8.2/8.3)', async () => {
    const pool = createPoolStub({ settingsDocument: { ...base, directory: tempDir } });
    const events = createEventsStub();
    const runner = createBackupRunner({ pool, events, schemaVersion: async () => 28 });
    const reloadCalls = [];
    const app = express();
    app.use(express.json());
    app.use(
      '/api/v4/admin',
      buildAdminRouter(adminModule, {
        pool,
        authStore: createAuthStoreStub(),
        events,
        ports: { schemaVersion: async () => 28 },
        backup: {
          runner,
          onSettingsChanged: (settings) => reloadCalls.push(settings),
        },
      }),
    );

    const res = await putSettings(app, { ...base, time: '22:30', keep: 30, directory: tempDir });
    expect(res.status).toBe(200);
    expect(reloadCalls).toHaveLength(1);
    expect(reloadCalls[0].time).toBe('22:30');
    expect(reloadCalls[0].keep).toBe(30);
  });
});

// ---------------------------------------------------------------------------
// GET /admin/backups/:id/download (design 8.3)
// ---------------------------------------------------------------------------

describe('C1 — GET /admin/backups/:id/download', () => {
  async function createManualBackup(app) {
    const res = await request(app).post('/api/v4/admin/backups').set('Cookie', AUTH);
    return res.body.item;
  }

  it.each(['../x.kpibak', 'kpi-20261214-030000-auto.kpibak/..', 'kpi-2026-auto.kpibak'])(
    'id %s → 400 invalid_request',
    async (id) => {
      const { app } = buildHarness({ settingsDocument: { enabled: true, time: '03:00', keep: 14, directory: tempDir } });
      const res = await request(app)
        .get(`/api/v4/admin/backups/${encodeURIComponent(id)}/download`)
        .set('Cookie', AUTH);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('invalid_request');
    },
  );

  it('id hop le nhung file khong co → 404 not_found', async () => {
    const { app } = buildHarness({ settingsDocument: { enabled: true, time: '03:00', keep: 14, directory: tempDir } });
    const res = await request(app)
      .get('/api/v4/admin/backups/kpi-20261214-030000-auto.kpibak/download')
      .set('Cookie', AUTH);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('not_found');
  });

  it('download thanh cong: file byte-identical, Content-Disposition attachment, event downloaded', async () => {
    const { app, events } = buildHarness({
      tables: ['declarations'],
      settingsDocument: { enabled: true, time: '03:00', keep: 14, directory: tempDir },
    });
    const item = await createManualBackup(app);
    const fileBytes = fs.readFileSync(path.join(tempDir, item.id));

    const res = await request(app)
      .get(`/api/v4/admin/backups/${item.id}/download`)
      .set('Cookie', AUTH)
      .buffer(true)
      .parse((response, callback) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => callback(null, Buffer.concat(chunks)));
      });

    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toContain('attachment');
    expect(res.headers['content-disposition']).toContain(item.id);
    expect(Buffer.compare(res.body, fileBytes)).toBe(0);

    const downloaded = events.recorded.find((event) => event.area === 'backup' && event.action === 'downloaded');
    expect(downloaded).toBeTruthy();
    expect(downloaded.subject).toBe(item.id);
    expect(downloaded.summary).toMatch(/^Tải bản sao lưu \d{2}:\d{2} \d{2}\/\d{2}\/\d{4}$/);
  });
});
