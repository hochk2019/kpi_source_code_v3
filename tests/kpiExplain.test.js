import { describe, expect, it } from 'vitest';

import { computeKPI, DEFAULT_RULES } from '../packages/domain/src/reportingKpiComputation.js';
import { explainKPI } from '../packages/domain/src/kpiExplain.js';

// Ky vong tinh tay tu defaultRules.js:
// group1 (E11...): base 0.2, perItem 0.1 — group2 (E41...): base 0.2, perItem 0.15
// group3 (A11...): base 0.2, perItem 0.2 — license: mac dinh 0.3, ZB02 0.4, ZB03 0.2,
// loai toan cuc ZN02/HDGC; G&B loai ZB02+ZB03 — co: bat, phang 0.3, moi dong 0.05.

const sumParts = (parts) => Math.round((parts.reduce((acc, p) => acc + p.points, 0) + Number.EPSILON) * 10) / 10;

const expectPts = (actual, expected) => expect(actual).toBeCloseTo(expected, 10);

const expectConsistent = (row, rules = DEFAULT_RULES) => {
  const out = explainKPI(row, rules);
  expect(out.total).toBe(computeKPI(row, rules));
  expect(sumParts(out.parts)).toBe(computeKPI(row, rules));
  for (const part of out.parts) {
    expect(['base', 'items', 'licenses', 'co', 'channel']).toContain(part.key);
    expect(typeof part.label).toBe('string');
    expect(part.points).not.toBe(0);
  }
  const keys = out.parts.map((p) => p.key);
  const order = ['base', 'items', 'licenses', 'co', 'channel'];
  expect(keys).toEqual([...keys].sort((a, b) => order.indexOf(a) - order.indexOf(b)));
  return out;
};

describe('domain/kpiExplain: explainKPI', () => {
  it('nhom co bac muc hang per_item: base + items', () => {
    // base 0.2 + 25 x 0.2 = 5.2
    const out = expectConsistent({ loaiHinh: 'A11', num_items: 25 });
    expect(out.total).toBe(5.2);
    expect(out.parts).toHaveLength(2);
    expect(out.parts[0]).toMatchObject({ key: 'base', label: 'Điểm gốc nhóm Nhóm 3' });
    expectPts(out.parts[0].points, 0.2);
    expect(out.parts[1]).toMatchObject({ key: 'items', label: 'Mục hàng' });
    expectPts(out.parts[1].points, 5);
    expect(out.parts[1].detail).toMatchObject({ items: 25 });
  });

  it('nhom theo bac (tiers): items tinh theo bac cao nhat', () => {
    const base = DEFAULT_RULES.groups.group3;
    const rules = {
      ...DEFAULT_RULES,
      groups: {
        ...DEFAULT_RULES.groups,
        group3: { ...base, perItem: 0, tierMode: 'highest', tiers: [{ from: 1, to: 9, add: 1 }, { from: 10, add: 5 }] },
      },
    };
    // base 0.2 + bac 12 muc = 5 → 5.2
    const out = expectConsistent({ loaiHinh: 'A11', num_items: 12 }, rules);
    expect(out.total).toBe(5.2);
    expectPts(out.parts[1].points, 5);
  });

  it('nhom khong co muc hang: chi con phan base, items 0 diem bi loai', () => {
    const out = expectConsistent({ loaiHinh: 'A11', num_items: 0 });
    expect(out.total).toBe(0.2);
    expect(out.parts).toHaveLength(1);
    expect(out.parts[0].key).toBe('base');
  });

  it('ma giay phep co mot ma bi loai: licenses chi tinh ma con lai', () => {
    // base 0.2 + 3 x 0.1 + (ZB02 0.4 + ZC01 0.3; ZN02 bi loai) = 0.2 + 0.3 + 0.7 = 1.2
    const out = expectConsistent({ loaiHinh: 'E11', num_items: 3, licenseCodes: ['ZB02', 'ZN02', 'ZC01'] });
    expect(out.total).toBe(1.2);
    const lic = out.parts.find((p) => p.key === 'licenses');
    expect(lic).toMatchObject({ label: 'Giấy phép' });
    expectPts(lic.points, 0.7);
    expect(lic.detail).toMatchObject({ counted: 2 });
  });

  it('to khai da doi chiếu het ma: khong co phan licenses', () => {
    // stamped row, toan bo ma bi doi chieu mat → 0 diem giay phep (khong roi ve nguon khac)
    const row = { loaiHinh: 'E11', num_items: 1, licenseReconciled: true, licenseSourceCodes: ['ZB02'], licenseCodes: [] };
    const out = expectConsistent(row);
    expect(out.total).toBe(0.3);
    expect(out.parts.map((p) => p.key)).toEqual(['base', 'items']);
  });

  it('dem giay phep truc tiep: licenses = so luong x diem mac dinh', () => {
    // base 0.2 + 2 x 0.3 = 0.8
    const out = expectConsistent({ loaiHinh: 'E11', licenses: 2 });
    expect(out.total).toBe(0.8);
    const lic = out.parts.find((p) => p.key === 'licenses');
    expectPts(lic.points, 0.6);
    expect(lic.detail).toMatchObject({ counted: 2 });
  });

  it('C/O chi co co: phan co la diem phang', () => {
    // base 0.2 + co phang 0.3 = 0.5
    const out = expectConsistent({ loaiHinh: 'E41', num_items: 0, has_co: true });
    expect(out.total).toBe(0.5);
    const co = out.parts.find((p) => p.key === 'co');
    expect(co).toMatchObject({ label: 'C/O' });
    expectPts(co.points, 0.3);
  });

  it('C/O theo dong: phan co gom diem phang cong diem dong', () => {
    // base 0.2 + (0.3 + 4 x 0.05) = 0.7
    const out = expectConsistent({ loaiHinh: 'E41', num_items: 0, co_line_count: 4 });
    expect(out.total).toBe(0.7);
    const co = out.parts.find((p) => p.key === 'co');
    expectPts(co.points, 0.5);
    expect(co.detail).toMatchObject({ lines: 4 });
  });

  it('khong khop nhom nao: khong co base/items, van tinh licenses', () => {
    // ZZ99 khong thuoc nhom nao → chi ZB02 0.4
    const out = expectConsistent({ loaiHinh: 'ZZ99', num_items: 5, licenseCodes: ['ZB02'] });
    expect(out.total).toBe(0.4);
    expect(out.parts.map((p) => p.key)).toEqual(['licenses']);
  });

  it('to khai khong diem: parts rong va total 0', () => {
    const out = explainKPI({ loaiHinh: 'ZZ99' }, DEFAULT_RULES);
    expect(out.total).toBe(0);
    expect(out.parts).toEqual([]);
  });

  it('tat cac phan cung luc: dung thu tu base, items, licenses, co', () => {
    // base 0.2 + items 10 x 0.2 + lic (0.4 + 0.2) + co (0.3 + 2 x 0.05) = 0.2 + 2 + 0.6 + 0.4 = 3.2
    const row = { loaiHinh: 'A11', num_items: 10, licenseCodes: ['ZB02', 'ZB03'], has_co: true, co_line_count: 2 };
    const out = expectConsistent(row);
    expect(out.total).toBe(3.2);
    expect(out.parts.map((p) => p.key)).toEqual(['base', 'items', 'licenses', 'co']);
    [0.2, 2, 0.6, 0.4].forEach((pts, i) => expectPts(out.parts[i].points, pts));
  });

  it('phan luồng vàng: phần channel sau C/O (lô I14)', () => {
    const rules = {
      ...DEFAULT_RULES,
      bonuses: {
        ...DEFAULT_RULES.bonuses,
        channel: { enabled: true, xanh: 0, vang: 0.1, do: 0 },
      },
    };
    const row = { loaiHinh: 'E11', num_items: 1, customs_channel: 'vang' };
    const out = explainKPI(row, rules);
    const coIndex = out.parts.findIndex((p) => p.key === 'co');
    const channelPart = out.parts.find((p) => p.key === 'channel');
    expect(channelPart).toMatchObject({ label: 'Phân luồng Vàng', points: 0.1 });
    if (coIndex >= 0) {
      expect(out.parts.indexOf(channelPart)).toBeGreaterThan(coIndex);
    }
    const zeroRules = {
      ...rules,
      bonuses: { ...rules.bonuses, channel: { ...rules.bonuses.channel, vang: 0 } },
    };
    expect(explainKPI(row, zeroRules).parts.find((p) => p.key === 'channel')).toBeUndefined();
  });

  it('dai ly bi loai ma: licenses khong tinh ma do', () => {
    // nhu test computeKPI co san: G&B loai ZB02+ZB03 → chi ZC01 0.3; base 0.2 + items 0.3 → 0.8
    const row = { loaiHinh: 'E11', num_items: 3, licenseCodes: ['ZB02', 'ZB03', 'ZC01'], agency: 'G&B' };
    const out = expectConsistent(row);
    expect(out.total).toBe(0.8);
    const lic = out.parts.find((p) => p.key === 'licenses');
    expectPts(lic.points, 0.3);
    expect(lic.detail).toMatchObject({ counted: 1 });
  });
});
