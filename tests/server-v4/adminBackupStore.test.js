import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// admin-area-upgrade C1 (design 8.1/8.2): backupStore — thu muc, list, prune, settings.
// Test dung thu muc tam duoi os.tmpdir(), xoa trong afterEach (chi thi cua task).

import {
  DEFAULT_BACKUP_SETTINGS,
  isValidBackupTime,
  isValidKeepCount,
  listBackupItems,
  probeDirectoryWritable,
  pruneBackups,
  readBackupSettings,
  resolveBackupDirectory,
  writeBackupSettings,
} from '../../server-v4/src/modules/admin/backup/backupStore.ts';
import { writeBackupBuffer } from '../../server-v4/src/modules/admin/backup/backupFormat.ts';

let tempDir;

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kpibak-test-'));
});

afterEach(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

function writeFile(id, { kind = 'auto', actor = 'admin', schemaVersion = 28, tables = [{ name: 't', rawText: '[]', rowCount: 0 }] } = {}) {
  const buffer = writeBackupBuffer({
    createdAt: '2026-12-15T02:30:00.000Z',
    kind,
    actor,
    schemaVersion,
    tables,
  });
  fs.writeFileSync(path.join(tempDir, id), buffer);
}

function idFor(kind, yyyymmdd, hhmmss) {
  return `kpi-${yyyymmdd}-${hhmmss}-${kind}.kpibak`;
}

describe('C1 — prune (design 8.2)', () => {
  it('16 auto, 2 manual, 7 prerestore, keep 14 → con 14 auto moi nhat, 2 manual, 5 prerestore', () => {
    // 16 auto tu ngay 01..16 thang 12, 2 manual, 7 prerestore.
    for (let day = 1; day <= 16; day += 1) {
      const dd = String(day).padStart(2, '0');
      writeFile(idFor('auto', `202612${dd}`, '030000'), { kind: 'auto' });
    }
    writeFile(idFor('manual', '20261210', '100000'), { kind: 'manual' });
    writeFile(idFor('manual', '20261211', '100000'), { kind: 'manual' });
    for (let day = 1; day <= 7; day += 1) {
      const dd = String(day).padStart(2, '0');
      writeFile(idFor('prerestore', `202612${dd}`, '120000'), { kind: 'prerestore' });
    }

    const result = pruneBackups(tempDir, 14);

    const remaining = fs.readdirSync(tempDir).sort();
    const autos = remaining.filter((name) => name.includes('-auto.'));
    const manuals = remaining.filter((name) => name.includes('-manual.'));
    const prerestores = remaining.filter((name) => name.includes('-prerestore.'));

    expect(autos).toHaveLength(14);
    expect(manuals).toHaveLength(2); // manual khong bao gio bi xoa
    expect(prerestores).toHaveLength(5);

    // 14 auto con lai phai la 14 file MOI NHAT (ngay 03..16), ngay 01/02 bi xoa.
    expect(autos.some((name) => name.includes('20261201'))).toBe(false);
    expect(autos.some((name) => name.includes('20261202'))).toBe(false);
    expect(autos.some((name) => name.includes('20261203'))).toBe(true);
    expect(autos.some((name) => name.includes('20261216'))).toBe(true);

    // 5 prerestore con lai la 5 file moi nhat (ngay 03..07).
    expect(prerestores.some((name) => name.includes('20261201'))).toBe(false);
    expect(prerestores.some((name) => name.includes('20261207'))).toBe(true);

    // Ham tra ve danh sach id da xoa de ghi log/event neu can.
    expect(result.deleted).toContain(idFor('auto', '20261201', '030000'));
    expect(result.deleted).toContain(idFor('auto', '20261202', '030000'));
    expect(result.deleted).toContain(idFor('prerestore', '20261201', '120000'));
    expect(result.deleted).toContain(idFor('prerestore', '20261202', '120000'));
    expect(result.deleted).toHaveLength(4);
  });

  it('upgrade giu 3 file moi nhat, upload khong bao gio bi xoa', () => {
    for (let day = 1; day <= 5; day += 1) {
      const dd = String(day).padStart(2, '0');
      writeFile(idFor('upgrade', `202612${dd}`, '000010'), { kind: 'upgrade' });
    }
    for (let day = 1; day <= 3; day += 1) {
      const dd = String(day).padStart(2, '0');
      writeFile(idFor('upload', `202612${dd}`, '000020'), { kind: 'upload' });
    }

    pruneBackups(tempDir, 14);

    const remaining = fs.readdirSync(tempDir);
    expect(remaining.filter((name) => name.includes('-upgrade.'))).toHaveLength(3);
    expect(remaining.filter((name) => name.includes('-upload.'))).toHaveLength(3);
  });

  it('thu muc trong hoac khong co gi thua → khong xoa gi', () => {
    expect(pruneBackups(tempDir, 14).deleted).toEqual([]);
    writeFile(idFor('auto', '20261214', '030000'));
    expect(pruneBackups(tempDir, 14).deleted).toEqual([]);
  });
});

describe('C1 — validators cua settings (design 8.3)', () => {
  it('time 25:00 khong hop le; 03:00, 23:59, 00:00 hop le', () => {
    expect(isValidBackupTime('25:00')).toBe(false);
    expect(isValidBackupTime('3:00')).toBe(false);
    expect(isValidBackupTime('03:60')).toBe(false);
    expect(isValidBackupTime('03:00')).toBe(true);
    expect(isValidBackupTime('23:59')).toBe(true);
    expect(isValidBackupTime('00:00')).toBe(true);
  });

  it('keep chi nhan 7/14/30/60 — 15 khong hop le', () => {
    expect(isValidKeepCount(15)).toBe(false);
    for (const keep of [7, 14, 30, 60]) {
      expect(isValidKeepCount(keep)).toBe(true);
    }
  });
});

describe('C1 — thu muc (design 8.1)', () => {
  it('resolveBackupDirectory: settings.directory thang env, env thang cwd mac dinh', () => {
    expect(resolveBackupDirectory({ directory: 'D:/a' }, {}, '/cwd')).toBe('D:/a');
    expect(resolveBackupDirectory({ directory: null }, { KPI_BACKUP_DIR: 'E:/b' }, '/cwd')).toBe('E:/b');
    expect(resolveBackupDirectory({ directory: null }, {}, '/cwd')).toBe(path.join('/cwd', 'data', 'backups-v4'));
    expect(resolveBackupDirectory({ directory: '  ' }, {}, '/cwd')).toBe(path.join('/cwd', 'data', 'backups-v4'));
  });

  it('probeDirectoryWritable: thu muc binh thuong ghi duoc; duong dan khong ton tai sau thi khong', async () => {
    expect(await probeDirectoryWritable(tempDir)).toBe(true);
    expect(await probeDirectoryWritable(path.join(tempDir, 'khong-co', 'sau-hon'))).toBe(false);
  });
});

describe('C1 — listBackupItems (design 8.3)', () => {
  it('item hop le doc header: rows = tong cac bang, restorable theo schema version', () => {
    writeFile(idFor('manual', '20261214', '101112'), {
      kind: 'manual',
      actor: 'lan.dt',
      schemaVersion: 28,
      tables: [
        { name: 'a', rawText: '[{"x":1},{"x":2}]', rowCount: 2 },
        { name: 'b', rawText: '[{"y":1}]', rowCount: 1 },
      ],
    });

    const items = listBackupItems(tempDir, 28);
    expect(items).toHaveLength(1);
    const item = items[0];
    expect(item.id).toBe(idFor('manual', '20261214', '101112'));
    expect(item.kind).toBe('manual');
    expect(item.actor).toBe('lan.dt');
    expect(item.rows).toBe(3);
    expect(item.schemaVersion).toBe(28);
    expect(item.restorable).toBe(true);
    expect(item.sizeBytes).toBeGreaterThan(0);
    expect(item.createdAt).toBe('2026-12-15T02:30:00.000Z');

    // schema version chay khac → khong restorable.
    expect(listBackupItems(tempDir, 29)[0].restorable).toBe(false);
  });

  it('moi nhat dung dau; file hong van hien voi restorable false, rows null', () => {
    writeFile(idFor('auto', '20261213', '030000'), { kind: 'auto' });
    writeFile(idFor('auto', '20261214', '030000'), { kind: 'auto' });
    // File hong: ten hop le nhung noi dung khong phai gzip.
    fs.writeFileSync(path.join(tempDir, idFor('manual', '20261215', '090000')), Buffer.from('rac'));

    const items = listBackupItems(tempDir, 28);
    expect(items).toHaveLength(3);
    expect(items[0].id).toBe(idFor('manual', '20261215', '090000')); // moi nhat dau tien
    expect(items[0].restorable).toBe(false);
    expect(items[0].rows).toBeNull();
    expect(items[0].schemaVersion).toBeNull();
    expect(items[0].kind).toBe('manual'); // kind lay tu ten file du header hong
    expect(items[2].id).toBe(idFor('auto', '20261213', '030000'));
  });

  it('file ten khong hop le bi bo qua khoi danh sach', () => {
    writeFile(idFor('auto', '20261214', '030000'));
    fs.writeFileSync(path.join(tempDir, 'ghi-chu.txt'), 'x');
    fs.writeFileSync(path.join(tempDir, 'kpi-2026-auto.kpibak'), 'x');
    expect(listBackupItems(tempDir, 28)).toHaveLength(1);
  });
});

describe('C1 — settings trong config_documents (design 8.1)', () => {
  // Pool gia in-memory cho config_documents: upsert/select theo config_key.
  function createConfigPool() {
    const documents = new Map();
    return {
      documents,
      async query(text, values = []) {
        if (/INSERT INTO config_documents/i.test(text)) {
          documents.set(values[0], JSON.parse(values[1]));
          return { rows: [] };
        }
        if (/SELECT document FROM config_documents/i.test(text)) {
          const document = documents.get(values[0]);
          return { rows: document ? [{ document }] : [] };
        }
        throw new Error(`query la: ${text}`);
      },
    };
  }

  it('chua co document → tra ve default cua design', async () => {
    const pool = createConfigPool();
    const settings = await readBackupSettings(pool);
    expect(settings).toEqual(DEFAULT_BACKUP_SETTINGS);
    expect(settings.enabled).toBe(true);
    expect(settings.time).toBe('03:00');
    expect(settings.keep).toBe(14);
    expect(settings.directory).toBeNull();
    expect(settings.lastSchemaVersion).toBeNull();
    expect(settings.lastRestore).toBeNull();
  });

  it('write roi read → gia tri moi; document cu thieu truong duoc merge default', async () => {
    const pool = createConfigPool();
    await writeBackupSettings(pool, {
      ...DEFAULT_BACKUP_SETTINGS,
      time: '22:30',
      keep: 30,
      lastSchemaVersion: 28,
    });
    const readBack = await readBackupSettings(pool);
    expect(readBack.time).toBe('22:30');
    expect(readBack.keep).toBe(30);
    expect(readBack.lastSchemaVersion).toBe(28);

    // Document thieu truong (tu phien ban cu) → merge default cho truong thieu.
    pool.documents.set('backup_settings_v1', { time: '04:15' });
    const merged = await readBackupSettings(pool);
    expect(merged.time).toBe('04:15');
    expect(merged.keep).toBe(14);
    expect(merged.enabled).toBe(true);
  });
});
