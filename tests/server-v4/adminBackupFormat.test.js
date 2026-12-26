import { describe, expect, it } from 'vitest';
import zlib from 'node:zlib';

// admin-area-upgrade C1 (design 8.1): dinh dang file .kpibak.
// gzip cua cac dong UTF-8: dong 1 header JSON (co sha256 cua phan than),
// moi dong tiep theo {"table":"<ten>","rows":<raw text>} — raw text la chuoi
// postgres tra ve, viet nguyen van va doc lai nguyen van, KHONG BAO GIO JSON.parse
// (so nguyen lon phai giu nguyen tung chu so).

import {
  BACKUP_ID_PATTERN,
  buildBackupId,
  formatSizeVi,
  isValidBackupId,
  kindLabelVi,
  readBackupBuffer,
  writeBackupBuffer,
} from '../../server-v4/src/modules/admin/backup/backupFormat.ts';

describe('C1 — backup id validation (design 8.1)', () => {
  it('id kpi-20261214-030000-auto.kpibak → hop le', () => {
    expect(isValidBackupId('kpi-20261214-030000-auto.kpibak')).toBe(true);
    expect(BACKUP_ID_PATTERN.test('kpi-20261214-030000-auto.kpibak')).toBe(true);
  });

  it.each(['../x.kpibak', 'kpi-20261214-030000-auto.kpibak/..', 'kpi-2026-auto.kpibak'])(
    'id %s → khong hop le',
    (id) => {
      expect(isValidBackupId(id)).toBe(false);
    },
  );

  it('du 5 kind hop le, kind la → khong hop le', () => {
    for (const kind of ['auto', 'manual', 'prerestore', 'upgrade', 'upload']) {
      expect(isValidBackupId(`kpi-20261214-030000-${kind}.kpibak`)).toBe(true);
    }
    expect(isValidBackupId('kpi-20261214-030000-cron.kpibak')).toBe(false);
  });

  it('buildBackupId dung server local time yyyyMMdd-HHmmss', () => {
    // 2026-12-14 03:04:05 UTC — khong phu thuoc mui gio may chay test,
    // chi kiem tra khung dinh dang va tinh nhat quan voi regex.
    const id = buildBackupId(new Date('2026-12-14T03:04:05Z'), 'manual');
    expect(id).toMatch(/^kpi-\d{8}-\d{6}\d{3}-manual\.kpibak$/);
    expect(isValidBackupId(id)).toBe(true);
    expect(isValidBackupId('kpi-20261214-030000-manual.kpibak')).toBe(true);
  });
});

describe('C1 — ghi roi doc lai (design 8.1)', () => {
  const bigIntRowText = '[{"id":9007199254740993}]';

  function writeSample() {
    return writeBackupBuffer({
      createdAt: '2026-12-15T02:30:00.000Z',
      kind: 'manual',
      actor: 'admin',
      schemaVersion: 28,
      tables: [
        { name: 'a', rawText: bigIntRowText, rowCount: 1 },
        { name: 'b', rawText: '[]', rowCount: 0 },
      ],
    });
  }

  it('header tables = [{name:a,rows:1},{name:b,rows:0}], raw text cua a byte-identical (so nguyen lon giu nguyen)', () => {
    const buffer = writeSample();
    const backup = readBackupBuffer(buffer);

    expect(backup.header.format).toBe('kpibak');
    expect(backup.header.version).toBe(1);
    expect(backup.header.kind).toBe('manual');
    expect(backup.header.actor).toBe('admin');
    expect(backup.header.schemaVersion).toBe(28);
    expect(backup.header.createdAt).toBe('2026-12-15T02:30:00.000Z');
    expect(backup.header.tables).toEqual([
      { name: 'a', rows: 1 },
      { name: 'b', rows: 0 },
    ]);

    const tableA = backup.tables.find((entry) => entry.name === 'a');
    // Byte-identical: so nguyen lon 9007199254740993 (vuot Number.MAX_SAFE_INTEGER)
    // phai giu nguyen tung chu so — chung to raw text chua tung qua JSON.parse.
    expect(tableA.rawText).toBe(bigIntRowText);
    const tableB = backup.tables.find((entry) => entry.name === 'b');
    expect(tableB.rawText).toBe('[]');
  });

  it('raw text chua ky tu dac biet (dau nhay, xuong dong, unicode) van byte-identical', () => {
    const tricky = '[{"note":"x\\"y","sep":"a\\nb","uni":"Tờ khai số \\"12\\""}]';
    const buffer = writeBackupBuffer({
      createdAt: '2026-12-15T02:30:00.000Z',
      kind: 'auto',
      actor: null,
      schemaVersion: 28,
      tables: [{ name: 'notes', rawText: tricky, rowCount: 1 }],
    });
    const backup = readBackupBuffer(buffer);
    expect(backup.tables[0].rawText).toBe(tricky);
    expect(backup.header.actor).toBeNull();
  });

  it('doi 1 byte phan than → backup_invalid', () => {
    const buffer = writeSample();
    // Gunzip, sua 1 byte trong phan than, gzip lai — sha256 phai bat duoc.
    const text = zlib.gunzipSync(buffer).toString('utf8');
    const newlineAt = text.indexOf('\n');
    const body = text.slice(newlineAt + 1);
    const flipAt = body.indexOf('9007199254740993');
    const corruptedBody = `${body.slice(0, flipAt)}X${body.slice(flipAt + 1)}`;
    const corrupted = zlib.gzipSync(Buffer.from(`${text.slice(0, newlineAt + 1)}${corruptedBody}`, 'utf8'));

    expect(() => readBackupBuffer(corrupted)).toThrowError(/backup_invalid/);
  });

  it('file khong phai gzip → backup_invalid', () => {
    const notGzip = Buffer.from('{"format":"kpibak"}\n{"table":"a","rows":[]}', 'utf8');
    expect(() => readBackupBuffer(notGzip)).toThrowError(/backup_invalid/);
  });

  it('gzip nhung header thieu format/version → backup_invalid', () => {
    const bad = zlib.gzipSync(Buffer.from('{"format":"other","version":1}\n', 'utf8'));
    expect(() => readBackupBuffer(bad)).toThrowError(/backup_invalid/);
  });
});

describe('C1 — nhan kind tieng Viet + format dung luong (design 6.1/10)', () => {
  it('kindLabelVi dung 5 nhan cua design', () => {
    expect(kindLabelVi('auto')).toBe('tự động');
    expect(kindLabelVi('manual')).toBe('thủ công');
    expect(kindLabelVi('prerestore')).toBe('trước khi khôi phục');
    expect(kindLabelVi('upgrade')).toBe('sau nâng cấp');
    expect(kindLabelVi('upload')).toBe('tải lên');
  });

  it('831488 bytes → "812 KB" (dong test bang cua C1)', () => {
    expect(formatSizeVi(831488)).toBe('812 KB');
  });

  it('tren 1 MB → mot so le dau phay kieu Viet (4,2 MB)', () => {
    // 4,2 MB trong design 10 — 4.2 * 1024 * 1024 = 4404019.2 → lam tron 1 so le.
    expect(formatSizeVi(4404019)).toBe('4,2 MB');
  });
});
