import { describe, expect, it, vi } from 'vitest';
import type { PgTransactionPool } from '../../server-v4/src/persistence/postgresTransaction.js';
import type { OperatorEvidence } from '../../server-v4/src/modules/ecus-operators/operatorEvidence.js';
import { defaultSettings, reviewToken } from '../../server-v4/src/modules/ecus-operators/operatorReviewPlan.js';
import { applyAutomaticReview, decideOperatorReview, readOperatorReviewCases } from '../../server-v4/src/modules/ecus-operators/operatorReviewService.js';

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

function harness(row: OperatorEvidence, options: {
  rows?: OperatorEvidence[]; mismatches?: {declaration_id:string;actual_staff:string}[]; off?:boolean;
}={}) {
  const settings={...defaultSettings,mode:options.off ? 'off':'auto',taxCodes:[row.mst],enabledAt:'2026-12-27T08:00:00Z'};
  const query=vi.fn(async (sql:string, _args?:unknown[])=>{
    if (sql.includes('FROM config_documents')) return { rows:[{document:settings}] };
    if (sql.includes('FOR UPDATE OF d')) return { rows:[{id:row.id}] };
    if (sql.includes('JOIN declaration_operators f')) return { rows:(options.rows ?? [row]).map(r=>({...r})) };
    if (sql.includes('FROM declaration_operator_view')) return { rows:options.mismatches ?? [] };
    if (sql.includes('RETURNING declaration_id')) return { rows:[{declaration_id:row.id}] };
    return { rows:[] };
  });
  return { query,pool:{query} as unknown as PgTransactionPool };
}

describe('Tra cứu quyết định ECUS',()=>{
  it.each(['keep','actual'])('đọc đúng chốt tay cũ %s, không đề xuất lại và không cho ghi đè',async decision=>{
    const staff=decision === 'keep' ? 'An' : 'Bình';
    const row={...base,decision,manual:true,staff,beforeStaff:'An',afterStaff:staff,afterTeam:base.team,
      decidedBy:'admin',decidedAt:'2026-12-27 23:30:00+00'};
    const {pool}=harness(row);
    const {items}=await readOperatorReviewCases(pool,roster,{},now);
    expect(items[0]).toMatchObject({source:'settled',canDecide:false,canUndo:false,protected:true,target:'',
      beforeStaff:'An',decidedBy:'admin',decidedAt:row.decidedAt,decision,afterStaff:staff});
    for(const source of ['suggestion','pending']) {
      expect((await readOperatorReviewCases(pool,roster,{source},now)).total).toBe(0);
    }
    await expect(decideOperatorReview(pool,roster,{key:row.key,action:'keep',token:reviewToken(row)},'admin',now))
      .rejects.toMatchObject({statusCode:409});
  });

  it.each([
    [{manual:true},'edited'],[{reviewed:true},'reviewed'],[{day:'2026-11-25'},'preview'],
    [{decision:'auto'},'split'],
  ] as const)('loại tờ chỉ xem %j khỏi gợi ý',async (patch,source)=>{
    const {pool}=harness({...base,...patch});
    const result=await readOperatorReviewCases(pool,roster,{source},now);
    expect(result.items[0]).toMatchObject({source,canDecide:false,canUndo:false});
    expect((await readOperatorReviewCases(pool,roster,{source:'suggestion'},now)).total).toBe(0);
  });

  it('giữ lịch sử khi tắt xử lý, kể cả khi mở từ một tờ không còn lệch',async()=>{
    const {pool}=harness({...base,decision:'keep',manual:true,official:'An',provisional:'An',draft:'An'},{off:true});
    const result=await readOperatorReviewCases(pool,roster,{key:base.key},now);
    expect(result.items[0]).toMatchObject({source:'settled',canDecide:false});
    const history=await readOperatorReviewCases(pool,roster,{source:'settled'},now);
    expect(history.total).toBe(1);
    expect(history.items[0]).toMatchObject({source:'settled',canDecide:false});
    expect((await readOperatorReviewCases(pool,roster,{source:'pending'},now)).total).toBe(0);
  });
});

describe('Hàng chờ xử lý ECUS',()=>{
  it('lọc trước phân trang, tách gợi ý nháp đã đúng người và giữ các tờ cần xác minh',async()=>{
    const rows=Array.from({length:32},(_,i)=>({...base,id:'done'+i,key:i+'_',manual:true,decision:'keep'}));
    rows.push({...base,id:'draft',key:'2_',official:'An',manual:false,decision:''},
      {...base,id:'review',key:'1_',draft:'',manual:false,decision:''});
    const {pool}=harness(base,{rows});
    const pending=await readOperatorReviewCases(pool,roster,{source:'pending',page:2},now);
    expect(pending).toMatchObject({total:1,page:1,items:[{key:'1_',kind:'review',canDecide:true}]});
    const additional=await readOperatorReviewCases(pool,roster,{source:'additional'},now);
    expect(additional).toMatchObject({total:1,items:[{key:'2_',kind:'draft',target:'An',canDecide:true}]});
    expect((await readOperatorReviewCases(pool,roster,{source:'settled',page:2},now)).items).toHaveLength(2);
  });

  it('không ẩn tờ lệch thật dù hệ thống dự kiến giữ nguyên người tính điểm',async()=>{
    const {pool}=harness({...base,draft:'An'},{mismatches:[{declaration_id:base.id,actual_staff:'Bình'}]});
    const result=await readOperatorReviewCases(pool,roster,{source:'pending'},now);
    expect(result.items[0]).toMatchObject({source:'suggestion',kind:'transmit',canDecide:true});
  });

  it('đối chiếu người truyền chỉ đếm tờ, hướng dẫn xử lý từ danh sách, không cấp quyền ghi hoặc tự chia',async()=>{
    const restricted={...roster,eligibleOn:(name:string)=>name==='Bình'?'':name,countOnlyOn:(name:string)=>name==='Bình'};
    const {pool,query}=harness(base,{mismatches:[{declaration_id:base.id,actual_staff:'Bình'}]});
    const result=await readOperatorReviewCases(pool,restricted,{source:'pending'},now);
    expect(result.items[0]).toMatchObject({source:'list',canDecide:false,canUndo:false,choices:['An'],target:''});
    expect(result.items[0].reason).toMatch(/Bình.*chỉ đếm/);
    expect((await readOperatorReviewCases(pool,restricted,{source:'list'},now)).total).toBe(1);
    expect(await applyAutomaticReview(pool,restricted,[base.key],now)).toBe(0);
    expect(query.mock.calls.some(([sql])=>sql.includes('INSERT INTO'))).toBe(false);
  });

  it('tự động, xác minh và hoàn tác vẫn xem được ngoài hàng chờ, kể cả khi có thể điều chỉnh',async()=>{
    for(const source of ['auto','manual','undo']){
      const {pool}=harness({...base,decision:'keep',afterStaff:base.staff,afterTeam:base.team,meta:{source,kind:'transmit'}});
      expect((await readOperatorReviewCases(pool,roster,{source:'pending'},now)).total).toBe(0);
      expect((await readOperatorReviewCases(pool,roster,{source},now)).items[0]).toMatchObject({source,canDecide:true,canUndo:source!=='undo'});
    }
  });

  it('không tính nhầm tờ xem trước hoặc cấu hình tắt vào hàng chờ',async()=>{
    const {pool}=harness({...base,split:true});
    const query={mst:base.mst,previewSplit:'1'};
    expect((await readOperatorReviewCases(pool,roster,query,now)).items[0]).toMatchObject({source:'preview',canDecide:false});
    expect((await readOperatorReviewCases(pool,roster,{...query,source:'pending'},now)).total).toBe(0);
    expect((await readOperatorReviewCases(harness(base,{off:true}).pool,roster,{},now)).total).toBe(0);
  });
});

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
