import { describe, expect, it } from 'vitest';

import { planAgencyWrite } from '../../server-v4/src/modules/hq-agencies/agencyCatalog.ts';

const entry = (overrides = {}) => ({
  id: 'agency-1',
  taxCode: '0999000021',
  fullName: 'Công ty TNHH ZZ-TEST Một Việt Nam',
  shortName: '',
  label: 'ZZ-TEST Một',
  labelNormalized: 'zz-test mot',
  usageCount: 0,
  ...overrides,
});
const input = (overrides = {}) => ({
  taxCode: '0999000021',
  fullName: 'Công ty TNHH ZZ-TEST Một Việt Nam',
  shortName: '',
  ...overrides,
});
const invalidTax = {
  ok: false,
  statusCode: 400,
  code: 'invalid_request',
  message: 'MST đại lý phải có 10 hoặc 13 chữ số.',
};

describe('planAgencyWrite', () => {
  it('tạo mới hợp lệ: bỏ khoảng trắng/gạch trong MST và rút gọn tên đầy đủ', () => {
    const plan = planAgencyWrite({
      action: 'create',
      input: input({ taxCode: '099-900 0021' }),
      existing: [],
    });
    expect(plan).toMatchObject({
      ok: true,
      action: 'create',
      value: {
        taxCode: '0999000021',
        fullName: 'Công ty TNHH ZZ-TEST Một Việt Nam',
        shortName: '',
        label: 'ZZ-TEST Một',
      },
    });
  });

  it.each(['123', '', '099900002'])('tạo mới: MST %s không đủ 10 hoặc 13 chữ số bị từ chối', (taxCode) => {
    expect(planAgencyWrite({ action: 'create', input: input({ taxCode }), existing: [] })).toEqual(invalidTax);
  });

  it('tạo mới: tên đầy đủ trống bị từ chối', () => {
    expect(planAgencyWrite({ action: 'create', input: input({ fullName: ' ' }), existing: [] })).toEqual({
      ok: false,
      statusCode: 400,
      code: 'invalid_request',
      message: 'Nhập tên đại lý.',
    });
  });

  it('nhãn có dấu phẩy, chấm phẩy hoặc gạch đứng bị từ chối', () => {
    expect(planAgencyWrite({ action: 'create', input: input({ shortName: 'A, B' }), existing: [] })).toEqual({
      ok: false,
      statusCode: 400,
      code: 'invalid_request',
      message: 'Tên trên tờ khai không được chứa dấu phẩy, chấm phẩy hoặc gạch đứng.',
    });
  });

  it('nhãn trùng theo dạng chuẩn hoá bị từ chối 409', () => {
    expect(planAgencyWrite({ action: 'create', input: input({ taxCode: '0999000022' }), existing: [entry()] })).toEqual({
      ok: false,
      statusCode: 409,
      code: 'hq_agency_duplicate_label',
      message: 'Đã có đại lý dùng tên "ZZ-TEST Một" trên tờ khai.',
    });
  });

  it('MST trùng đại lý khác bị từ chối 409 kèm nhãn đại lý đó', () => {
    expect(planAgencyWrite({
      action: 'create',
      input: input({ shortName: 'ZZ-TEST Hai', fullName: 'Công ty ZZ-TEST Hai' }),
      existing: [entry()],
    })).toEqual({
      ok: false,
      statusCode: 409,
      code: 'hq_agency_duplicate_tax_code',
      message: 'MST 0999000021 đã thuộc đại lý ZZ-TEST Một.',
    });
  });

  it('cập nhật đại lý chưa gán: tính lại nhãn theo tên ngắn mới', () => {
    expect(planAgencyWrite({
      action: 'update',
      input: input({ shortName: 'ZZ-TEST-1' }),
      current: entry(),
      existing: [entry()],
    })).toMatchObject({
      ok: true,
      action: 'update',
      value: { label: 'ZZ-TEST-1', shortName: 'ZZ-TEST-1' },
    });
  });

  it('cập nhật đại lý đang gán: đổi tên ngắn bị khoá', () => {
    expect(planAgencyWrite({
      action: 'update',
      input: input({ shortName: 'ZZ-TEST-2' }),
      current: entry({ usageCount: 2 }),
      existing: [],
    })).toEqual({
      ok: false,
      statusCode: 409,
      code: 'hq_agency_label_locked',
      message: 'Đại lý đang gán cho 2 MST nên không đổi được tên trên tờ khai.',
    });
  });

  it('cập nhật đại lý đang gán: tên ngắn không đổi thì giữ nhãn đã lưu', () => {
    expect(planAgencyWrite({
      action: 'update',
      input: input({ shortName: 'FCL', fullName: 'Công ty TNHH Tên Mới Việt Nam' }),
      current: entry({ usageCount: 1, shortName: 'FCL', label: 'FCL' }),
      existing: [],
    })).toMatchObject({
      ok: true,
      value: { label: 'FCL', fullName: 'Công ty TNHH Tên Mới Việt Nam' },
    });
  });

  it('cập nhật dữ liệu cũ chưa có MST: được để trống MST, nhưng MST đưa vào phải hợp lệ', () => {
    const current = entry({ taxCode: '', fullName: '', label: 'FCL', shortName: 'FCL' });
    expect(planAgencyWrite({
      action: 'update', input: input({ taxCode: '', fullName: '', shortName: 'FCL' }), current, existing: [],
    })).toMatchObject({ ok: true, value: { taxCode: '' } });
    expect(planAgencyWrite({
      action: 'update', input: input({ taxCode: '123', shortName: 'FCL' }), current, existing: [],
    })).toEqual(invalidTax);
  });

  it('cập nhật dữ liệu đã có MST: không được xoá MST', () => {
    expect(planAgencyWrite({
      action: 'update', input: input({ taxCode: '' }), current: entry(), existing: [],
    })).toEqual(invalidTax);
  });

  it('cập nhật: tên đầy đủ chỉ bắt buộc khi bản ghi đã có tên đầy đủ', () => {
    expect(planAgencyWrite({
      action: 'update', input: input({ fullName: '' }), current: entry(), existing: [],
    })).toEqual({
      ok: false,
      statusCode: 400,
      code: 'invalid_request',
      message: 'Nhập tên đại lý.',
    });
    expect(planAgencyWrite({
      action: 'update',
      input: input({ fullName: '', shortName: 'FCL' }),
      current: entry({ taxCode: '', fullName: '', shortName: 'FCL', label: 'FCL' }),
      existing: [],
    })).toMatchObject({ ok: true });
  });

  it('xóa đại lý đang gán bị từ chối kèm usageCount', () => {
    expect(planAgencyWrite({ action: 'delete', current: entry({ usageCount: 3 }) })).toEqual({
      ok: false,
      statusCode: 409,
      code: 'hq_agency_in_use',
      message: 'Đại lý đang gán cho 3 MST. Gỡ đại lý khỏi các MST đó rồi mới xóa được.',
      details: { usageCount: 3 },
    });
  });

  it.each(['update', 'delete'])('%s id không tồn tại trả 404 not_found', (action) => {
    expect(planAgencyWrite({ action, input: input(), current: null, existing: [] })).toEqual({
      ok: false,
      statusCode: 404,
      code: 'not_found',
      message: 'Không tìm thấy đại lý.',
    });
  });
});
