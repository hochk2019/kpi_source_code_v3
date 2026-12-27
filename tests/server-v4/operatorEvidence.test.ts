import { describe, expect, it, vi } from 'vitest';
import { readSignalRows, signalFromEvidence } from '../../server-v4/src/modules/ecus-operators/operatorEvidence.js';

const sample = { id: '1', key: '123_', no: '123', day: '2026-12-15', mst: '0123456789', period: '1',
  company: 'A', isExport: false, assignee: 'An', draft: 'Bình', provisional: 'Bình', official: 'Bình',
  draftAt: '2026-12-15 11:00:00', provisionalAt: '2026-12-15 12:00:00', officialAt: '2026-12-15 13:00:00',
  officialLocal: true, xml: false, split: false, ambiguous: false };
const row = (patch: Record<string, unknown>) => signalFromEvidence({ ...sample, ...patch } as Parameters<typeof signalFromEvidence>[0]);
describe('bằng chứng người làm', () => {
  it('loại XML, MST chia, không gán và số trùng nhánh', () => {
    for (const x of [{xml:true},{split:true},{assignee:''},{ambiguous:true}]) expect(row(x)).toBeNull();
  });
  it('không dùng lần sửa sau khi truyền để gán người nhập nháp', () => {
    expect(row({draftAt:'2026-12-15 13:01:00'})).toMatchObject({draft:'',official:'Bình'});
  });
  it('trước tháng 12 chỉ lấy bằng chứng trọn tờ làm đối chiếu', () => {
    expect(row({day:'2026-11-29',provisional:'An'})).toBeNull();
    expect(row({day:'2026-11-29'})).toMatchObject({draft:'Bình'});
  });
  it('lọc theo ngày và không quy máy quản lý về người nhận điểm', async () => {
    const pool={query:vi.fn(async () => ({ rows:[sample] }))};
    const roster={names:['An','Bình'],members:[],teamOn:()=> 'A',countOnlyOn:(s:string)=>s==='Bình'};
    const rows=await readSignalRows(pool as never,roster,'2026-12-27',90);
    expect(pool.query).toHaveBeenCalledWith(expect.stringContaining('valid_during'),expect.arrayContaining(['2026-09-29','2026-12-27']));
    expect(rows[0]?.official || '').toBe('');
  });
  it('nhật ký tự xử lý có thay đổi nhân viên vẫn phải hoàn tác được', async () => {
    const pool={query:vi.fn(async () => ({ rows:[sample] }))};
    await readSignalRows(pool as never,{names:[],members:[]},'2026-12-27',30);
    const statement=String(pool.query.mock.calls[0][0]);
    expect(statement).toContain("e.event_type IN ('manual_patch','bulk_patch') AND");
    expect(statement).not.toContain("'operator_review'");
  });
});
