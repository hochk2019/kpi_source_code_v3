import { officialEcus } from './fixtures/officialEcus.ts';
import { describe, expect, it, vi } from 'vitest';

import { DeclarationsFileImportService } from '../../server-v4/src/modules/declarations/declarationsFileImportService.ts';
import { DeclarationsImportService } from '../../server-v4/src/modules/declarations/declarationsImportService.ts';

// cng-uiz: tùy chọn "ngày dạng tháng trước" (preferMonthFirst) thuộc cấu hình ECUS.
// Nhập file Excel luôn hiểu ngày theo dd/mm, kể cả khi cấu hình ECUS bật tùy chọn này.
const ACTOR = {
  username: 'importer',
  role: 'staff',
  name: 'Importer',
  permissions: { syncManage: true, importUpload: true },
  memberId: null,
  memberName: null,
  teamId: null,
  teamName: null,
};

const row = { so_tk: '10512345671', date: '05/07/2026', mst: '0999000012', cong_ty: 'Công ty thử', loai_hinh: 'A11' };

function createHarness(date) {
  const store = {
    readEcusSyncConfig: vi.fn(async () => ({ preferMonthFirst: true })),
    commitImportedDeclarations: vi.fn(async () => {}),
  };
  const repository = {
    listDeclarationsByKeys: vi.fn(async () => []),
    listDeclarations: vi.fn(async () => []),
    listDeclarationsBySoTk: vi.fn(async () => []),
    coerceDeclarationRecord: vi.fn((value) => value),
  };
  const ecusImportRunner = {
    ...officialEcus(date, row.mst),
    fetchRows: vi.fn(async () => ({ rows: [row], fetched: 1, limited: false })),
  };
  const importService = new DeclarationsImportService(repository, store, ecusImportRunner);
  const fileImportService = new DeclarationsFileImportService(importService, store);
  return { importService, fileImportService };
}

describe('thứ tự ngày khi nhập tờ khai (cng-uiz)', () => {
  it('nhập file: 05/07/2026 là ngày 5 tháng 7 dù cấu hình ECUS bật tháng-trước', async () => {
    const { fileImportService } = createHarness('2026-07-05');

    const preview = await fileImportService.previewFileImport(ACTOR, { rows: [row], fileName: 'tk.xlsx' });

    expect(preview.rows[0].date).toBe('2026-07-05');
  });

  it('đồng bộ ECUS: vẫn theo cấu hình tháng-trước (05/07/2026 là ngày 7 tháng 5)', async () => {
    const { importService } = createHarness('2026-05-07');

    const plan = await importService.buildImportPlan({ rawRows: [row], useEcusPreferMonthFirst: true });

    expect(plan.previewRows[0].date).toBe('2026-05-07');
  });
});
