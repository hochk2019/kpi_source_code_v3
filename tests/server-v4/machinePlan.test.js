import { describe, expect, it } from 'vitest';

import { planMachineUpdate } from '../../server-v4/src/modules/ecus-operators/machinePlan.ts';

const ROSTER = ['Nguyễn Văn Học', 'Đặng Thu Hà', 'Lê Thị Thanh'];

function expectHttpError(fn, statusCode, code, message) {
  let caught = null;
  try {
    fn();
  } catch (error) {
    caught = error;
  }
  expect(caught).not.toBeNull();
  expect(caught.statusCode).toBe(statusCode);
  expect(caught.code).toBe(code);
  if (message) {
    expect(caught.message).toBe(message);
  }
}

describe('planMachineUpdate (design 5.2)', () => {
  it('pcName rong sau chuan hoa: 400 invalid_request "Thiếu tên máy."', () => {
    expectHttpError(() => planMachineUpdate({ pcName: '   ', kind: 'external' }, ROSTER), 400, 'invalid_request', 'Thiếu tên máy.');
  });

  it('kind khong thuoc bon loai: 400 "Loại máy không hợp lệ."', () => {
    expectHttpError(() => planMachineUpdate({ pcName: 'mrhoc', kind: 'printer' }, ROSTER), 400, 'invalid_request', 'Loại máy không hợp lệ.');
  });

  it('kind staff khong co nguoi phu trach: 400', () => {
    expectHttpError(
      () => planMachineUpdate({ pcName: 'MRHOC', kind: 'staff', owners: [] }, ROSTER),
      400,
      'invalid_request',
      'Máy của nhân viên cần ít nhất một người phụ trách.',
    );
  });

  it('kind external co owners: owners bi bo, khong loi', () => {
    const plan = planMachineUpdate(
      { pcName: 'pg3-pc', kind: 'external', owners: [{ staffName: 'Ai đó', effectiveFrom: '', effectiveTo: '' }] },
      ROSTER,
    );
    expect(plan).toEqual({ pcName: 'PG3-PC', kind: 'external', note: '', owners: [] });
  });

  it('kind shared co owners: owners bi bo nhu external (T12)', () => {
    const plan = planMachineUpdate(
      { pcName: 'MRONE', kind: 'shared', note: ' máy chung ', owners: [{ staffName: 'Nguyễn Văn Học', effectiveFrom: '', effectiveTo: '' }] },
      ROSTER,
    );
    expect(plan).toEqual({ pcName: 'MRONE', kind: 'shared', note: 'máy chung', owners: [] });
  });

  it('kind pending: hop le, owners rong', () => {
    expect(planMachineUpdate({ pcName: 'NEWPC', kind: 'pending' }, ROSTER).owners).toEqual([]);
  });

  it('nguoi phu trach khong co trong Tổ đội: 400 unknown_staff', () => {
    expectHttpError(
      () => planMachineUpdate({ pcName: 'MRX', kind: 'staff', owners: [{ staffName: 'Trần Không Có', effectiveFrom: '', effectiveTo: '' }] }, ROSTER),
      400,
      'unknown_staff',
      'Không tìm thấy nhân viên Trần Không Có trong Tổ đội.',
    );
  });

  it('ngay khong dung yyyy-mm-dd: 400 "Ngày của người phụ trách máy <máy> không hợp lệ."', () => {
    expectHttpError(
      () => planMachineUpdate({ pcName: 'MRHOC', kind: 'staff', owners: [{ staffName: 'Nguyễn Văn Học', effectiveFrom: '01/12/2026', effectiveTo: '' }] }, ROSTER),
      400,
      'invalid_request',
      'Ngày của người phụ trách máy MRHOC không hợp lệ.',
    );
  });

  it('ngay khong co that (2026-02-30): 400', () => {
    expectHttpError(
      () => planMachineUpdate({ pcName: 'MRHOC', kind: 'staff', owners: [{ staffName: 'Nguyễn Văn Học', effectiveFrom: '2026-02-30', effectiveTo: '' }] }, ROSTER),
      400,
      'invalid_request',
    );
  });

  it('effective_to truoc effective_from: 400', () => {
    expectHttpError(
      () => planMachineUpdate({ pcName: 'MRHOC', kind: 'staff', owners: [{ staffName: 'Nguyễn Văn Học', effectiveFrom: '2026-12-01', effectiveTo: '2026-11-30' }] }, ROSTER),
      400,
      'invalid_request',
      'Ngày của người phụ trách máy MRHOC không hợp lệ.',
    );
  });

  it('hai khoang trung ngay: 409 machine_owner_overlap, cau neu may va hai khoang dd/mm/yyyy', () => {
    expectHttpError(
      () =>
        planMachineUpdate(
          {
            pcName: 'MRHOC',
            kind: 'staff',
            owners: [
              { staffName: 'Nguyễn Văn Học', effectiveFrom: '', effectiveTo: '2026-11-30' },
              { staffName: 'Lê Thị Thanh', effectiveFrom: '2026-11-30', effectiveTo: '' },
            ],
          },
          ROSTER,
        ),
      409,
      'machine_owner_overlap',
      'Máy MRHOC có hai người phụ trách trùng ngày: …–30/11/2026 và 30/11/2026–….',
    );
  });

  it('hai khoang noi tiep khong trung: hop le, ten luu theo cach viet trong Tổ đội', () => {
    const plan = planMachineUpdate(
      {
        pcName: ' mrhoc ',
        kind: 'staff',
        owners: [
          { staffName: 'nguyen van hoc', effectiveFrom: '', effectiveTo: '2026-11-30' },
          { staffName: 'LÊ THỊ THANH', effectiveFrom: '2026-12-01', effectiveTo: '' },
        ],
      },
      ROSTER,
    );
    expect(plan).toEqual({
      pcName: 'MRHOC',
      kind: 'staff',
      note: '',
      owners: [
        { staffName: 'Nguyễn Văn Học', effectiveFrom: '', effectiveTo: '2026-11-30' },
        { staffName: 'Lê Thị Thanh', effectiveFrom: '2026-12-01', effectiveTo: '' },
      ],
    });
  });
});
