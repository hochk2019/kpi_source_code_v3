import { describe, expect, it, vi } from 'vitest';
import { DeclarationsImportService } from '../../server-v4/src/modules/declarations/declarationsImportService.ts';
import { DeclarationsFileImportService } from '../../server-v4/src/modules/declarations/declarationsFileImportService.ts';

const actor = { username:'operator', role:'staff', permissions:{ importUpload:true, syncManage:true } };
const row = { so_tk:'108905776340', mst:'0987654321', date:'2026-12-10', loai_hinh:'A12', phan_luong:'Vang' };
const fact = { id:'72', number:row.so_tk, date:row.date, mst:row.mst, channel:'Vang', status:'P', xml:false, official:'IDC', provisional:true, nextId:'' };
function harness(evidence = [fact]) {
  const record = vi.fn();
  const store = { readEcusSyncConfig:async()=>null, commitImportedDeclarations:vi.fn(), pendingDeclarations:{record} };
  const repository = { listDeclarations:async()=>[], listDeclarationsByKeys:async()=>[], coerceDeclarationRecord:x=>x };
  const runner = { fetchReadiness:vi.fn(async()=>evidence) };
  const service = new DeclarationsImportService(repository, store, runner);
  return {service, file:new DeclarationsFileImportService(service, store), write:store.commitImportedDeclarations, record, runner, repository};
}
describe('điều kiện nhập tờ khai',()=>{
  it.each([
    [{official:'',channel:'',status:'N'},'official'],
    [{channel:''},'channel'],
    [{official:'EDC'},'verify'],
    [{official:''},'verify'],
    [{mst:'1234567890'},'verify'],
    [{date:'2026-11-11'},'verify'],
  ])('tách tờ chưa đủ căn cứ %o',async(change,reason)=>{
    const {service,write,record}=harness([{...fact,...change}]);
    const payload={ rawRows:[{...row,phan_luong:change.channel??'Vang'}] };
    const preview=await service.previewEcusImport(actor,payload);
    expect(preview.summary).toMatchObject({pending:1,toInsert:0,invalid:0,unassigned:0});
    expect(preview.pendingRows[0].reason).toBe(reason);
    expect(record).not.toHaveBeenCalled();
    const result=await service.commitEcusImport(actor,{...payload,previewHash:preview.previewHash});
    expect(result).toMatchObject({imported:0,skipped:1,pending:1});
    expect(write.mock.calls[0][0].entries).toEqual([]);
    expect(record).toHaveBeenCalledWith([expect.objectContaining({reason})],[]);
  });
  it('chấp nhận XML đã phân luồng và giữ điểm tờ đã hủy',async()=>{
    for(const change of [{xml:true,official:''},{status:'H'}]){
      const {service}=harness([{...fact,...change}]);
      expect((await service.commitEcusImport(actor,{rawRows:[row]})).imported).toBe(1);
    }
  });
  it('nhận file của người có quyền, tra luồng trống, chờ dòng sai luồng',async()=>{
    const {file,write,record}=harness();
    const rows=[{...row,phan_luong:''},{...row,so_tk:'108905776350',phan_luong:'Luồng đỏ'},{...row,so_tk:'108905776360',phan_luong:'?'},{...row,so_tk:'108905776370',phan_luong:'',source_row_number:12}];
    const preview=await file.previewFileImport(actor,{rows});
    expect(preview.summary).toMatchObject({pending:2,toInsert:2});
    expect(preview.pendingRows[1].rowNumber).toBe(12);
    const res=await file.commitFileImport(actor,{rows,previewHash:preview.previewHash});
    expect(res).toMatchObject({pending:2,imported:2});
    expect(record.mock.calls[0][0].map(r=>r.ownerUsername)).toEqual(['operator','operator']);
    expect(write.mock.calls[0][0].entries.map(e=>e.nextRecord.customs_channel)).toEqual(['vang','do']);
  });
  it('không cho bản sửa nháp che bản đã khai chính thức',async()=>{
    const draft={...fact,id:'73',number:'108905776341',official:'',channel:'',status:'N'};
    const {service,write}=harness([fact,draft]);
    const res=await service.commitEcusImport(actor,{rawRows:[{...row,so_tk:draft.number,phan_luong:''},row]});
    expect(res).toMatchObject({pending:1,imported:1});
    expect(write.mock.calls[0][0].entries[0].nextRecord.so_tk_full).toBe(row.so_tk);
  });
  it('không tin cờ XML tự khai trên dòng ECUS',async()=>{
    const {service}=harness([]);
    expect((await service.commitEcusImport(actor,{rawRows:[{...row,xml:true,official:'IDC'}]})).imported).toBe(0);
    expect((await service.commitEcusImport(actor,{rawRows:[row],strictDeclarationNumber:true})).imported).toBe(0);
  });
  it.each([
    ['108905776341','IDE',1], ['308905776342','EDE',1],
    ['108905776340','IDE',0], ['308905776341','IDE',0], ['108905776341','',0],
  ])('chỉ nhận khai sửa chính thức đúng hướng và phiên bản %s %s',async(number,official,count)=>{
    const {service}=harness([{...fact,number,official}]);
    const result=await service.commitEcusImport(actor,{rawRows:[{...row,so_tk:number}]});
    expect(result.imported).toBe(count);
  });
  it('tin file có luồng khi thiếu nhật ký, vẫn chặn dòng mâu thuẫn với ECUS',async()=>{
    const {file,runner}=harness([{...fact,official:''}]);
    expect((await file.commitFileImport(actor,{rows:[row]})).imported).toBe(1);
    expect((await file.commitFileImport(actor,{rows:[{...row,phan_luong:'Xanh'}]})).pending).toBe(1);
    runner.fetchReadiness.mockRejectedValue(new Error('timeout'));
    expect((await file.commitFileImport(actor,{rows:[row]})).imported).toBe(1);
    await expect(file.commitFileImport({...actor,permissions:{}},{rows:[row]})).rejects.toBeTruthy();
  });
  it('từ chối lưu khi bằng chứng thay đổi',async()=>{
    const {file,runner,write}=harness();
    const rows=[{...row,phan_luong:''}];
    const preview=await file.previewFileImport(actor,{rows});
    runner.fetchReadiness.mockResolvedValue([]);
    await expect(file.commitFileImport(actor,{rows,previewHash:preview.previewHash})).rejects.toMatchObject({code:'preview_stale'});
    expect(write).not.toHaveBeenCalled();
  });
  it('số gốc 11 chữ số không mượn luồng của bản sửa',async()=>{
    const amended={...fact,number:'108905776341',official:'IDE'};
    const {file,runner}=harness([amended]);
    const rows=[{...row,so_tk:'10890577634',phan_luong:''}];
    expect((await file.previewFileImport(actor,{rows})).summary.pending).toBe(1);
    runner.fetchReadiness.mockResolvedValue([fact,amended]);
    expect((await file.previewFileImport(actor,{rows})).summary.toInsert).toBe(1);
  });
  it('chỉ bỏ bản sao trùng luồng khi chính bản đủ căn cứ có trong cùng lô',async()=>{
    const {service,write}=harness([fact,{...fact,id:'73',official:'',status:'K'}]);
    const copy={...row,ecus_source_id:'73',muc_hang:91};
    const preview=await service.previewEcusImport(actor,{rawRows:[copy]});
    expect(preview.summary.pending).toBe(1);
    const result=await service.commitEcusImport(actor,{rawRows:[copy,{...row,ecus_source_id:'72',muc_hang:2}]});
    expect(result.pending??0).toBe(0);
    expect(result.imported).toBe(1);
    expect(write.mock.calls[0][0].entries[0].nextRecord.num_items).toBe(2);
  });
  it('bỏ cả chuỗi bản sửa trung gian cùng số khi đã nhận bản cuối có IDE',async()=>{
    const number='108973507532';
    const facts=['1','2','3','4'].map((id,i)=>({...fact,number,id,nextId:i<3?String(i+2):'',
      channel:i===3?'Vang':'',official:i===3?'IDE':''}));
    const rawRows=facts.map(f=>({...row,so_tk:number,ecus_source_id:f.id,phan_luong:f.channel}));
    const {service,write}=harness(facts);
    const result=await service.commitEcusImport(actor,{rawRows});
    expect(result.pending??0).toBe(0);
    expect(result.imported).toBe(1);
    expect(write.mock.calls[0][0].entries[0].nextRecord.so_tk_full).toBe(number);
  });
  it('xóa tờ chờ theo cả nhánh nguồn và nhánh đích khi gộp vào một tờ có sẵn',async()=>{
    const {service,repository,record}=harness();
    repository.listDeclarationsBySoTk=async()=>[{...row,so_tk:'10890577634',so_tk_full:row.so_tk,key:'10890577634_HN',nhanh:'HN'}];
    await service.commitEcusImport(actor,{rawRows:[row]});
    expect(record.mock.calls[0][1].map(r=>r.branch).sort()).toEqual(['','HN']);
  });
});
