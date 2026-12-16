import { beforeEach, describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { mapRow, detectDateOrder } from '@/lib/importer.js';

import { EXCEL_SERIAL_DATE_CASES } from './helpers/excelSerialDateCases.js';

import { DEFAULT_RULES } from '@/lib/rules.js';

import { normalizeName } from '@/lib/store.js';

import { MST_KEY } from '@/lib/store.js';

import { clearStorageCache, updateCachedItem } from '@/lib/storageClient.js';



beforeEach(() => {

  clearStorageCache();

});



describe('mapRow', () => {

  it('normalises fields and exposes aliases used by other modules', () => {

    const raw = {

      'Số TK': ' 1234567890123 ',

      'Nhánh': ' 01 ',

      'Ngay': '15/09/2024',

      'Mã số thuế': '0101234567',

      'Tên doanh nghiệp': '  ABC Corp  ',

      'Muc hang': '7',

      'Loai hinh': 'a11',

    };



    const mapped = mapRow(raw, { autoAssignStaff: false });



    expect(mapped.so_tk).toBe('12345678901');

    expect(mapped.so_tk_full).toBe('1234567890123');

    expect(mapped.nhanh).toBe('01');

    expect(mapped.date).toBe('2024-09-15');

    expect(mapped.raw_date).toBe('15/09/2024');

    expect(mapped.mst).toBe('0101234567');

    expect(mapped.cong_ty).toBe('ABC Corp');

    expect(mapped.customer).toBe('ABC Corp');

    expect(mapped.muc_hang).toBe(7);

    expect(mapped.num_items).toBe(7);

    expect(mapped.licenses).toBe(0);

    expect(mapped.so_luong_gp).toBe(0);

  });



  it('hiểu các alias ECUS như MA_LH và TotalItems', () => {

    const raw = {

      'So TK': 'TK-ALIAS-01',

      'Ngày đăng ký': '02/09/2024',

      'Mã số thuế': '0109998888',

      'customer': 'Công ty Alias',

      'MA_LH': 'B13',

      'TotalItems': '12',

    };



    const mapped = mapRow(raw, { autoAssignStaff: false });



    expect(mapped.loai_hinh).toBe('B13');

    expect(mapped.muc_hang).toBe(12);

    expect(mapped.num_items).toBe(12);

  });



  it('nhận dạng thêm alias chữ thường ma_lh và totalitems', () => {

    const raw = {

      'Số tờ khai': '1234567890123',

      'Ngày đăng ký': '03/09/2024',

      'MST': '0101112222',

      'Tên doanh nghiệp': 'Công ty Lower',

      'ma_lh': 'C11',

      totalitems: '9',

    };



    const mapped = mapRow(raw, { autoAssignStaff: false });



    expect(mapped.loai_hinh).toBe('C11');

    expect(mapped.muc_hang).toBe(9);

    expect(mapped.num_items).toBe(9);

  });



  it('nhận thêm tiêu đề Ngay DK khi import', () => {

    const raw = {

      'So TK': 'TK-ALIAS-02',

      'Ngay DK': '09/09/2024',

      'MST': '0102223334',

      'Cong ty': 'Cong ty Ngay DK',

      'Loai hinh': 'A12',

    };



    const mapped = mapRow(raw, { autoAssignStaff: false });



    expect(mapped.date).toBe('2024-09-09');

    expect(mapped.raw_date).toBe('09/09/2024');

  });



  it('counts eligible license types while respecting excluded codes', () => {

    const raw = {

      'Số tờ khai': 'TK01',

      'Ngày': '01/08/2024',

      'MST': '0123456789',

      'Công ty': 'Công ty TNHH A',

      'Loại hình': 'A11',

      'Mã giấy phép': 'GP01',

      'Số giấy phép': '001',

      'Mã giấy phép 1': 'ZN02',

      'Số giấy phép 1': '002',

      'Mã giấy phép 2': 'GP02',

      'Số giấy phép 2': '003',

      'Mã giấy phép 3': 'GP01',

      'Số giấy phép 3': '004',

    };



    const mapped = mapRow(raw, { autoAssignStaff: false, licenseExcludes: ['ZN02'] });



    expect(mapped.licenses).toBe(2); // GP01 + GP02 (ZN02 bị loại và GP01 không trùng tính)

    expect(mapped.so_luong_gp).toBe(2);

    expect(mapped.licenseCodes).toEqual(["GP01", "GP02"]);

    expect(mapped.licenseSourceCodes).toEqual(["GP01", "ZN02", "GP02"]);

    expect(mapped.licenseExcludedCodes).toEqual(["ZN02"]);

  });

  it('loai tru ma giay phep theo cau hinh tung dai ly', () => {

    const raw = {

      'So TK': 'TK02',

      'Ngay': '02/08/2024',

      'MST': '0123456789',

      'Cong ty': 'Cong ty TNHH A',

      'Loai hinh': 'A11',

      'Dai ly HQ': 'G&B',

      'Mã giấy phép': 'ZB02',

      'Số giấy phép': '001',

      'Mã giấy phép 1': 'GP02',

      'Số giấy phép 1': '002',

    };



    const mapped = mapRow(raw, { autoAssignStaff: false, rules: DEFAULT_RULES });



    expect(mapped.licenseCodes).toEqual(['GP02']);

    expect(mapped.licenseSourceCodes).toEqual(['ZB02', 'GP02']);

    expect(mapped.licenseExcludedCodes).toEqual(['ZB02']);

    expect(mapped.licenses).toBe(1);

    expect(mapped.so_luong_gp).toBe(1);

  });





  it('autoAssignStaff fills nhân viên và tổ đội dựa trên bảng MST hiện có', () => {

    updateCachedItem(MST_KEY, JSON.stringify([

      {

        mst: '0101234567',

        person_import: 'Hạnh',

        person_export: 'Tuấn',

        team: 'Team 1',

        effective_from: '2024-01-01',

      },

    ]));



    const mapped = mapRow(

      {

        'Số tờ khai': 'TK01',

        'Ngày': '05/09/2024',

        'MST': '0101234567',

        'Loại hình': 'A11',

      },

      { autoAssignStaff: true }

    );



    expect(mapped.nhan_vien).toBe('Hạnh');

    expect(mapped.team).toBe('Team 1');

  });



  it('supports month-first files when requested', () => {

    const mapped = mapRow(

      {

        'Số tờ khai': 'TK02',

        'Ngày': '08/01/2024',

        'MST': '0999999999',

      },

      { autoAssignStaff: false, preferMonthFirst: true }

    );



    expect(mapped.date).toBe('2024-08-01');

    expect(mapped.raw_date).toBe('08/01/2024');

  });



  it('prefers roster team info over MST team when member map is provided', () => {

    updateCachedItem(MST_KEY, JSON.stringify([

      {

        mst: '0101234567',

        person_import: 'Hạnh',

        person_export: '',

        team: 'Team 9',

        effective_from: '2024-01-01',

      },

    ]));



    const memberMap = new Map([

      [normalizeName('Hạnh'), { name: 'Hạnh', team: 'Team 1' }],

    ]);



    const mapped = mapRow(

      {

        'Số tờ khai': 'TK03',

        'Ngày': '01/09/2024',

        'MST': '0101234567',

        'Loại hình': 'A11',

      },

      { autoAssignStaff: true, memberMap }

    );



    expect(mapped.nhan_vien).toBe('Hạnh');

    expect(mapped.team).toBe('Team 1');

  });



  it('gán đại lý HQ dựa trên mapping', () => {

    const mapped = mapRow(

      {

        'Số tờ khai': 'TK04',

        'Ngày': '07/09/2024',

        'MST': '0101234567',

      },

      {

        autoAssignStaff: false,

        agencyMap: new Map([

          ['0101234567', { company: 'Công ty Golden', agent: 'FCL' }],

        ]),

      }

    );



    expect(mapped.agency).toBe('FCL');

    expect(mapped.dai_ly).toBe('FCL');

    expect(mapped.cong_ty).toBe('Công ty Golden');

  });



  it('ghi nhận số dòng áp C/O và giữ trạng thái C/O', () => {

    const mapped = mapRow(

      {

        'Số tờ khai': 'TK05',

        'Ngày': '10/09/2024',

        'MST': '0102223334',

        'Dòng hàng áp C/O': '5',

      },

      { autoAssignStaff: false }

    );



    expect(mapped.co_line_count).toBe(5);

    expect(mapped.has_co).toBe(true);

    expect(mapped.co).toBe('Có');

  });



  it.each([

    [{ 'Nhân viên': 'Lan', 'Tổ đội': 'Tổ 1' }, 'Lan', 'Tổ 1'],

    [{ 'Nhan vien': 'Minh', 'To doi': 'To 2' }, 'Minh', 'To 2'],

    [{ nhan_vien: 'Hoa', team: 'T3' }, 'Hoa', 'T3'],

  ])('đọc cột nhân viên và tổ đội từ file (%o)', (staffColumns, expectedStaff, expectedTeam) => {

    const mapped = mapRow(

      { 'Số tờ khai': '105123456780', 'Ngày đăng ký': '05/07/2026', ...staffColumns },

      { autoAssignStaff: false }

    );



    expect(mapped.nhan_vien).toBe(expectedStaff);

    expect(mapped.team).toBe(expectedTeam);

  });



  it.each(EXCEL_SERIAL_DATE_CASES)('ô ngày dạng số serial %o → %o (cng-q2t)', (cell, expectedDate) => {

    const mapped = mapRow({ 'Số tờ khai': '105123456780', 'Ngày đăng ký': cell }, { autoAssignStaff: false });

    if (!expectedDate) {

      expect(mapped).toBeNull();

      return;

    }

    expect(mapped.date).toBe(expectedDate);

    expect(mapped.raw_date).toBe(String(cell));

  });

  it('đọc đúng các trường từ tiêu đề tiếng Việt có dấu (cng-fle)', () => {
    const raw = {
      'Số tờ khai': '105998877660',
      'Nhánh': '02',
      'Ngày': '12/09/2024',
      'Mã HQ': '03CC',
      'Loại hình': 'A11',
      'Số hóa đơn TM': 'INV-2024-001',
      'Vận đơn': 'BL-2024-999',
    };

    const mapped = mapRow(raw, { autoAssignStaff: false });

    expect(mapped.so_tk).toBe('10599887766');
    expect(mapped.nhanh).toBe('02');
    expect(mapped.ma_hq).toBe('03CC');
    expect(mapped.loai_hinh).toBe('A11');
    expect(mapped.so_hoa_don).toBe('INV-2024-001');
    expect(mapped.van_don).toBe('BL-2024-999');
  });

  it('không còn chuỗi tiếng Việt lỗi mã hóa trong importer.js (cng-fle)', () => {
    const src = readFileSync(resolve(process.cwd(), 'src/lib/importer.js'), 'utf8');
    expect(src).not.toMatch(/Ã|á»|áº|Ä‘/);
  });

});



describe('detectDateOrder', () => {

  it('detects month-first spreadsheets when days exceed 12', () => {

    const rows = [

      { 'Ngày': '08/01/2024' },

      { 'Ngày': '08/15/2024' },

    ];



    expect(detectDateOrder(rows)).toBe('mdy');

  });



  it('defaults to day-first when ambiguous', () => {

    const rows = [

      { 'Ngày': '15/09/2024' },

      { 'Ngày': '05/07/2024' },

    ];



    expect(detectDateOrder(rows)).toBe('dmy');

  });



  it('giữ ưu tiên day-first khi gặp dữ liệu ISO bị đảo yyyy-dd-mm', () => {

    const rows = [

      { 'Ngày': '2024-31-05' },

      { 'Ngày': '2024-12-11' },

    ];



    expect(detectDateOrder(rows)).toBe('dmy');

  });



  it('không chuyển sang month-first khi dữ liệu đã có dạng ISO yyyy-mm-dd', () => {

    const rows = [

      { 'Ngày': '01/08/2024' },

      { 'Ngày': '2024-08-31' },

      { 'Ngày': '15/08/2024' },

    ];



    expect(detectDateOrder(rows)).toBe('dmy');

  });



  it('giữ suy luận day-first với chuỗi dạng dd-mm-yy', () => {

    const rows = [

      { 'Ngày': '31-05-24' },

      { 'Ngày': '07-06-24' },

    ];



    expect(detectDateOrder(rows)).toBe('dmy');

  });



  it('chuyển sang month-first khi ngày nằm ở vị trí thứ hai với dấu gạch', () => {

    const rows = [

      { 'Ngày': '05-31-2024' },

      { 'Ngày': '09-13-2024' },

    ];



    expect(detectDateOrder(rows)).toBe('mdy');

  });



  it('hiểu đúng chuỗi ISO kèm thời gian khi ngày và tháng bị đảo', () => {

    const rows = [

      { 'Ngày': '2024-31-05T00:00:00Z' },

      { 'Ngày': '2024-21-01 00:00:00' },

    ];



    expect(detectDateOrder(rows)).toBe('dmy');

  });



  it('chuỗi ISO yyyy-mm-dd (ô ngày Excel) không bỏ phiếu tháng/ngày', () => {

    expect(detectDateOrder([{ 'Ngày': '2026-07-15' }])).toBe('dmy');

    expect(detectDateOrder([{ 'Ngày': '05/07/2026' }, { 'Ngày': '2026-07-15' }])).toBe('dmy');

    expect(detectDateOrder([{ 'Ngày': '07/15/2026' }])).toBe('mdy');

    expect(detectDateOrder([{ 'Ngày': '15/07/2026' }])).toBe('dmy');

  });

});


// mst-assignment-periods R14.10 (O1): import đếm giấy phép sau khi gộp loại trừ của mọi đại lý của tờ khai.
describe('mapRow: tờ khai nhiều đại lý (R14.10)', () => {
  const rules = {
    ...DEFAULT_RULES,
    license: {
      ...DEFAULT_RULES.license,
      exclude: {
        codes: [],
        agencies: [
          { agency: 'AAA', codes: ['ZB02'] },
          { agency: 'BBB LOGISTICS', codes: ['ZB03'] },
        ],
      },
    },
  };
  const raw = (agency) => ({
    'Số tờ khai': '1024000000000',
    'Ngày': '05/09/2024',
    MST: '0101234567',
    'Loại hình': 'E11',
    'Đại lý': agency,
    'Mã giấy phép': 'ZB02',
    'Số giấy phép': '001',
    'Mã giấy phép 1': 'ZB03',
    'Số giấy phép 1': '002',
    'Mã giấy phép 2': 'ZC01',
    'Số giấy phép 2': '003',
  });

  it.each([
    ['AAA', ['ZB03', 'ZC01']],
    ['AAA, BBB LOGISTICS', ['ZC01']],
    ['bbb logistics; aaa', ['ZC01']],
    ['AAA, CCC', ['ZB03', 'ZC01']],
    ['CCC', ['ZB02', 'ZB03', 'ZC01']],
  ])('đại lý "%s" → giấy phép tính điểm %j', (agency, expectedCodes) => {
    const mapped = mapRow(raw(agency), { autoAssignStaff: false, rules, licenseExcludes: [] });
    expect(mapped.licenseCodes).toEqual(expectedCodes);
    expect(mapped.licenses).toBe(expectedCodes.length);
  });
});
