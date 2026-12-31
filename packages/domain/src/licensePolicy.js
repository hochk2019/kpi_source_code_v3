import { isYmd, normalizeRuleTimeline, resolveRuleEntry } from './ruleTimeline.js';
import { splitAgencyList } from './agencyLabel.js';

const text = value => String(value ?? '').trim();
const norm = value => text(value).toUpperCase();
const tax = value => text(value).replace(/[.\s-]/g, '');
const validTax = value => typeof value === 'string' && /^\d{10}(?:-?\d{3})?$/.test(value.trim());
const list = value => Array.isArray(value) ? value : [];
const unique = codes => [...new Set(list(codes).map(norm).filter(Boolean))].sort();
const priorities = { all: 1, direct: 2, agency: 2, declaration: 3 };

export function hasLicenseHistory(timeline, from) {
  const entries = normalizeRuleTimeline(timeline);
  const current = from && resolveRuleEntry(entries,from);
  return entries.some(entry => (!from || entry === current || entry.effectiveFrom >= from)
    && entry.rules?.license?.exceptions?.length);
}

// Equal priority + same subject + overlapping dates must have at most one decision per code.
export function validateLicenseExceptions(license) {
  if (!license || typeof license !== 'object') return [];
  const errors = [];
  const common = new Set(unique(license.exclude?.codes));
  const names = new Map();
  for (const agency of list(license.exclude?.agencies)) {
    if (!agency?.taxCode) continue;
    const key = norm(agency.agency);
    if (!validTax(agency.taxCode)) errors.push('MST đại lý không hợp lệ.');
    if (names.has(key) && names.get(key) !== tax(agency.taxCode)) errors.push('Một tên đại lý đang có hai MST.');
    names.set(key, tax(agency.taxCode));
  }
  if (license.exceptions === undefined) return errors;
  if (!Array.isArray(license.exceptions) || license.exceptions.length > 2000) return [...errors,'Danh sách ngoại lệ không hợp lệ hoặc vượt 2.000 dòng.'];
  const intervals = new Map();
  const legacy = new Map();
  for (const [i, r] of license.exceptions.entries()) {
    const fail = message => errors.push('Ngoại lệ ' + (i+1) + ' — ' + message);
    if (!r || !validTax(r.taxCode) || !Object.hasOwn(priorities,r.scope) || !['exclude','include'].includes(r.action)) {
      fail('Kiểm tra MST, phạm vi và cách tính.');
      continue;
    }
    if (r.scope === 'agency' && (!validTax(r.agencyTaxCode) || tax(r.taxCode) === tax(r.agencyTaxCode))) fail('Chọn MST đại lý khác khách hàng.');
    if (r.scope === 'declaration' && (typeof r.declarationNo !== 'string' || !/^\d{11,12}$/.test(r.declarationNo))) fail('Nhập đúng số tờ khai gồm 11 hoặc 12 chữ số.');
    if (!isYmd(r.from) || (r.to && (!isYmd(r.to) || r.to < r.from))) fail('Kiểm tra thời gian hiệu lực.');
    if (typeof r.reason !== 'string' || !r.reason.trim() || r.reason.length > 500) fail('Nhập lý do từ 1 đến 500 ký tự.');
    if (r.agencyName != null && (typeof r.agencyName !== 'string' || r.agencyName.length > 255)) fail('Tên đại lý không hợp lệ.');
    const codes = unique(r.codes);
    if (!codes.length || codes.length > 100 || codes.length !== list(r.codes).length || r.codes.some(c => typeof c !== 'string' || !/^[A-Z0-9._-]{1,30}$/.test(norm(c)))) {
      fail('Chọn mã giấy phép hợp lệ, không trùng nhau.');
      continue;
    }
    const agencyId = tax(r.agencyTaxCode);
    if (r.scope === 'agency' && r.agencyName) {
      const key = norm(r.agencyName);
      if (names.has(key) && names.get(key) !== agencyId) fail('Tên và MST đại lý không khớp.');
      names.set(key,agencyId);
    }
    const identity = r.scope === 'agency' ? agencyId : r.scope === 'declaration' ? r.declarationNo : '';
    if (r.legacyAgency != null) {
      if (!['direct','agency'].includes(r.scope) || typeof r.legacyAgency !== 'string' ||
          !text(r.legacyAgency) || r.legacyAgency.length > 120) fail('Tên đại lý cũ không hợp lệ.');
      const key = tax(r.taxCode) + '|' + norm(r.legacyAgency);
      const previous = legacy.get(key) ?? [];
      if (previous.some(p => tax(p.agencyTaxCode) !== agencyId &&
          (!r.to || p.from <= r.to) && (!p.to || r.from <= p.to))) fail('Tên cũ đang chỉ tới hai bên thuê.');
      previous.push(r);
      legacy.set(key,previous);
    }
    for (const code of codes) {
      if (r.action === 'include' && common.has(code)) fail(code+' thuộc danh sách loại trừ chung.');
      const key = [tax(r.taxCode),r.scope,identity,code].join('|');
      const previous = intervals.get(key) ?? [];
      if (previous.some(p => (!r.to || p.from <= r.to) && (!p.to || r.from <= p.to))) fail('Trùng thời gian áp dụng mã '+code+' cho cùng đối tượng.');
      previous.push(r);
      intervals.set(key,previous);
    }
  }
  return [...new Set(errors)];
}

function payerChoices(row, candidatesFromRules) {
  const decision = row.payerDecision ?? row.payer_decision ?? {};
  const state = row.payerState || decision.state;
  const id = tax(row.payerTaxCode || decision.payerTaxCode);
  const name = norm(row.agencyText ?? (row.agency || row.agency_text || row.dai_ly || row.hqAgency || row.agent));
  const names = row.agencyKeys || [name,...splitAgencyList(name),...Array.from(name.matchAll(/\(([^)]+)\)/g), m=>m[1])].map(norm);
  const direct = {direct:true,names:[],id:''};
  if (state === 'direct') return [direct];
  // Only the exact past label for this customer and day. Never override an identified payer.
  const legacy = !id && state !== 'pending' && name &&
    candidatesFromRules.find(r => norm(r.legacyAgency) === name);
  if (legacy) return legacy.scope === 'direct' ? [direct] :
    [{ direct:false,id:tax(legacy.agencyTaxCode),names:[norm(legacy.agencyName)] }];
  if (state !== 'pending' && (id || names.some(Boolean))) return [{direct:false,id,names}];
  const choices = list(row.payerCandidates ?? decision.candidates).map(a=>({
    id:tax(a?.taxCode), names:[norm(a?.name)], direct:false,
  }));
  if (!choices.length) {
    // Missing agency text is not a confirmation of direct billing.
    for (const r of candidatesFromRules) {
      if (r.scope === 'agency') choices.push({id:tax(r.agencyTaxCode),names:[norm(r.agencyName)],direct:false});
    }
    choices.push({id:'',names:[],direct:false});
    choices.push(direct);
  } else if (row.allowDirect ?? decision.direct) choices.push(direct);
  return choices;
}

function matches(choice, id, name) {
  if (choice.direct) return false;
  if (id && choice.id) return tax(id) === choice.id;
  return !!name && choice.names.includes(norm(name));
}

function decide(code, choice, applicable, agencyRules) {
  let winner;
  for (const r of applicable) {
    if (!r.codes.some(c => norm(c) === code)) continue;
    if (r.scope === 'direct' && !choice.direct) continue;
    if (r.scope === 'agency' && !matches(choice,r.agencyTaxCode,r.agencyName)) continue;
    if (!winner || priorities[winner.scope] < priorities[r.scope]) winner = r;
  }
  if (winner) {
    const label = {declaration:'Riêng tờ khai',agency:'Theo khách và đại lý',direct:'Khách trực tiếp',all:'Theo MST'}[winner.scope];
    return {status:winner.action,reason:label+' — '+text(winner.reason)};
  }
  const excluded = agencyRules.find(r => matches(choice,r.taxCode,r.agency) && list(r.codes).some(c=>norm(c)===code));
  return excluded ? {status:'exclude', reason:'Loại trừ theo đại lý '+excluded.agency} :
    {status:'include',reason:'Đủ điều kiện theo bộ quy tắc'};
}

function summarize(sourceCodes, decisions) {
  const codes = status => decisions.filter(d=>d.status === status).map(d=>d.code);
  return {sourceCodes, decisions, includedCodes:codes('include'),excludedCodes:codes('exclude'),pendingCodes:codes('pending')};
}

const amount = (license, code) => Number(list(license.codePoints).find(p=>norm(p?.code)===code)?.points ?? license.defaultPoints) || 0;

export function evaluateLicensePolicy(row = {}, rules = {}) {
  const sourceCodes = unique(row.sourceCodes ?? row.licenseSourceCodes ?? row.licenseCodes);
  if (!sourceCodes.length) return summarize([],[]);
  const license = rules?.license ?? {};
  const customer = tax(row.tax_code || row.mst || row.taxCode);
  const date = text(row.date || row.declared_at || row.declaredAt || row.day).slice(0,10);
  const number = text(row.so_tk_full || row.declaration_no_raw || row.declarationNo || row.so_tk || row.declaration_no);
  const active = list(license.exceptions).filter(r => r && customer && tax(r.taxCode) === customer && isYmd(date)
    && r.from <= date && (!r.to || r.to >= date) && (r.scope !== 'declaration' || number === r.declarationNo));
  const agencyRules = list(license.exclude?.agencies);
  const choices = payerChoices(row,active);
  for (const choice of choices) {
    if (!choice.direct && !choice.id) {
      const match = agencyRules.find(r => r.taxCode && choice.names.includes(norm(r.agency)));
      if (match) choice.id = tax(match.taxCode);
    }
  }
  const common = new Set(unique(license.exclude?.codes));
  return summarize(sourceCodes,sourceCodes.map(code=>{
    if (common.has(code)) return {code,status:'exclude',reason:'Loại trừ chung',points:0};
    const outcomes = choices.map(choice=>decide(code,choice,active,agencyRules));
    const result = outcomes[0];
    if (outcomes.some(x=>x.status !== result.status)) {
      return {code,status:'pending',reason:'Cần xác nhận bên thuê để quyết định điểm giấy phép',points:0};
    }
    const reason = outcomes.some(x=>x.reason !== result.reason) ? 'Các bên thuê có cùng kết quả' : result.reason;
    return {code,status:result.status,reason,points:result.status==='include'?amount(license,code):0};
  }));
}

// A read must not re-open historical decisions when a later rule is published.
export function evaluateStoredLicenses(row, rules) {
  const evaluation = evaluateLicensePolicy(row,rules);
  if (!row.licenseReconciled && !row.licenseRuleStamp && !row.license_rule_stamp) return evaluation;
  const included = new Set(unique(row.licenseCodes));
  return summarize(evaluation.sourceCodes,evaluation.decisions.map(d=>{
    const kept = included.has(d.code);
    if (d.status === 'pending' && !kept) return d;
    if (kept === (d.status === 'include') && d.status !== 'pending') return d;
    return {code:d.code,status:kept?'include':'exclude',reason:'Theo kết quả đối chiếu đã lưu',points:kept?amount(rules?.license ?? {},d.code):0};
  }));
}

export function previewLicenseRow(row, rules) {
  if (!row.licenseSourceCodes?.length || row.reviewed || row.licenseManualCount != null || row.manual_license_count != null ||
      (row.licenseRuleStamp || row.license_rule_stamp)==='manual') return row;
  const { includedCodes, excludedCodes, pendingCodes } = evaluateLicensePolicy(row,rules);
  return {...row,licenseReconciled:true,licenseCodes:includedCodes,licenseExcludedCodes:[...excludedCodes,...pendingCodes],
    licenseManualCount:undefined,manual_license_count:undefined,license_count:includedCodes.length,licenses:includedCodes.length};
}
