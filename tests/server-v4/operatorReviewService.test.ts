import { describe, expect, it, vi } from 'vitest';
import type { PgTransactionPool } from '../../server-v4/src/persistence/postgresTransaction.js';
import type { OperatorEvidence } from '../../server-v4/src/modules/ecus-operators/operatorEvidence.js';
import { defaultSettings, reviewToken } from '../../server-v4/src/modules/ecus-operators/operatorReviewPlan.js';
import { applyAutomaticReview, decideOperatorReview } from '../../server-v4/src/modules/ecus-operators/operatorReviewService.js';

const now = new Date('2026-12-27T12:00:00Z');
const roster = {
  names:['An','Bình','Chi'],members:[],
  eligibleOn:(name:string)=>name,
  teamOn:(name:string)=>name === 'An' ? 'Tổ 1' : 'Tổ 2',
};
const base: OperatorEvidence = {
  id:'d1', key:'12345_1', no:'12345', day:'2026-12-27', mst:'0123456789', company:'Đông An', isExport:false,
  period:'p1', assignee:'An', draft:'Bình', provisional:'Bình', official:'Bình',
  staff:'An',team:'Tổ 1',reviewed:false,changed:'2026-12-27T10:00:00Z',enrolled:'2026-12-27T10:00:00Z',restored:false,
  draftPc:'PC1',draftAt:'2026-12-27 09:00:00',draftFields:9,
  provisionalPc:'PC1',provisionalAt:'2026-12-27 10:00:00',officialPc:'PC1',officialAt:'2026-12-27 10:30:00',
  officialLocal:true,xml:false,split:false,ambiguous:false,manual:false,
  decision:'',beforeStaff:'',beforeTeam:'',afterStaff:'',afterTeam:'',decidedAt:'',decidedBy:'',meta:null,
};

function harness(row: OperatorEvidence) {
  const settings={...defaultSettings,mode:'auto',taxCodes:[row.mst],enabledAt:'2026-12-27T08:00:00Z'};
  const query=vi.fn(async (sql:string, _args?:unknown[])=>{
    if (sql.includes('FROM config_documents')) return { rows:[{document:settings}] };
    if (sql.includes('FOR UPDATE OF d')) return { rows:[{id:row.id}] };
    if (sql.includes('JOIN declaration_operators f')) return { rows:[{...row}] };
    if (sql.includes('RETURNING declaration_id')) return { rows:[{declaration_id:row.id}] };
    return { rows:[] };
  });
  return { query,pool:{query} as unknown as PgTransactionPool };
}

describe('Ghi quyết định xử lý lệch',()=>{
  it('ghi một quyết định, người và tổ cùng lịch sử trong giao dịch',async()=>{
    const {pool,query}=harness(base);
    expect(await applyAutomaticReview(pool,roster,[base.key,base.key],now)).toBe(1);
    const statements=query.mock.calls.map(([sql])=>sql);
    expect(statements).toContain('BEGIN');
    expect(statements.at(-1)).toBe('COMMIT');
    expect(query.mock.calls.find(([sql])=>sql.includes('UPDATE declarations d'))?.[1])
      .toEqual([[base.id],['Bình'],['Tổ 2']]);
    const event = query.mock.calls.find(([sql])=>sql.includes('INSERT INTO declaration_events'))?.[1]?.[1] as string[];
    expect(JSON.parse(event[0])).toMatchObject({source:'auto',kind:'cover',beforeStaff:'An',afterStaff:'Bình'});
    expect(JSON.parse(event[0]).changes).toContainEqual({field:'nhan_vien',before:'An',after:'Bình'});
  });

  it('hoàn tác được quyết định tự động và lưu dấu để khỏi tự chạy lại',async()=>{
    const row={...base,staff:'Bình',team:'Tổ 2',decision:'actual',meta:{source:'auto',kind:'cover'},
      beforeStaff:'An',beforeTeam:'Tổ 1',afterStaff:'Bình',afterTeam:'Tổ 2'};
    const {pool,query}=harness(row);
    await expect(decideOperatorReview(pool,roster,{
      key:row.key,action:'undo',token:reviewToken(row),reason:'Đã đối chiếu hồ sơ',
    },'admin',now)).resolves.toEqual({ok:true});
    const event=query.mock.calls.find(([sql])=>sql.includes('INSERT INTO declaration_events'))?.[1]?.[1] as string[];
    expect(JSON.parse(event[0])).toMatchObject({source:'undo',beforeStaff:'Bình',afterStaff:'An'});
    query.mockClear();
    expect(await applyAutomaticReview(pool,roster,[row.key],now)).toBe(0);
    expect(query.mock.calls.some(([sql])=>sql.includes('INSERT INTO declaration_operator_decisions'))).toBe(false);
  });

  it('khóa ghi kỳ cũ và không nội suy người truyền từ tên máy mang theo XML',async()=>{
    const old={...base,day:'2026-11-26'};
    await expect(decideOperatorReview(harness(old).pool,roster,{
      key:old.key,action:'assign',token:reviewToken(old),staff:'Bình',reason:'Đối chiếu',
    },'admin',now)).rejects.toMatchObject({statusCode:409});
    const xml={...base,xml:true,official:'Chi',officialLocal:false,officialAt:'2026-12-27 00:00:00'};
    await expect(decideOperatorReview(harness(xml).pool,roster,{
      key:xml.key,action:'assign',token:reviewToken(xml),staff:'Chi',reason:'Đối chiếu',
    },'admin',now)).rejects.toMatchObject({statusCode:400});
  });
});
