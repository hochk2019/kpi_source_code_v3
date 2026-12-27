import { describe, expect, it } from 'vitest';

import { buildOperatorSignals, type SignalRow } from '../../server-v4/src/modules/ecus-operators/operatorSignals.js';

function row(n: number, names = 'BBB', extra: Partial<SignalRow> = {}): SignalRow {
  return {
    key: 'tk-' + n, no: String(n), day: '2026-12-' + String(n).padStart(2, '0'),
    mst: '0012345678', company: 'Công ty minh họa', period: 'p1', isExport: false, assignee: 'A',
    draft: names[0] || '', provisional: names[1] || '', official: names[2] || '', ...extra,
  };
}

const sequence = (names: string) => Array.from(names, (person, i) => row(i + 1, person.repeat(3)));

describe('cảnh báo phân công theo người làm và giai đoạn', () => {
  it('chỉ nhắc từ ba tờ trên hai ngày và không nhân ba số tờ', () => {
    const cases = [row(1), row(2), row(3, 'BBB', { day: row(2).day })];
    expect(buildOperatorSignals([cases[0], cases[1], cases[1]])).toEqual([]);
    expect(buildOperatorSignals(cases.map((r) => ({ ...r, day: '2026-12-01' })))).toEqual([]);
    const result = buildOperatorSignals([...cases, cases[1]]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      kind: 'assist', stage: 'full', assignee: 'A', person: 'B', hits: 3, days: 2, total: 3,
      firstDay: '2026-12-01', lastDay: '2026-12-02',
    });
    expect(result[0].rows).toHaveLength(3);
  });

  it.each([['ABB', 'official'], ['BBA', 'draft'], ['ABA', 'provisional']] as const)(
    'chỉ hỗ trợ một phần %s, không đề xuất chia dù lặp lại',
    (names, stage) => {
      const sample = [...sequence('AAAAA'), ...Array.from({ length: 8 }, (_, i) => row(6 + i, names))];
      const result = buildOperatorSignals(sample);
      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({ stage, kind: 'assist', hits: 8, total: 13, person: 'B' });
      expect(result[0].rows[0]).toEqual({ key: 'tk-13', no: '13', day: '2026-12-13', draft: names[0], provisional: names[1], official: names[2] });
    },
  );

  it('mời xem chia từ 10 tờ làm trọn với tỷ trọng 20% mỗi người, kể cả khi người thứ hai chỉ làm hai tờ', () => {
    expect(buildOperatorSignals(sequence('AAAAAAABBA'))[0]).toMatchObject({ kind: 'share', hits: 2, total: 10, stage: 'full' });
    expect(buildOperatorSignals(sequence('AAAAAAABA'))).toEqual([]);
    expect(buildOperatorSignals(sequence('AAAAAAAABBA'))).toEqual([]);
    expect(buildOperatorSignals(sequence('BBBBBBBBBB'))[0].kind).toBe('assist');
  });

  it('chuyển giao mạnh hơn chia, đủ chuỗi cuối liên tiếp và từng có người phụ trách làm', () => {
    const list = sequence('AAAAABBBBB');
    expect(buildOperatorSignals(list)[0]).toMatchObject({ kind: 'handover', stage: 'full', hits: 5, total: 10 });
    expect(buildOperatorSignals(sequence('BBBBBAAAAB'))[0].kind).toBe('share');
    expect(buildOperatorSignals([...list, row(11, 'ABB')])[0].kind).toBe('share');
    expect(buildOperatorSignals([...list, row(11, '')])[0].kind).toBe('share');
    const singleDay = list.map((r) => r.official === 'B' ? { ...r, day: '2026-12-12' } : r);
    expect(buildOperatorSignals(singleDay)[0].kind).not.toBe('handover');
    expect(buildOperatorSignals(sequence('CCCCBBBBB'))[0].kind).not.toBe('handover');
  });

  it('tách MST, chiều, kỳ, người được gán và người hỗ trợ, loại dữ kiện trống', () => {
    const rows = [
      row(1), row(2), row(3, 'BBB', { isExport: true }), row(4, 'BBB', { period: 'p2' }),
      row(5, 'BBB', { assignee: 'C' }), row(6, 'BBB', { mst: '0022222222' }), row(7, 'CCC'),
      ...[8, 9, 10].map((i) => row(i, 'BBB', { assignee: '' })), ...[11, 12, 13].map((i) => row(i, '')),
    ];
    expect(buildOperatorSignals(rows)).toEqual([]);
    const splitRows = [row(1), row(2), row(3)];
    const alerts = buildOperatorSignals([...splitRows, ...splitRows.map((r) => ({ ...r, key: r.key + '-e', isExport: true }))]);
    expect(new Set(alerts.map((a) => a.id)).size).toBe(2);
  });

  it('giữ định danh và dấu hiệu khi đảo thứ tự, đổi dấu hiệu khi có bằng chứng mới', () => {
    const list = sequence('AAABBB');
    const initial = buildOperatorSignals(list);
    expect(buildOperatorSignals([...list].reverse())).toEqual(initial);
    expect(initial[0].id).toMatch(/^[a-f0-9]{32}$/);
    expect(initial[0].token).toMatch(/^[a-f0-9]{32}$/);
    const more = buildOperatorSignals([...list, row(7)])[0];
    expect(more.id).toBe(initial[0].id);
    expect(more.token).not.toBe(initial[0].token);
    expect(buildOperatorSignals([...list, row(7, 'AAA')])[0].token).toBe(initial[0].token);
  });

  it('dữ liệu trước tháng 12 chỉ dùng làm căn cứ, trả bản sao tờ và không ghi vào đầu vào', () => {
    const old = sequence('ABBBBB').map((r) => Object.freeze({ ...r, day: r.day.replace('12-', '11-') }));
    const out = buildOperatorSignals(Object.freeze(old));
    expect(out[0].kind).toBe('handover');
    expect(out[0].firstDay).toBe('2026-11-02');
    expect(out[0].rows[0]).not.toBe(old[5]);
  });
});
