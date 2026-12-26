import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { writeBackupBuffer, readBackupBuffer, isValidBackupId } from '../../server-v4/src/modules/admin/backup/backupFormat.ts';
import { writeBackupFile } from '../../server-v4/src/modules/admin/backup/backupStore.ts';
import { createBackupLock } from '../../server-v4/src/modules/admin/backup/backupWriter.ts';
import { createMaintenanceFlag } from '../../server-v4/src/modules/admin/backup/maintenance.ts';
import { createRestoreRunner } from '../../server-v4/src/modules/admin/backup/restoreRunner.ts';

let tempDir;

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kpibak-v01-'));
});

afterEach(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

function sampleBuffer(marker) {
  return writeBackupBuffer({
    createdAt: '2026-12-25T03:00:00.000Z',
    kind: 'manual',
    actor: marker,
    schemaVersion: 28,
    tables: [{ name: 'declarations', rawText: `[{"id":"${marker}"}]`, rowCount: 1 }],
  });
}

function createPoolStub() {
  const documents = new Map();
  documents.set('backup_settings_v1', { enabled: true, time: '03:00', keep: 14, directory: tempDir });
  return {
    async query(text, values = []) {
      if (/SELECT document FROM config_documents/i.test(text)) {
        const document = documents.get(values[0]);
        return { rows: document ? [{ document }] : [] };
      }
      return { rows: [] };
    },
    async connect() {
      return { query: this.query.bind(this), release() {} };
    },
  };
}

function buildUploadRunner(now) {
  return createRestoreRunner({
    pool: createPoolStub(),
    events: { async record() {} },
    lock: createBackupLock(),
    maintenance: createMaintenanceFlag(),
    schemaVersion: async () => 28,
    runPrerestore: async () => ({ id: 'kpi-20261225-100000-prerestore.kpibak' }),
    now,
  });
}

describe('V01 — hai ban sao luu khac nhau trong cung giay', () => {
  it('ghi file doc quyen: lan ghi thu hai cung id khong duoc de mat noi dung ban dau', () => {
    const id = 'kpi-20261225-100000-upload.kpibak';
    const first = sampleBuffer('ban-dau');
    const second = sampleBuffer('ban-sau');
    writeBackupFile(tempDir, id, first);

    expect(() => writeBackupFile(tempDir, id, second)).toThrow();
    const kept = readBackupBuffer(fs.readFileSync(path.join(tempDir, id)));
    expect(kept.header.actor).toBe('ban-dau');
    expect(kept.tables[0].rawText).toBe('[{"id":"ban-dau"}]');
  });

  it('hai upload dong thoi trong cung mili giay: ca hai file con, khong mat ban dau', async () => {
    const frozen = new Date(2026, 11, 25, 10, 0, 0, 250);
    const runner = buildUploadRunner(() => frozen);
    const first = sampleBuffer('upload-a');
    const second = sampleBuffer('upload-b');

    const [outA, outB] = await Promise.all([runner.upload(first), runner.upload(second)]);
    expect(outA.ok).toBe(true);
    expect(outB.ok).toBe(true);
    expect(outA.item.id).not.toBe(outB.item.id);
    expect(isValidBackupId(outA.item.id)).toBe(true);
    expect(isValidBackupId(outB.item.id)).toBe(true);

    const names = fs.readdirSync(tempDir).filter((name) => name.endsWith('.kpibak')).sort();
    expect(names).toHaveLength(2);
    const actors = names.map((name) => readBackupBuffer(fs.readFileSync(path.join(tempDir, name))).header.actor).sort();
    expect(actors).toEqual(['upload-a', 'upload-b']);
  });
});
