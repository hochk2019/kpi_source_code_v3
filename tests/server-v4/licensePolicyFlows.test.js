import { describe, expect, it, vi } from 'vitest';
import { buildDeclarationImportPlan } from '../../server-v4/src/modules/declarations/declarationsImportPlan.ts';
import { buildCanonicalDeclaration } from '../../server-v4/src/modules/declarations/postgresDeclarationAsyncReader.ts';
import { LicenseReconcileService } from '../../server-v4/src/modules/declarations/licenseReconcileService.ts';
import { PostgresLicenseReconcileStore } from '../../server-v4/src/modules/declarations/postgresLicenseReconcileStore.ts';
import { previewAgencyEdit } from '../../server-v4/src/modules/mst-roles/manualAgencyEdits.ts';
import { previewPayers } from '../../server-v4/src/modules/mst-roles/declarationPayers.ts';
import { DeclarationsAlertsService } from '../../server-v4/src/modules/declarations/declarationsAlertsService.ts';
import { readPartnerInsights } from '../../server-v4/src/modules/mst-roles/partnerInsights.ts';
import { lockImportTargets } from '../../server-v4/src/modules/declarations/postgresDeclarationImportTargets.ts';
import { evaluateStoredLicenses } from '../../packages/domain/src/licensePolicy.js';

const agency = { taxCode: '0103440965', name: 'G&B' };
const mst = '0104498189';
const day = '2026-12-28';
const number = '107426416310';
const pair = { taxCode: mst, scope: 'agency', action: 'include', from: '2026-01-01', agencyTaxCode: agency.taxCode, agencyName: agency.name, codes: ['CZ02'], reason: 'Golden xin' };
const rules = {
  id: 'r', name: 'Rule', groups: {}, license: {
    defaultPoints: 2, codePoints: [{ code:'CZ02', points:5 }],
    exclude: { codes:['HDGC'], agencies:[{ agency:'G&B', taxCode:agency.taxCode, codes:['CZ02','CZ05'] }] },
    exceptions: [pair, { taxCode: '2300664446', scope: 'direct', action: 'exclude', from: '2026-01-01', codes: ['ZK02'], reason:'Tự xin' }],
  },
};
const active = { ruleSet: rules, stamp:'r@1', applyFrom:'2026-01-01' };
const role = { day:'2026-12-01', mst, candidates:[agency], direct:false, opens:true, revision:'1', source:'role' };
function importer(config = active, roles = [role], existing = []) {
  return {
    store: { readEcusSyncConfig: async () => null, readPayerRoles: async () => roles },
    repository: { listDeclarationsByKeys: async () => existing, listDeclarations: async () => existing, coerceDeclarationRecord: row => row },
    licenseRules: { load: async () => config },
  };
}
const raw = { so_tk:number, date:day, mst, license_codes:['CZ02','CZ05','HDGC'] };
const actor = { username: 'ops', permissions: {importEdit:true,alertsManage:true} };
const profile = { ...role, direct: true };
const teams = { readTeamRoster: async () => ({
  teams:[{id:'m',kind:'management',name:'Quản lý',members:[{id:'b',name:'Bình'}]}],
}) };
const serviceRules = { load: async () => active, teams };
const awaiting = {state:'pending',direct:true,candidates:[agency]};
const baseRow = {
  id:'a', number:number.slice(0,11), declaration_no_raw:number, branch:'', day, tax_code:mst, mst,
  agency:'', decision:awaiting, codes:raw.license_codes, included:[], stamp:'old', count:0,license_count:0,
};
describe('đối chiếu ngoại lệ khi nhập tờ', () => {
  const start = '2027-01-01';
  const legacyCases = [
    { taxCode: '0101111111', legacyAgency: 'SOOSAN', codes: ['XJ02'] },
    { taxCode: '0101111112', legacyAgency: 'YOUSTELL', codes: ['ZK02'] },
    { taxCode: '0101111113', legacyAgency: 'BSSTELL', codes: ['ZK02'] },
    { ...pair, legacyAgency: 'AK-G&B', codes: ['CZ02','CZ05','HY02','ZB02','ZB03'] },
  ];
  const legacyRules = { ...rules, license: { ...rules.license, exceptions: legacyCases.map(entry => ({
    scope:'direct', action:'exclude', reason:'Khách tự xin', ...entry, from:start, to:'2027-01-31',
  })) } };
  const legacyTimeline = [{effectiveFrom:'2026-01-01', rules}, {effectiveFrom:start, rules:legacyRules}]
    .map(entry => ({ entry, ruleSet:entry.rules, stamp:'s' }));
  const legacyConfig = { ...active, ruleSet:legacyRules, timeline:legacyTimeline };
  const datedRole = (taxCode, viaAgency = false) => ({
    ...role, mst:taxCode, direct:!viaAgency, candidates:viaAgency ? [agency] : [],
  });

  it.each([true,false])('nhận đúng bên thuê và điểm cho bốn nhãn cũ khi strictDeclarationNumber=%s', async strictDeclarationNumber => {
    for (const { taxCode, legacyAgency, codes } of legacyCases) {
      const viaAgency = taxCode === mst;
      const plan = await buildDeclarationImportPlan(importer(legacyConfig, [datedRole(taxCode, viaAgency)]), {
        rawRows:[{...raw,date:start,mst:taxCode,agency:` ${legacyAgency.toLowerCase()} `,license_codes:[...codes,'HDGC']}], strictDeclarationNumber,
      });
      for (const row of [plan.previewRows[0], plan.commitEntries[0].nextRecord]) {
        expect(row).toMatchObject({
          payerDecision:{ rawAgency:legacyAgency.toLowerCase() }, payerState:viaAgency ? 'agency' : 'direct',
          payerTaxCode:viaAgency ? agency.taxCode : null, agency:viaAgency ? agency.name : '',
          licenseCodes:viaAgency ? codes : [], licenseExcludedCodes:viaAgency ? ['HDGC'] : ['HDGC',...codes],
        });
        const permits = evaluateStoredLicenses(row, legacyRules);
        expect(permits.pendingCodes).toEqual([]);
        expect(permits.decisions.reduce((sum, item) => sum + item.points, 0)).toBe(viaAgency ? 13 : 0);
      }
    }
  });

  it('chỉ chấp nhận nhãn cũ cùng MST, trong hiệu lực và với vai trò tương thích', async () => {
    const {taxCode, legacyAgency} = legacyCases[0];
    const directRole = datedRole(taxCode);
    for (const [date, name, profile] of [
      ['2026-12-31',legacyAgency,directRole], ['2027-02-01',legacyAgency,directRole],
      [start,'Tên khác',directRole], [start,legacyAgency,datedRole('0101111114')],
      [start,legacyAgency,{...directRole,candidates:[agency]}],
      [start,legacyAgency,datedRole(taxCode,true)],
      [start,'AK-G&B',{...datedRole(mst,true),candidates:[{...agency,taxCode:'0100000001'}]}],
    ]) {
      const plan = await buildDeclarationImportPlan(importer(legacyConfig,[profile]), {
        rawRows:[{...raw,date,mst:profile.mst,agency:name}],
      });
      expect(plan.previewRows[0]).toMatchObject({payerState:'pending', payerTaxCode:null});
    }
  });

  it.each([true,false])('xem trước và ghi cùng bên thuê và mã khi strictDeclarationNumber=%s', async strictDeclarationNumber => {
    const plan = await buildDeclarationImportPlan(importer(), { rawRows:[raw], strictDeclarationNumber });
    for (const row of [plan.previewRows[0], plan.commitEntries[0].nextRecord]) {
      expect(row).toMatchObject({ agency: 'G&B', payerTaxCode: agency.taxCode, licenseCodes: ['CZ02'], license_count:1, licenseExcludedCodes:['CZ05','HDGC'] });
    }
  });
  it('nhập tờ không có hồ sơ bên thuê vẫn lấy đúng lịch quy tắc ngày khai', async () => {
    const entry = {effectiveFrom:'2026-01-01', rules};
    const prior = {...active, ruleSet:{...rules,license:{...rules.license,exceptions:[]}}, timeline:[{ entry, ruleSet:rules, stamp:'s' }]};
    const plan = await buildDeclarationImportPlan(importer(prior, []), {rawRows:[{...raw, date:'2026-08-08', mst:'2300664446',license_codes:['ZK02']}]});
    expect(plan.previewRows[0]).toMatchObject({licenseExcludedCodes:['ZK02'],license_count:0});
  });
  it('khi chưa rõ bên thuê chỉ giữ lại mã có cùng cách tính', async () => {
    const plan = await buildDeclarationImportPlan(importer(active,[{...role,direct:true}]),{rawRows:[raw]});
    expect(plan.previewRows[0]).toMatchObject({payerState:'pending', licenseCodes:['CZ02'],licensePendingCodes:['CZ05'],license_count:1});
  });
  it('ghi lại từ Excel không làm mất quyết định đã chọn hoặc thay điểm sửa tay', async () => {
    const first = await buildDeclarationImportPlan(importer(), {rawRows:[raw]});
    const row = first.commitEntries[0].nextRecord;
    const next = await buildDeclarationImportPlan(importer(active,[],[row]), {
      rawRows:[{...raw,agency:'Đại lý khác',num_items:3}],strictDeclarationNumber:true,
    });
    expect(next.previewRows[0]).toMatchObject({ agency:agency.name, payerTaxCode:agency.taxCode, licenseCodes:['CZ02'] });
    const manual = { ...row, licenseRuleStamp:'manual',license_count:8,licenseManualCount:8 };
    const protectedPlan = await buildDeclarationImportPlan(importer(active,[],[manual]), {rawRows:[{...raw,num_items:5}]});
    expect(protectedPlan.previewRows[0]).toMatchObject({license_count:8,licenseRuleStamp:'manual'});
  });
  it('từ chối khi có thay đổi bên thuê cùng tên nhưng khác MST hoặc số giấy phép sửa tay', async () => {
    const entry = { kind:'update',key:'1_',current:{id:'a',payerState:'agency',payerTaxCode:agency.taxCode,agency:'G&B'} };
    const dbRow = {key:'1_',id:'a',deleted:false,payer_state:'agency',payer_tax_code:agency.taxCode,agency_text:'G&B'};
    for (const patch of [{payer_tax_code:'0999000001'},{license_rule_stamp:'manual'}]) {
      const check = await lockImportTargets({query:async()=>({rows:[{...dbRow,...patch}]})},[entry],new Set());
      expect(()=>check(entry)).toThrow(/thay đổi/);
    }
  });
});

describe('xem trước và xác nhận bên thuê', () => {
  function fakeDb(rows = [baseRow]) {
    return {query:vi.fn(async sql=>({rows:
      sql.includes('WITH applicable') ? [{id:'g',tax_code:agency.taxCode,label:'Tên G cũ',name:agency.name}] :
      sql.includes('FROM mst_commercial_roles') ? [profile] :
      sql.includes('FROM declarations d') ? rows : [],
    }))};
  }
  it.each(['single','bulk'])('dùng MST bên thuê đã chọn, bỏ dữ liệu cũ cho %s',async mode=>{
    const rows = mode === 'single' ? [baseRow] : [baseRow,{...baseRow,id:'b',tax_code:'0999111222',number:'12345678900'}];
    const db = fakeDb(rows);
    const input = {ids:rows.map(row=>row.id),mode,agencyKey:'mst:'+agency.taxCode};
    const preview = await previewAgencyEdit(db,actor,input,{rules:serviceRules,teams});
    expect(preview).toMatchObject({before:0,after:5,delta:5});
    expect(preview.items[0]).toMatchObject({includedCodes:['CZ02'],excludedCodes:['CZ05','HDGC'],pendingCodes:[]});
    if (mode === 'bulk') expect(preview.items[1].includedCodes).toEqual([]);
  });
  it('trực tiếp, qua đại lý và tờ tổ chỉ đếm có điểm khác nhau',async()=>{
    const body = {ids:['a'],mode:'pending',payerTaxCode:agency.taxCode};
    expect(await previewPayers(fakeDb(),actor,body,serviceRules)).toMatchObject({after:5,items:[{includedCodes:['CZ02']}]});
    expect(await previewPayers(fakeDb(),actor,{...body,payerTaxCode:null},serviceRules)).toMatchObject({after:7,items:[{includedCodes:['CZ02','CZ05']}]});
    expect(await previewPayers(fakeDb([{...baseRow,staff_name_snapshot:'Bình'}]),actor,body,serviceRules)).toMatchObject({after:0});
  });
  it('phân biệt đúng số tờ 12 chữ số khi có ngoại lệ riêng',async()=>{
    const override = {...pair,scope:'declaration',declarationNo:number,action:'exclude'};
    const lookup = {load: async()=>({...active,ruleSet:{...rules,license:{...rules.license,exceptions:[pair,override]}}})};
    const body = {ids:['a'],mode:'pending',payerTaxCode:agency.taxCode};
    expect(await previewPayers(fakeDb(),actor,body,lookup)).toMatchObject({after:0,items:[{includedCodes:[]}]});
  });
  it('hồ sơ đại lý dùng MST đúng dù nhãn cũ đã thay đổi',async()=>{
    const db = {query:async sql=>({rows:sql.includes('FROM mst_commercial_roles')?[]:
      sql.includes('AS "agencyId"')?[{agencyId:'g',originalName:'Tên khác'}]:[{}]})};
    expect(await readPartnerInsights(db, {}, agency.taxCode, serviceRules)).toMatchObject({exclusions:['CZ02','CZ05']});
  });
});

describe('đối chiếu theo ngày và bảo vệ xác nhận', () => {
  const pgRow = {
    id:'a',key:'1_',declaration_no:number.slice(0,11),declaration_no_raw:number,declared_at:day,
    agency_text:'Tên G cũ',tax_code:mst,payer_decision:{state:'agency',payerTaxCode:agency.taxCode},
    staff_name_snapshot:'An',team_name_snapshot:'Tổ 1',source_codes:raw.license_codes,excluded_codes:raw.license_codes,
    reviewed:false,license_count:0,rule_stamp:'old',row_version:'17',
  };
  const scope = {kind:'range',from:null,to:null};
  function service(rows) {
    const store = new PostgresLicenseReconcileStore({ query:async()=>({rows}) });
    vi.spyOn(store,'atomic').mockImplementation(work=>work(store));
    const apply = vi.spyOn(store,'applyChanges').mockImplementation(async input=>({changed:input.changes.length,stamped:input.stamps.length}));
    return {api:new LicenseReconcileService(store,serviceRules,undefined,teams),apply};
  }
  it('xem đủ điểm theo tổ và nhân viên, tách tờ chờ, giữ tờ đã rà soát và sửa tay',async()=>{
    const {api,apply} = service([pgRow,{...pgRow,id:'b',staff_name_snapshot:'Bình'},
      {...pgRow,id:'c',agency_text:'',payer_decision:awaiting},{...pgRow,id:'d',reviewed:true},{...pgRow,id:'e',rule_stamp:'manual'}]);
    const preview = await api.preview(scope,{mode:'period'});
    expect(preview.summary).toMatchObject({skippedReviewed:1,skippedManual:1,changed:3,
      licenseImpact:{before:0,after:10,delta:10,pending:1,byStaff:[{name:'An',delta:10},{name:'Bình',delta:0}],
        byTeam:[{name:'Tổ 1',delta:10},{name:'Quản lý',delta:0}]}});
    expect(preview.sample[2]).toMatchObject({taxCode:mst,beforePoints:0,afterPoints:5,pendingCodes:['CZ05']});
    expect(preview.sample[0]).not.toHaveProperty('rowVersion');
    expect(apply).not.toHaveBeenCalled();
    await api.apply(scope,{mode:'period',expectedWillChange:3,previewToken:preview.previewToken,actor:'ops'});
    expect(apply.mock.calls[0][0].changes[0]).toMatchObject({afterExcluded:['CZ05','HDGC'],rowVersion:'17'});
  });
  it('hoàn tác cả đợt nếu một tờ đã thay đổi ngay lúc ghi',async()=>{
    const commands=[];
    const store = new PostgresLicenseReconcileStore({query:async sql=>{
      commands.push(sql.trim().split(/\s+/)[0]);
      return {rows:sql.trim().startsWith('SELECT')?[pgRow]:[]};
    }});
    const api = new LicenseReconcileService(store,serviceRules);
    const preview = await api.preview(scope,{mode:'period'});
    await expect(api.apply(scope,{mode:'period',expectedWillChange:1,actor:'ops',previewToken:preview.previewToken}))
      .rejects.toMatchObject({code:'preview_stale'});
    expect(commands.at(-1)).toBe('ROLLBACK');
    expect(commands).not.toContain('COMMIT');
  });
  it('chặn dùng lại bản xem trước khi tổng số đổi vẫn bằng nhau nhưng đã có cập nhật',async()=>{
    const rows = [{...pgRow}];
    const {api,apply} = service(rows);
    const preview = await api.preview(scope,{mode:'period'});
    const opts = {mode:'period',expectedWillChange:1,actor:'ops'};
    await expect(api.apply(scope,opts)).rejects.toMatchObject({code:'preview_stale'});
    rows[0].row_version='18';
    await expect(api.apply(scope,{...opts,previewToken:preview.previewToken})).rejects.toMatchObject({code:'preview_stale'});
    expect(apply).not.toHaveBeenCalled();
  });
  it('chặn đánh dấu đã rà soát khi bên thuê có thể làm thay đổi điểm giấy phép',async()=>{
    const row = buildCanonicalDeclaration({...pgRow,payer_state:'pending',payer_candidates:[agency],allow_direct:true,
      license_source_codes:raw.license_codes,license_codes:['CZ02'],license_rule_stamp:'s'});
    expect(row).toMatchObject({payerState:'pending',allowDirect:true,payerCandidates:[agency]});
    const store = {markDeclarationsReviewed:vi.fn(async()=>1),readDeclarationAlertConfig:async()=>null,readDeclarationAlertState:async()=>null,writeDeclarationAlertState:vi.fn()};
    const repository = {listDeclarationsByKeys:async()=>[row],listDeclarations:async()=>[]};
    const alerts = new DeclarationsAlertsService(repository,store,serviceRules);
    await expect(alerts.markReviewed(actor,['1_'])).rejects.toMatchObject({code:'license_pending'});
    expect(store.markDeclarationsReviewed).not.toHaveBeenCalled();
    row.licenseSourceCodes=['CZ02'];
    await expect(alerts.markReviewed(actor,['1_'])).resolves.toMatchObject({updated:1});
    expect(buildCanonicalDeclaration({...pgRow,license_rule_stamp:'manual',license_count:4})).toMatchObject({licenseManualCount:4});
  });
});
