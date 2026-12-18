import { describe, expect, it } from 'vitest';

import {
  buildDefaultSlipCatalog,
  computeCatalogSlipPoints,
  diffSlipCatalog,
  formatSlipPoints,
  normalizeSlipCatalog,
  restoreSlipCatalog,
  slipFullLabel,
  slipTypeOf,
  validateSlipCatalog,
} from '../packages/domain/src/slipCatalog.js';
import { MANAGER_ROLE, ADMIN_ROLE, TEAM_LEAD_ROLE, DEFAULT_ROLE, PERMISSION_LABELS, getPermissionTemplate } from '../packages/domain/src/accountRoles.js';

describe('slipCatalog domain (spec slip-type-catalog Lô S)', () => {
  it('S1 buildDefaultSlipCatalog({})', () => {
    const catalog = buildDefaultSlipCatalog({});
    expect(catalog.groups.map((g) => g.key)).toEqual(['cancel', 'correction', 'support', 'tax', 'attitude']);
    expect(catalog.types).toHaveLength(16);
    const cancelStaff = slipTypeOf(catalog, 'cancel_staff');
    expect(cancelStaff).toMatchObject({
      unit: -1.5,
      fault: 'staff',
      needsDeclaration: true,
      deductDeclarationPoints: true,
      system: true,
      status: 'active',
    });
    const teamwork = slipTypeOf(catalog, 'teamwork');
    expect(teamwork).toMatchObject({ kind: 'grade', unit: null });
  });

  it('S2 buildDefaultSlipCatalog with category overrides', () => {
    const catalog = buildDefaultSlipCatalog({
      categories: {
        support_fixed: { defaultUnit: 7.25 },
        license_support: { licensePoints: { ZB02: 3 } },
      },
    });
    expect(slipTypeOf(catalog, 'support_fixed').unit).toBe(7.25);
    expect(slipTypeOf(catalog, 'license_zb02').unit).toBe(3);
  });

  it('S3 slipFullLabel', () => {
    const catalog = buildDefaultSlipCatalog({});
    expect(slipFullLabel(catalog, slipTypeOf(catalog, 'cancel_staff'))).toBe('Huỷ tờ khai (do lỗi nhân viên)');
    expect(slipFullLabel(catalog, slipTypeOf(catalog, 'teamwork'))).toBe('Tinh thần hoạt động nhóm');
  });

  it('S4 diff rename support_misc', () => {
    const before = buildDefaultSlipCatalog({});
    const after = normalizeSlipCatalog({
      ...before,
      types: before.types.map((t) =>
        t.key === 'support_misc' ? { ...t, name: 'Hỗ trợ việc khác' } : t,
      ),
    });
    expect(diffSlipCatalog(before, after)).toEqual([
      'Đổi tên: Hỗ trợ · Hỗ trợ khác → Hỗ trợ việc khác',
    ]);
  });

  it('S5 diff unit cancel_staff', () => {
    const before = buildDefaultSlipCatalog({});
    const after = normalizeSlipCatalog({
      ...before,
      types: before.types.map((t) => (t.key === 'cancel_staff' ? { ...t, unit: -2 } : t)),
    });
    expect(diffSlipCatalog(before, after)).toEqual([
      'Mức: Huỷ tờ khai · Do lỗi nhân viên −1,5 → −2',
    ]);
  });

  it('S6 diff add custom type', () => {
    const before = buildDefaultSlipCatalog({});
    const after = normalizeSlipCatalog({
      ...before,
      types: [
        ...before.types,
        {
          key: 'custom-test-1',
          category: 'custom-test-1',
          group: 'support',
          name: 'Đào tạo nhân viên mới',
          kind: 'quantity',
          unit: 1,
          extraUnit: null,
          licenseCode: null,
          needsDeclaration: false,
          fault: null,
          noteRequired: false,
          deductDeclarationPoints: false,
          system: false,
          status: 'active',
          order: 99,
          aliases: [],
        },
      ],
    });
    expect(diffSlipCatalog(before, after)).toEqual(['Thêm: Hỗ trợ · Đào tạo nhân viên mới (+1 mỗi lần)']);
  });

  it('S7 diff archive license_zb99', () => {
    const before = buildDefaultSlipCatalog({});
    const after = normalizeSlipCatalog({
      ...before,
      types: before.types.map((t) => (t.key === 'license_zb99' ? { ...t, status: 'archived' } : t)),
    });
    expect(diffSlipCatalog(before, after)).toEqual(['Ngừng dùng: Hỗ trợ · Xin giấy phép khác']);
  });

  it('S8 diff add group and unit change', () => {
    const before = buildDefaultSlipCatalog({});
    const after = normalizeSlipCatalog({
      ...before,
      groups: [
        ...before.groups,
        { key: 'group-train', name: 'Đào tạo', order: 5, system: false },
      ],
      types: before.types.map((t) =>
        t.key === 'support_dynamic' ? { ...t, unit: 0.3 } : t,
      ),
    });
    expect(diffSlipCatalog(before, after)).toEqual([
      'Thêm nhóm: Đào tạo',
      'Mức: Hỗ trợ · Thông quan luồng vàng, đỏ +0,25 → +0,3',
    ]);
  });

  it('S9 validate system_type_locked on needsDeclaration', () => {
    const before = buildDefaultSlipCatalog({});
    const after = normalizeSlipCatalog({
      ...before,
      types: before.types.map((t) =>
        t.key === 'cancel_staff' ? { ...t, needsDeclaration: false } : t,
      ),
    });
    expect(() => validateSlipCatalog(before, after, { usageByKey: {} })).toThrowError(
      expect.objectContaining({ code: 'system_type_locked' }),
    );
  });

  it('S10 validate duplicate_type_name in group', () => {
    const before = buildDefaultSlipCatalog({});
    const after = normalizeSlipCatalog({
      ...before,
      types: [
        ...before.types,
        {
          key: 'custom-dup',
          category: 'custom-dup',
          group: 'cancel',
          name: 'do lỗi NHÂN viên ',
          kind: 'quantity',
          unit: 1,
          extraUnit: null,
          licenseCode: null,
          needsDeclaration: false,
          fault: null,
          noteRequired: false,
          deductDeclarationPoints: false,
          system: false,
          status: 'active',
          order: 99,
          aliases: [],
        },
      ],
    });
    expect(() => validateSlipCatalog(before, after, { usageByKey: {} })).toThrowError(
      expect.objectContaining({ code: 'duplicate_type_name' }),
    );
  });

  it('S11 validate type_in_use vs usage 0', () => {
    const before = buildDefaultSlipCatalog({});
    const custom = {
      key: 'custom-x',
      category: 'custom-x',
      group: 'support',
      name: 'Loại thử',
      kind: 'quantity',
      unit: 1,
      extraUnit: null,
      licenseCode: null,
      needsDeclaration: false,
      fault: null,
      noteRequired: false,
      deductDeclarationPoints: false,
      system: false,
      status: 'active',
      order: 99,
      aliases: [],
    };
    const withCustom = normalizeSlipCatalog({ ...before, types: [...before.types, custom] });
    const removed = normalizeSlipCatalog({
      ...withCustom,
      types: withCustom.types.filter((t) => t.key !== 'custom-x'),
    });
    expect(() => validateSlipCatalog(withCustom, removed, { usageByKey: { 'custom-x': 3 } })).toThrowError(
      expect.objectContaining({ code: 'type_in_use' }),
    );
    expect(() => validateSlipCatalog(withCustom, removed, { usageByKey: { 'custom-x': 0 } })).not.toThrow();
  });

  it('S12 validate group_not_empty vs empty custom group', () => {
    const before = buildDefaultSlipCatalog({});
    const withGroup = normalizeSlipCatalog({
      ...before,
      groups: [...before.groups, { key: 'group-empty', name: 'Nhóm trống', order: 6, system: false }],
    });
    const dropTypes = normalizeSlipCatalog({
      ...withGroup,
      groups: withGroup.groups.filter((g) => g.key !== 'support'),
    });
    expect(() => validateSlipCatalog(withGroup, dropTypes, { usageByKey: {} })).toThrowError(
      expect.objectContaining({ code: 'group_not_empty' }),
    );
    const dropEmpty = normalizeSlipCatalog({
      ...withGroup,
      groups: withGroup.groups.filter((g) => g.key !== 'group-empty'),
    });
    expect(() => validateSlipCatalog(withGroup, dropEmpty, { usageByKey: {} })).not.toThrow();
  });

  it('S13 validate invalid_unit', () => {
    const before = buildDefaultSlipCatalog({});
    for (const unit of [1.234, -1000.5]) {
      const after = normalizeSlipCatalog({
        ...before,
        types: before.types.map((t) => (t.key === 'support_fixed' ? { ...t, unit } : t)),
      });
      expect(() => validateSlipCatalog(before, after, { usageByKey: {} })).toThrowError(
        expect.objectContaining({ code: 'invalid_unit' }),
      );
    }
  });

  it('S14 restore keeps used custom type archived', () => {
    const current = buildDefaultSlipCatalog({});
    const custom = {
      key: 'custom-x',
      category: 'custom-x',
      group: 'support',
      name: 'Loại đã dùng',
      kind: 'quantity',
      unit: 1,
      extraUnit: null,
      licenseCode: null,
      needsDeclaration: false,
      fault: null,
      noteRequired: false,
      deductDeclarationPoints: false,
      system: false,
      status: 'active',
      order: 99,
      aliases: [],
    };
    const currentWith = normalizeSlipCatalog({ ...current, types: [...current.types, custom] });
    const restored = restoreSlipCatalog(currentWith, buildDefaultSlipCatalog({}), { usageByKey: { 'custom-x': 1 } });
    expect(slipTypeOf(restored, 'custom-x')).toMatchObject({ status: 'archived' });
    expect(restored.types.filter((t) => t.system)).toHaveLength(16);
  });

  it('S26 báo cáo: nhãn danh mục và fault staff loại tự tạo', async () => {
    const { buildReportData } = await import('../packages/domain/src/reportingLegacyMath.js');
    const { buildErrorRates } = await import('../src/components/reporting/adjustments/adjustmentsStats.js');
    const catalog = normalizeSlipCatalog({
      ...buildDefaultSlipCatalog({}),
      types: [
        ...buildDefaultSlipCatalog({}).types.map((t) =>
          t.key === 'support_misc' ? { ...t, name: 'Hỗ trợ việc khác' } : t,
        ),
        {
          key: 'custom-fault',
          category: 'custom-fault',
          group: 'support',
          name: 'Lỗi thử',
          kind: 'quantity',
          unit: -1,
          extraUnit: null,
          licenseCode: null,
          needsDeclaration: false,
          fault: 'staff',
          noteRequired: false,
          deductDeclarationPoints: false,
          system: false,
          status: 'active',
          order: 130,
          aliases: [],
        },
      ],
    });
    const adjustments = [
      {
        id: 'a1',
        category: 'support_misc',
        month: '2026-11',
        status: 'approved',
        staffName: 'Lan',
        teamName: 'T1',
        quantity: 1,
        totalPoints: 1,
      },
      {
        id: 'a2',
        category: 'custom-fault',
        month: '2026-11',
        status: 'approved',
        staffName: 'Lan',
        teamName: 'T1',
        quantity: 2,
        totalPoints: -2,
      },
    ];
    const report = buildReportData([], {
      roster: { version: 1, teams: [], memberships: [] },
      rules: {},
      from: '2026-11-01',
      to: '2026-11-30',
      adjustments,
      slipCatalog: catalog,
    });
    const misc = report.adjustments.list.find((e) => e.category === 'support_misc');
    expect(misc.label).toBe('Hỗ trợ (hỗ trợ việc khác)');
    const rates = buildErrorRates({
      list: adjustments,
      rows: [{ key: 'lan', name: 'Lan', stats: { decls: 100 } }],
      by: 'staff',
      catalog,
    });
    expect(rates.total.staffErrors).toBe(2);
  });

  it('S30 support_misc chế độ fixed giữ 10 điểm', () => {
    const settings = { categories: { support_misc: { defaultMode: 'fixed', modeUnits: { fixed: 10 } } } };
    const catalog = buildDefaultSlipCatalog(settings);
    const result = computeCatalogSlipPoints({
      optionKey: 'support_misc',
      quantity: 5,
      settings,
      catalog,
      mode: 'fixed',
    });
    expect(result).toMatchObject({ ok: true, totalPoints: 10, quantity: 1, mode: 'fixed' });
  });

  it('S29 adjustManageTypes permission templates', () => {
    expect(getPermissionTemplate(MANAGER_ROLE).adjustManageTypes).toBe(true);
    expect(getPermissionTemplate(ADMIN_ROLE).adjustManageTypes).toBe(true);
    expect(getPermissionTemplate(TEAM_LEAD_ROLE).adjustManageTypes).toBe(false);
    expect(getPermissionTemplate(DEFAULT_ROLE).adjustManageTypes).toBe(false);
    expect(PERMISSION_LABELS.adjustManageTypes).toBe('Quản lý danh mục phiếu điểm');
  });

  it('formatSlipPoints vi-VN minus', () => {
    expect(formatSlipPoints(-1.5)).toBe('−1,5');
    expect(formatSlipPoints(0.25, { plusPositive: true })).toBe('+0,25');
  });
});