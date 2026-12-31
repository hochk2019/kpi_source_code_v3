import { describe, expect, it } from 'vitest';
import { evaluateLicensePolicy, evaluateStoredLicenses, validateLicenseExceptions, hasLicenseHistory } from '../packages/domain/src/licensePolicy.js';
import { computeKPI } from '../packages/domain/src/reportingKpiComputation.js';
import { computeLicenseSnapshot } from '../packages/domain/src/licenseSummary.js';
import { explainKPI } from '../packages/domain/src/kpiExplain.js';
import { reconcileLicenseCodes } from '../packages/domain/src/licenseReconcile.js';
import { normalizeRule, computeKPI as browserScore } from '../src/lib/rules.js';

const ak = { taxCode:'0104498189', scope:'agency', agencyTaxCode:'0103440965', agencyName:'G&B', codes:['CZ02','CZ05'], action:'include', from:'2026-01-01', to:'2026-12-31', reason:'Golden xin' };
const direct = { taxCode:'2300664446', scope:'direct', codes:['ZK02'], action:'exclude', from:ak.from, reason:'Khách xin' };
const decl = { taxCode:ak.taxCode, scope:'declaration', declarationNo:'108079881450', codes:['CZ02'], action:'exclude', from:ak.from, reason:'Riêng lô hàng' };
const license = { defaultPoints:2, codePoints:[{code:'CZ02',points:5}], exclude:{codes:['HDGC'],agencies:[{agency:'G&B',taxCode:'0103440965',codes:['CZ02','CZ05','HY02']}]}, exceptions:[ak,direct,decl] };
const rules={groups:{},license};
const row={tax_code:ak.taxCode, date:'2026-01-01', agency:'G&B',payerTaxCode:ak.agencyTaxCode,payerState:'agency',licenseSourceCodes:['cz02','CZ02','CZ05','HDGC','HY02']};
describe('Giấy phép theo công việc thực tế',()=>{
 it('xét cả mốc lịch chứa ngày áp dụng và mốc sẽ bị thay thế',()=>{
   const timeline=[{id:'1',effectiveFrom:'2026-01-01',rules},{id:'2',effectiveFrom:'2026-03-01',rules:{license:{}}}];
   expect(hasLicenseHistory(timeline,'2026-01-15')).toBe(true);
   expect(hasLicenseHistory(timeline,'2026-03-15')).toBe(false);
 });
 it('nhãn cũ chỉ dùng cho đúng MST và không ghi đè bên thuê đã xác nhận',()=>{
   const config={license:{...license,exceptions:[{...direct,legacyAgency:'YOUSTELL'},{...ak,legacyAgency:'AK-G&B'}]}};
   const input={mst:direct.taxCode,date:row.date,agency:'Youstell',sourceCodes:['ZK02']};
   expect(evaluateLicensePolicy(input,config).excludedCodes).toEqual(['ZK02']);
   expect(evaluateLicensePolicy({...input,mst:ak.taxCode},config).includedCodes).toEqual(['ZK02']);
   expect(evaluateLicensePolicy({...input,payerTaxCode:ak.agencyTaxCode},config).includedCodes).toEqual(['ZK02']);
   expect(evaluateLicensePolicy({...input,mst:ak.taxCode,agency:'AK-G&B',sourceCodes:['CZ02','HY02']},config).includedCodes).toEqual(['CZ02']);
 });
 it('one policy for import, summary, explanation, reports and editor',()=>{
   const input={...row,licenseCodes:row.licenseSourceCodes};
   expect(reconcileLicenseCodes({...row,sourceCodes:row.licenseSourceCodes,agencyText:'G&B'},rules).includedCodes).toEqual(['CZ02','CZ05']);
   expect(computeLicenseSnapshot(input,rules).includedCount).toBe(2);
   expect(computeKPI(input,rules)).toBe(7);
   expect(browserScore(input,rules)).toBe(7);
   expect(explainKPI(input,rules).total).toBe(7);
   expect(normalizeRule(rules).license).toMatchObject({exceptions:license.exceptions,exclude:license.exclude});
 });
 it('keeps payer identity when renamed and isolates other customers, payers and dates',()=>{
   const solve=x=>evaluateLicensePolicy({...row,...x},rules).includedCodes;
   expect(solve({agency:'renamed',date:'2026-12-31'})).toEqual(['CZ02','CZ05']);
   expect(solve({payerTaxCode:'0107332632'})).toEqual(['CZ02','CZ05','HY02']);
   expect(solve({tax_code:'0104498188'})).toEqual([]);
   expect(solve({date:'2027-01-01'})).toEqual([]);
   expect(solve({so_tk_full:decl.declarationNo})).toEqual(['CZ05']);
   expect(solve({so_tk_full:'108079881451'})).toEqual(['CZ02','CZ05']);
   expect(solve({payerTaxCode:undefined,agency:'G&B'})).toEqual(['CZ02','CZ05']);
 });
 it('pending only where possible answers differ, blank is not proof of direct',()=>{
   const x={date:row.date,tax_code:direct.taxCode,licenseSourceCodes:['ZK02','HDGC','KZ01']};
   expect(evaluateLicensePolicy({...x,payerState:'direct'},rules).excludedCodes).toEqual(['HDGC','ZK02']);
   expect(evaluateLicensePolicy(x,rules).pendingCodes).toEqual(['ZK02']);
   const input={...x,payerDecision:{state:'pending',direct:true,candidates:[{taxCode:ak.agencyTaxCode,name:'G&B'}]}};
   expect(evaluateLicensePolicy(input,rules)).toMatchObject({includedCodes:['KZ01'],pendingCodes:['ZK02']});
   expect(reconcileLicenseCodes({...input,sourceCodes:x.licenseSourceCodes},rules)).toMatchObject({excludedCodes:['HDGC','ZK02'],pendingCodes:['ZK02']});
 });
 it('never restores common exclusions and blocks invalid overlapping entries',()=>{
   const a={...ak,codes:['HDGC']};
   expect(evaluateLicensePolicy(row,{license:{...license,exceptions:[a]}}).excludedCodes).toContain('HDGC');
   expect(validateLicenseExceptions(license)).toEqual([]);
   for(const e of [a,{...ak,from:ak.to,action:'exclude'},{...ak,from:'2026-02-30'},{...ak,reason:' '},{...ak,agencyTaxCode:''},{...decl,declarationNo:'11'}])
     expect(validateLicenseExceptions({...license,exceptions:[ak,e]}).length).toBeGreaterThan(0);
 });
 it('preserves stored exclusions and flags manual input',()=>{
   const saved={...row,licenseReconciled:true,licenseCodes:['CZ05'],licenseExcludedCodes:['HDGC','HY02','CZ02']};
   expect(evaluateStoredLicenses(saved,rules).includedCodes).toEqual(['CZ05']);
   expect(computeKPI(saved,rules)).toBe(2);
   expect(computeKPI({...saved,licenseManualCount:4},rules)).toBe(8);
 });
});
