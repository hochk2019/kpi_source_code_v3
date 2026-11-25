import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/auth/localAuth.js', () => ({
  fetchWithAuth: vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) }),
}));

vi.mock('@/lib/storageClient.js', async () => {
  const actual = await vi.importActual('@/lib/storageClient.js');
  return {
    ...actual,
    setItem: vi.fn(async (key, value) => {
      actual.updateCachedItem(key, value);
      return value;
    }),
  };
});

import { seedSampleDeclarations } from '../packages/domain/src/sampleDeclarations.js';

import { mapRow } from '@/lib/importer.js';

import {

  DECL_KEY,

  HQ_KEY,

  MST_KEY,

  getDeclRows,

  upsertHQAgencies,

  upsertMSTRows,

  getMSTMap,

  getHQAgencies,

} from '@/lib/store.js';
import { seedDeclRows } from './helpers/seedDeclRows.js';
import { createMstAssignmentsFakeServer } from './helpers/mstAssignmentsFakeServer.js';
import { fetchWithAuth } from '@/auth/localAuth.js';

import { clearStorageCache, getItem as getSharedItem, setItem as setSharedItem } from '@/lib/storageClient.js';



// đổi có chủ đích: v4-save-paths 8.22. Lưu gán MST và đổi tên công ty ở Gán MST đi qua API /api/v4/mst-assignments
// (máy chủ giả, lấy dữ liệu đang lưu theo cache như khi chỉ có một trình duyệt làm việc), không còn PUT shared-sync.
const mstServer = createMstAssignmentsFakeServer();
function installMstServer() {
  mstServer.reset([]);
  fetchWithAuth.mockImplementation(async (url, init = {}) => {
    const isMstWrite = /\/api\/v4\/mst-assignments\//.test(String(url));
    if (isMstWrite) mstServer.setRows(JSON.parse(getSharedItem(MST_KEY) || '[]'));
    return mstServer.respond(url, init) ?? { ok: true, status: 200, json: async () => ({}) };
  });
}

async function resetSharedStorage() {
  installMstServer();

  clearStorageCache();

  await setSharedItem(DECL_KEY, JSON.stringify([]));

  await setSharedItem(HQ_KEY, JSON.stringify([]));

  await setSharedItem(MST_KEY, JSON.stringify([]));

}



describe('Tích hợp dữ liệu Đại lý HQ & import', () => {

  beforeEach(async () => {

    await resetSharedStorage();

  });



  it('đồng bộ lại dữ liệu tờ khai khi cập nhật bảng Đại lý HQ', async () => {

    const samples = seedSampleDeclarations({ actor: 'integration-test', count: 8 });

    await new Promise((r) => setTimeout(r, 0)); // flush async seedSampleDeclarations

    seedDeclRows(samples);



    const target = samples.find((row) => row?.mst);

    expect(target).toBeTruthy();



    const updatedCount = await upsertHQAgencies(

      [

        {

          mst: target.mst,

          company: 'CÔNG TY VÀNG ÁNH DƯƠNG',

          agent: 'DL GOLD',

        },

      ],

      { actor: 'admin' }

    );



    expect(updatedCount).toBe(1);



    const agencyRows = getHQAgencies();

    expect(agencyRows.length).toBeGreaterThanOrEqual(1);



    const stored = getDeclRows();

    const enriched = stored.find((row) => row.mst === target.mst);

    expect(enriched).toBeTruthy();

    expect(enriched).toMatchObject({

      cong_ty: 'CÔNG TY VÀNG ÁNH DƯƠNG',

      agency: 'DL, GOLD',

      dai_ly: 'DL, GOLD',

    });

  });



  it('import JSON tự động gán nhân viên và đại lý dựa trên bảng MST/HQ', async () => {

    await upsertMSTRows(

      [

        {

          mst: '0101234567',

          company: 'Công ty Cũ',

          person_import: 'Hạnh',

          person_export: 'Tuấn',

          team: 'Team 2',

          effective_from: '2024-01-01',

        },

      ],

      { actor: 'admin' }

    );



    const agencyMap = new Map([

      [

        '0101234567',

        {

          company: 'CÔNG TY GOLDEN',

          agent: 'FCL',

        },

      ],

    ]);



    const mapped = mapRow(

      {

        'Số tờ khai': '1024000000000',

        'Ngày': '05/09/2024',

        MST: '0101234567',

        'Loại hình': 'A11',

        'Mã giấy phép': 'ZN02',

        'Số giấy phép': '001',

        'Mã giấy phép 1': 'GP01',

        'Số giấy phép 1': '002',

        'Mã giấy phép 2': 'GP02',

        'Số giấy phép 2': '003',

      },

      { autoAssignStaff: true, agencyMap, licenseExcludes: ['ZN02'] }

    );



    expect(mapped).toMatchObject({

      mst: '0101234567',

      nhan_vien: 'Hạnh',

      team: 'Team 2',

      agency: 'FCL',

      dai_ly: 'FCL',

      cong_ty: 'CÔNG TY GOLDEN',

      licenses: 2,

      so_luong_gp: 2,

    });

    expect(mapped.licenseCodes).toEqual(['GP01', 'GP02']);

    expect(mapped.licenseSourceCodes).toEqual(['ZN02', 'GP01', 'GP02']);

  });



  it('getDeclRows tự gắn công ty và đại lý theo bảng Đại lý HQ hiện hành', async () => {

    await upsertHQAgencies(

      [

        { mst: '0105556667', company: 'CÔNG TY THẾ GIỚI', agent: 'AIR' },

      ],

      { actor: 'admin' }

    );



    seedDeclRows([

        {

          so_tk: '1024000000001',

          nhanh: '01',

          mst: '0105556667',

          cong_ty: '',

          agency: '',

        },

      ]);



    const stored = getDeclRows();

    const matchedDecl = stored.find((row) => row.mst === '0105556667');
    expect(matchedDecl).toBeTruthy();
    expect(matchedDecl).toMatchObject({
      mst: '0105556667',
      cong_ty: 'CÔNG TY THẾ GIỚI',
      customer: 'CÔNG TY THẾ GIỚI',
      agency: 'AIR',
      dai_ly: 'AIR',
    });

  });



  it('Đại lý HQ mới sẽ đồng bộ lại tên công ty trong bảng MST', async () => {

    await upsertMSTRows(

      [

        {

          mst: '0107778889',

          company: 'Tên cũ',

          person_import: 'Lan',

          person_export: 'Huy',

          team: 'Team 1',

          effective_from: '2024-01-01',

        },

      ],

      { actor: 'seed' }

    );



    await upsertHQAgencies(

      [

        {

          mst: '0107778889',

          company: 'CÔNG TY SAO MAI',

          agent: 'FCL',

        },

      ],

      { actor: 'admin' }

    );



    const mstRows = getMSTMap();

    expect(mstRows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          mst: '0107778889',
          company: 'CÔNG TY SAO MAI',
          person_import: 'Lan',
          person_export: 'Huy',
          team: 'Team 1',
          effective_from: '2024-01-01',
          effective_to: '',
          status: 'Đã gán nhân viên',
        }),
      ])
    );

  });

});
