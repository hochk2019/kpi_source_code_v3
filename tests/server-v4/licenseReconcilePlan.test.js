import { describe, expect, it } from 'vitest';

import { classifyLicenseReconcile } from '../../server-v4/src/modules/declarations/licenseReconcilePlan.ts';

// kpi-reconcile-and-rules B1 (design 4.1): bang phan lop 13 dong.
// Bo quy tac cua bang 3.1: loai tru ma AA01 toan cuc; loai tru BB02 cho dai ly HQ BAC NINH.
const RULE_SET = {
  id: 'r',
  updatedAt: '2026-12-02T00:00:00.000Z',
  license: {
    defaultPoints: 1,
    codePoints: [],
    exclude: {
      codes: ['AA01'],
      agencies: [{ agency: 'HQ BAC NINH', codes: ['BB02'] }],
    },
  },
};

function makeCandidate(overrides = {}) {
  return {
    id: 'id-1',
    key: '108875275500_',
    declaration_no: '108875275500',
    declared_at: '2026-11-10',
    tax_code: '2300944637',
    agency_text: '',
    reviewed: false,
    license_count: 1,
    source_codes: ['AA01'],
    excluded_codes: [],
    rule_stamp: '',
    ...overrides,
  };
}

function makeOptions(overrides = {}) {
  return {
    mode: 'period',
    ruleSet: RULE_SET,
    activeStamp: 'r@2',
    applyFrom: '',
    includeManual: false,
    includeReviewed: false,
    ...overrides,
  };
}

function classifyOne(candidate, options) {
  return classifyLicenseReconcile([candidate], makeOptions(options));
}

describe('classifyLicenseReconcile — bang 4.1', () => {
  it('dong 1: source rong -> skippedNoSource', () => {
    const plan = classifyOne(makeCandidate({ source_codes: [], license_count: 0 }));
    expect(plan.skippedNoSource).toBe(1);
    expect(plan.willChange).toEqual([]);
    expect(plan.willStamp).toEqual([]);
  });

  it('dong 2: reviewed va khong includeReviewed -> skippedReviewed', () => {
    const plan = classifyOne(makeCandidate({ reviewed: true }));
    expect(plan.skippedReviewed).toBe(1);
    expect(plan.willChange).toEqual([]);
  });

  it('dong 3: reviewed nhung mode backfill + includeReviewed -> willChange, after excluded [AA01], count 0', () => {
    const plan = classifyOne(makeCandidate({ reviewed: true }), {
      mode: 'backfill',
      includeReviewed: true,
    });
    expect(plan.willChange).toHaveLength(1);
    expect(plan.willChange[0].afterExcluded).toEqual(['AA01']);
    expect(plan.willChange[0].afterCount).toBe(0);
    expect(plan.willChange[0].beforeCount).toBe(1);
  });

  it('dong 4: stamp manual va khong includeManual -> skippedManual', () => {
    const plan = classifyOne(makeCandidate({ rule_stamp: 'manual' }));
    expect(plan.skippedManual).toBe(1);
    expect(plan.willChange).toEqual([]);
  });

  it('dong 5: stamp manual + includeManual -> willChange, overrodeManual true', () => {
    const plan = classifyOne(makeCandidate({ rule_stamp: 'manual' }), { includeManual: true });
    expect(plan.willChange).toHaveLength(1);
    expect(plan.willChange[0].overrodeManual).toBe(true);
  });

  it('dong 6: source [AA01,CC03] chua doi chieu -> willChange, after excluded [AA01], count 1', () => {
    const plan = classifyOne(
      makeCandidate({ source_codes: ['AA01', 'CC03'], excluded_codes: [], license_count: 2 }),
    );
    expect(plan.willChange).toHaveLength(1);
    expect(plan.willChange[0].afterExcluded).toEqual(['AA01']);
    expect(plan.willChange[0].afterCount).toBe(1);
    expect(plan.willChange[0].overrodeManual).toBe(false);
  });

  it('dong 7: ma da dung, stamp rong -> willStamp', () => {
    const plan = classifyOne(
      makeCandidate({ source_codes: ['AA01', 'CC03'], excluded_codes: ['AA01'], license_count: 1 }),
    );
    expect(plan.willStamp).toHaveLength(1);
    expect(plan.willStamp[0].stampOnly).toBe(true);
    expect(plan.willChange).toEqual([]);
  });

  it('dong 8: ma da dung, stamp trung activeStamp -> alreadyCurrent', () => {
    const plan = classifyOne(
      makeCandidate({
        source_codes: ['AA01', 'CC03'],
        excluded_codes: ['AA01'],
        license_count: 1,
        rule_stamp: 'r@2',
      }),
    );
    expect(plan.alreadyCurrent).toBe(1);
    expect(plan.willStamp).toEqual([]);
    expect(plan.willChange).toEqual([]);
  });

  it('dong 9: ma da dung, stamp cu hon -> willStamp', () => {
    const plan = classifyOne(
      makeCandidate({
        source_codes: ['AA01', 'CC03'],
        excluded_codes: ['AA01'],
        license_count: 1,
        rule_stamp: 'r@1',
      }),
    );
    expect(plan.willStamp).toHaveLength(1);
  });

  it('dong 10: quy tac cu tung loai tru CC03, quy tac nay khong -> willChange, after excluded [], count 1', () => {
    const plan = classifyOne(
      makeCandidate({
        source_codes: ['CC03'],
        excluded_codes: ['CC03'],
        license_count: 0,
        rule_stamp: 'r@1',
      }),
    );
    expect(plan.willChange).toHaveLength(1);
    expect(plan.willChange[0].afterExcluded).toEqual([]);
    expect(plan.willChange[0].afterCount).toBe(1);
    expect(plan.willChange[0].beforeExcluded).toEqual(['CC03']);
    expect(plan.willChange[0].beforeCount).toBe(0);
  });

  it('dong 11: rule_change, ngay khai truoc applyFrom -> skippedBeforeApplyFrom', () => {
    const plan = classifyOne(makeCandidate({ declared_at: '2026-10-31' }), {
      mode: 'rule_change',
      applyFrom: '2026-11-01',
    });
    expect(plan.skippedBeforeApplyFrom).toBe(1);
    expect(plan.willChange).toEqual([]);
  });

  it('dong 12: rule_change, ngay khai bang applyFrom -> willChange', () => {
    const plan = classifyOne(makeCandidate({ declared_at: '2026-11-01' }), {
      mode: 'rule_change',
      applyFrom: '2026-11-01',
    });
    expect(plan.willChange).toHaveLength(1);
  });

  it('dong 13: rule_change, applyFrom rong thi khong bo qua theo ngay -> willChange', () => {
    const plan = classifyOne(makeCandidate({ declared_at: '2026-10-31' }), {
      mode: 'rule_change',
      applyFrom: '',
    });
    expect(plan.willChange).toHaveLength(1);
  });
});

describe('classifyLicenseReconcile — tinh chat bo sung', () => {
  it('tong cac lop bang so ung vien voi danh sach hon hop 20 to', () => {
    const candidates = [];
    // 3 to khong co ma nguon
    for (let i = 0; i < 3; i += 1) {
      candidates.push(makeCandidate({ id: `nos-${i}`, source_codes: [], license_count: 0 }));
    }
    // 3 to da duyet
    for (let i = 0; i < 3; i += 1) {
      candidates.push(makeCandidate({ id: `rev-${i}`, reviewed: true }));
    }
    // 3 to sua tay
    for (let i = 0; i < 3; i += 1) {
      candidates.push(makeCandidate({ id: `man-${i}`, rule_stamp: 'manual' }));
    }
    // 3 to da current
    for (let i = 0; i < 3; i += 1) {
      candidates.push(
        makeCandidate({
          id: `cur-${i}`,
          source_codes: ['AA01', 'CC03'],
          excluded_codes: ['AA01'],
          license_count: 1,
          rule_stamp: 'r@2',
        }),
      );
    }
    // 3 to chi can dong dau
    for (let i = 0; i < 3; i += 1) {
      candidates.push(
        makeCandidate({
          id: `stp-${i}`,
          source_codes: ['AA01', 'CC03'],
          excluded_codes: ['AA01'],
          license_count: 1,
          rule_stamp: 'r@1',
        }),
      );
    }
    // 5 to can doi chieu
    for (let i = 0; i < 5; i += 1) {
      candidates.push(makeCandidate({ id: `chg-${i}` }));
    }

    const plan = classifyLicenseReconcile(candidates, makeOptions());
    const total =
      plan.willChange.length +
      plan.willStamp.length +
      plan.skippedNoSource +
      plan.skippedReviewed +
      plan.skippedManual +
      plan.skippedBeforeApplyFrom +
      plan.alreadyCurrent;
    expect(candidates).toHaveLength(20);
    expect(total).toBe(20);
    expect(plan.skippedNoSource).toBe(3);
    expect(plan.skippedReviewed).toBe(3);
    expect(plan.skippedManual).toBe(3);
    expect(plan.alreadyCurrent).toBe(3);
    expect(plan.willStamp).toHaveLength(3);
    expect(plan.willChange).toHaveLength(5);
  });

  it('willChange giu nguyen thu tu dau vao', () => {
    const candidates = [
      makeCandidate({ id: 'z-last-alphabet', declaration_no: '111' }),
      makeCandidate({ id: 'a-first-alphabet', declaration_no: '222' }),
      makeCandidate({ id: 'm-middle', declaration_no: '333' }),
    ];
    const plan = classifyLicenseReconcile(candidates, makeOptions());
    expect(plan.willChange.map((c) => c.id)).toEqual(['z-last-alphabet', 'a-first-alphabet', 'm-middle']);
  });
});
