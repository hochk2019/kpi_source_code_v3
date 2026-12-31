import { describe, expect, it } from 'vitest';

import { createDeclarationPageService } from '../../server-v4/src/modules/declarations/declarationPageService.ts';
import { createPostgresDeclarationPageStore } from '../../server-v4/src/modules/declarations/postgresDeclarationPageStore.ts';
import { DeclarationsHttpError } from '../../server-v4/src/modules/declarations/declarationsService.ts';

// Hồi quy D2 (2026-12-07): design 4.2 — GET /detail đọc được cả tờ đã xoá mềm để panel hiện nút
// "Khôi phục". Lỗi cũ: repository chỉ đọc tờ còn sống nên xoá xong panel báo "Không tìm thấy tờ khai."

const DELETED_ROW = {
  declaration_id: '7',
  so_tk: '99900000109',
  nhanh: '1',
  branch: '1',
  declared_at: '2026-11-07',
  company_name: 'ACCEPT UI CÔNG TY',
  deleted_at: '2026-12-07 08:00:00+07',
  licenseSourceCodes: [],
};

function fakeStore() {
  const calls = [];
  return {
    calls,
    async readIdByKey(key) {
      calls.push(['readIdByKey', key]);
      return key === '99900000109_1' ? '7' : null;
    },
    async readRowsByIds(ids) {
      calls.push(['readRowsByIds', ids]);
      return ids.includes('7') ? [{ ...DELETED_ROW }] : [];
    },
    async readDuplicateNumbers() {
      return [];
    },
  };
}

describe('declarationPageService.readDetail — tờ đã xoá mềm', () => {
  it('repository không thấy (chỉ đọc tờ sống): đọc qua store theo id, trả row có deleted_at', async () => {
    const store = fakeStore();
    const service = createDeclarationPageService({
      store,
      readAllRows: async () => [],
      findByKey: async () => null,
      listEvents: async () => {
        throw new DeclarationsHttpError(404, 'not_found', 'Không tìm thấy tờ khai cần thao tác.');
      },
    });
    const result = await service.readDetail('99900000109_1', { guest: false });
    expect(result.ok).toBe(true);
    expect(result.row.so_tk).toBe('99900000109');
    expect(result.row.deleted_at).toBe('2026-12-07 08:00:00+07');
    expect(result.events).toEqual([]);
  });

  it('key không có ở đâu: vẫn 404 "Không tìm thấy tờ khai."', async () => {
    const service = createDeclarationPageService({
      store: fakeStore(),
      readAllRows: async () => [],
      findByKey: async () => null,
    });
    await expect(service.readDetail('00000000000_X', { guest: false })).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('postgresDeclarationPageStore.readIdByKey', () => {
  it('tách key ở dấu _ cuối, số và nhánh đi bằng tham số, gồm cả tờ đã xoá', async () => {
    const calls = [];
    const store = createPostgresDeclarationPageStore({
      async query(text, values) {
        calls.push({ text, values });
        return { rows: [{ id: '7' }] };
      },
    });
    expect(await store.readIdByKey('99900000109_1')).toBe('7');
    expect(calls[0].values).toEqual(['99900000109', '1']);
    expect(calls[0].text).not.toContain('99900000109');
    expect(calls[0].text).not.toContain('deleted_at IS NULL');
  });

  // Hồi quy D2 ecus-operator-attribution: tờ thật có nhánh rỗng (key "10885325744_") vẫn phải tra được.
  it('key có nhánh rỗng: tra với nhánh chuỗi rỗng', async () => {
    const calls = [];
    const store = createPostgresDeclarationPageStore({
      async query(text, values) {
        calls.push({ text, values });
        return { rows: [{ id: 'decl-10885325744' }] };
      },
    });
    expect(await store.readIdByKey('10885325744_')).toBe('decl-10885325744');
    expect(calls[0].values).toEqual(['10885325744', '']);
  });

  it('key không có dấu _: không chạy SQL, trả null', async () => {
    const calls = [];
    const store = createPostgresDeclarationPageStore({
      async query(text, values) {
        calls.push({ text, values });
        return { rows: [] };
      },
    });
    expect(await store.readIdByKey('abc')).toBeNull();
    expect(calls).toHaveLength(0);
  });
});

// Hồi quy D2 của ecus-operator-attribution (2026-12-07): GET /detail đọc dòng qua repository (không
// có operator) nên khối "Người truyền" của panel không bao giờ hiện. Khi có kho PostgreSQL, dòng
// chi tiết nhận operator của kho (design 5.5) — null khi tờ chưa có thông tin máy.
describe('declarationPageService.readDetail — operator từ kho PostgreSQL', () => {
  const LIVE_ROW = { so_tk: '10887527550', branch: 'HCM', declared_at: '2026-12-01', company_name: 'Công ty Thử', licenseSourceCodes: [] };
  const OPERATOR = { state: 'mismatch', actualStaff: 'Nguyễn Văn Học', transmitPc: 'MRHOC' };

  function storeWith(operator, agencyDisplayName = '') {
    return {
      async readIdByKey(key) {
        return key === '10887527550_HCM' ? '42' : null;
      },
      async readRowsByIds(ids) {
        return ids.includes('42') ? [{ ...LIVE_ROW, operator, agencyDisplayName }] : [];
      },
      async readDuplicateNumbers() {
        return [];
      },
    };
  }

  const serviceWith = (store) =>
    createDeclarationPageService({ store, readAllRows: async () => [], findByKey: async () => ({ ...LIVE_ROW }), listEvents: async () => [] });

  it('repository thấy tờ sống: row.operator lấy từ kho', async () => {
    const result = await serviceWith(storeWith(OPERATOR)).readDetail('10887527550_HCM', { guest: false });
    expect(result.row.operator).toEqual(OPERATOR);
  });

  it('khung chi tiết nhận cùng tên đại lý ngắn với danh sách', async () => {
    const result = await serviceWith(storeWith(OPERATOR, 'PHOENIX')).readDetail('10887527550_HCM', { guest: false });
    expect(result.row.agencyDisplayName).toBe('PHOENIX');
  });

  it('kho không có thông tin máy: operator null', async () => {
    const result = await serviceWith(storeWith(null)).readDetail('10887527550_HCM', { guest: true });
    expect(result.row.operator).toBeNull();
  });
});
