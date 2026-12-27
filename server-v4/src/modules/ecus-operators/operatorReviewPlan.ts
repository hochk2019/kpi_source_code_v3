import { createHash } from 'node:crypto';
import { EcusOperatorsHttpError } from './machinePlan.js';
import { FIRST_REVIEW_DAY, reliableTime, type OperatorEvidence } from './operatorEvidence.js';

export type ReviewMode = 'off' | 'suggest' | 'auto';
export type ReviewKind = 'cover' | 'transmit' | 'draft' | 'provisional' | 'review' | 'xml';
export type ReviewSource = 'suggestion' | 'auto' | 'manual' | 'undo';

export type ReviewSettings = {
  mode: ReviewMode;
  scope: 'selected' | 'all';
  taxCodes: string[];
  from: string;
  enabledAt: string;
  updatedAt: string;
  updatedBy: string;
};
export const REVIEW_SETTINGS_KEY = 'ecus_operator_review_v1';
export const defaultSettings: ReviewSettings = {
  mode: 'suggest', scope: 'selected', taxCodes: [], from: FIRST_REVIEW_DAY, enabledAt: '', updatedAt: '', updatedBy: '',
};

export const validDay = (input: unknown): input is string =>
  typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input) && Number.isFinite(Date.parse(input)) &&
  new Date(input).toISOString().slice(0, 10) === input;

export function parseOperatorSettings(body: Record<string, unknown>, now: Date, actor: string): ReviewSettings {
  const {mode, scope, from} = body;
  const rawCodes = body.taxCodes;
  if (mode !== 'off' && mode !== 'suggest' && mode !== 'auto') {
    throw new EcusOperatorsHttpError(400, 'invalid_request', 'Chọn Tắt, Chỉ gợi ý hoặc Tự xử lý.');
  }
  if (!validDay(from) || from < FIRST_REVIEW_DAY) {
    throw new EcusOperatorsHttpError(400, 'invalid_request', 'Chọn ngày áp dụng từ 01/12/2026 trở đi.');
  }
  if (scope !== 'all' && scope !== 'selected') {
    throw new EcusOperatorsHttpError(400, 'invalid_request', 'Chọn phạm vi áp dụng tự động.');
  }
  const taxCodes = Array.isArray(rawCodes) ? [...new Set(rawCodes)].sort() : [];
  if (taxCodes.length > 500 || taxCodes.some(code => typeof code !== 'string' || !/^(?:\d{10}|\d{12}|\d{13})$/.test(code))) {
    throw new EcusOperatorsHttpError(400, 'invalid_request', 'Kiểm tra danh sách mã số thuế.');
  }
  if (mode === 'auto' && scope === 'selected' && !taxCodes.length) {
    throw new EcusOperatorsHttpError(400, 'invalid_request', 'Chọn ít nhất một MST để tự xử lý.');
  }
  const updatedAt = now.toISOString();
  return { mode, scope, taxCodes: scope === 'selected' ? taxCodes : [], from, updatedAt, updatedBy: actor,
    enabledAt: mode === 'auto' ? updatedAt : '' };
}

export type ReviewProposal = {
  kind: ReviewKind;
  target: string;
  legacy: boolean;
  reason: string;
};

const review = (legacy: boolean, kind: ReviewKind, target: string, reason: string): ReviewProposal => ({ legacy, kind, target, reason });

export function classifyOperatorReview(e: OperatorEvidence): ReviewProposal | null {
  if (!e.assignee || !e.period || e.ambiguous) return null;
  const owner = e.assignee;
  const legacy = e.day < FIRST_REVIEW_DAY;
  const draftSeen = e.draft && reliableTime(e.draftAt);
  const provisionalSeen = e.provisional && reliableTime(e.provisionalAt);
  const officialSeen = e.official && e.officialLocal && reliableTime(e.officialAt);
  if (e.xml) {
    if (legacy || ![[e.draft, draftSeen], [e.provisional, provisionalSeen], [e.official, officialSeen]]
      .some(([name, local]) => local && name !== owner)) return null;
    return review(false,'xml','',
      'Có dấu vết sửa hoặc truyền tại Golden. Lịch sử trong tệp chưa xác định được người soạn ban đầu.');
  }

  const draft = draftSeen && (!officialSeen || e.draftAt <= e.officialAt) ? e.draft : '';
  const provisional = provisionalSeen && (!officialSeen || e.provisionalAt <= e.officialAt) ? e.provisional : '';
  const official = officialSeen ? e.official : '';
  if (![e.draft,e.provisional,e.official].some(person => person && person !== owner)) return null;
  if (draft && draft === provisional && draft === official && draft !== owner) {
    return review(legacy,'cover',draft,'Cả ba công đoạn đều quy về cùng một nhân viên khác.');
  }
  if (legacy) return null;
  if (!draft || !provisional || !official || new Set([owner,draft,provisional,official]).size > 2) {
    return review(false,'review','','Chưa đủ dấu vết nhất quán ở cả ba công đoạn.');
  }
  if (draft === owner && official !== owner) {
    return review(false,'transmit',owner,'Người phụ trách nhập nháp, người khác truyền chính thức.');
  }
  if (draft !== owner && official === owner) {
    return review(false,'draft',owner,'Người khác nhập nháp, người phụ trách truyền chính thức.');
  }
  if (draft === owner && official === owner && provisional !== owner) {
    return review(false,'provisional',owner,'Người khác chỉ truyền nháp.');
  }
  return review(false,'review','','Các công đoạn cần được xác minh trước khi chốt.');
}

export function mayAutoApply(e: OperatorEvidence, proposal: ReviewProposal | null, settings: ReviewSettings): boolean {
  return Boolean(settings.mode === 'auto' && proposal?.target && !proposal.legacy &&
    e.day >= FIRST_REVIEW_DAY && e.day >= settings.from && Date.parse(e.enrolled) >= Date.parse(settings.enabledAt) &&
    !e.reviewed && !e.split && !e.xml && !e.manual && !e.decision && !e.restored && e.staff === e.assignee &&
    (settings.scope === 'all' || settings.taxCodes.includes(e.mst)));
}

export function reviewToken(e: OperatorEvidence) {
  return createHash('sha256').update(JSON.stringify([
    e.id,e.day,e.period,e.changed,e.staff,e.team,e.assignee,e.reviewed,e.split,e.ambiguous,e.xml,e.manual,
    e.decision,e.decidedAt,e.officialLocal,e.draftFields,
    e.draft,e.draftPc,e.draftAt,e.provisional,e.provisionalPc,e.provisionalAt,e.official,e.officialPc,e.officialAt,
  ])).digest('hex').slice(0, 40);
}
