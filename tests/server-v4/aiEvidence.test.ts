import { expect, it, vi } from 'vitest';
import { createEvidenceReader, declarationFacts } from '../../server-v4/src/modules/ai-assistant/aiEvidence.ts';
import { createDefaultKpiRuleCollection } from '../../server-v4/src/modules/kpi-rules/kpiRuleDefaults.ts';
const rules = createDefaultKpiRuleCollection();
const row = {
  so_tk: '123',
  mst: '1234567890',
  date: '2026-12-15',
  customs_type_code: 'A11',
  item_count: 3,
  staff_name_snapshot: 'An',
  payerState: 'pending',
  operator: { actualStaff: 'Bình', isImportXml: true },
};
it('XML, bên thuê chưa rõ và người chỉ đếm tờ không bị suy diễn thành người xử lý', () => {
  const result = declarationFacts(row, rules, true, 'Chi', true);
  expect(result.join(' ')).toMatch(/0 điểm/);
  expect(result.join(' ')).toContain('XML');
  expect(result.join(' ')).toContain('Chờ xác nhận');
  expect(result.join(' ')).toContain('Chi');
  expect(result.join(' ')).toContain('Bình');
});
it('giải thích lý do loại trừ theo MST và chỉ giữ mã chịu ảnh hưởng', () => {
  const data = createDefaultKpiRuleCollection();
  data.sets[0].license.exceptions = [{taxCode:row.mst,scope:'direct',codes:['XJ02'],action:'exclude',from:'2026-01-01',reason:'Khách tự xin'}];
  const input = {...row,licenseSourceCodes:['XJ02','AB20']};
  expect(declarationFacts(input,data,false,'',false).join(' ')).toMatch(/XJ02 · tạm giữ điểm/);
  expect(declarationFacts({...input,payerState:'direct'},data,false,'',false).join(' ')).toContain('Khách tự xin');
});
it('ẩn máy và người khác khi chỉ xem chi tiết tờ khai', () => {
  const result = declarationFacts(row, rules, false, 'Chi', false).join(' ');
  expect(result).not.toMatch(/Bình|Chi|Máy làm nháp|ECUS/);
  expect(result).toContain('An');
});
it('không dùng quyền và điểm từ nội dung trình duyệt gửi', async () => {
  const query = vi.fn();
  const read = createEvidenceReader({ query } as never, {} as never);
  const actor = { role: 'staff', name: '', username: 'x', permissions: { aiUse: true }, memberName: 'An' };
  await expect(read(actor, { kind: 'mst', id: '1234567890', role: 'admin', points: 999 })).rejects.toThrow();
  await expect(read({ ...actor, permissions: {} }, { kind: 'declaration', id: '123_' })).rejects.toThrow();
  expect(query).not.toHaveBeenCalled();
});
it('phiếu chưa duyệt không đóng góp điểm, từ chối người khác', async () => {
  const read = createEvidenceReader(
    { query: vi.fn() } as never,
    {
      adjustmentsReader: {
        readAdjustmentRows: async () => [
          { id: 'a', month: '2026-12', category: 'other', staffName: 'An', status: 'pending', totalPoints: 8 },
        ],
      },
    } as never,
  );
  const actor = { role: 'staff', name: '', username: 'x', permissions: { aiUse: true }, memberName: 'An' };
  expect((await read(actor, { kind: 'slip', id: 'a' })).lines.join(' ')).toContain('chưa cộng');
  await expect(read({ ...actor, memberName: 'Bình' }, { kind: 'slip', id: 'a' })).rejects.toThrow();
});
