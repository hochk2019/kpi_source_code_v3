import { describe, expect, it } from 'vitest';
import { classifyOperatorReview, mayAutoApply, parseOperatorSettings, type ReviewSettings } from '../../server-v4/src/modules/ecus-operators/operatorReviewPlan.js';
import type { OperatorEvidence } from '../../server-v4/src/modules/ecus-operators/operatorEvidence.js';

const all = { id: '1', key: '1_', mst: '0123456789', period: '1', day: '2026-12-16', enrolled: '2026-12-16T11:01:00Z',
  staff: 'An', team: 'Tổ 1', assignee: 'An', draft: 'Bình', provisional: 'Bình', official: 'Bình',
  draftPc:'P1',draftFields:8,draftAt: '2026-12-16 09:00:00', provisionalAt: '2026-12-16 10:00:00',
  officialAt: '2026-12-16 11:00:00',officialLocal: true, split: false, xml: false, ambiguous: false, reviewed: false,
} as OperatorEvidence;
const classify = (patch: Partial<OperatorEvidence> = {}) => classifyOperatorReview({ ...all, ...patch });
const settings: ReviewSettings = { mode:'auto', scope:'selected', taxCodes:[all.mst], from:'2026-12-01',
  enabledAt:'2026-12-16T11:00:00Z', updatedAt:'2026-12-16T11:00:00Z', updatedBy:'admin' };

describe('quy tắc ba công đoạn ECUS', () => {
  it.each([
    ['Bình','Bình','Bình','cover','Bình'],
    ['An','An','Bình','transmit','An'],
    ['An','Bình','Bình','transmit','An'],
    ['Bình','Bình','An','draft','An'],
    ['Bình','An','An','draft','An'],
    ['An','Bình','An','provisional','An'],
    ['An','An','An',null,null],
    ['Bình','An','Bình','review',''],
    ['Bình','Chi','An','review',''],
    ['Bình','','An','review',''],
    ['', 'Bình','Bình','review',''],
  ])('%s / %s / %s → %s', (draft, provisional, official, kind, target) => {
    const result=classify({draft, provisional, official});
    if (kind) expect(result).toMatchObject({kind,target});
    else expect(result).toBeNull();
  });
  it('XML có máy nháp nội bộ chỉ chờ xem, log mang theo không được coi là tại chỗ', () => {
    expect(classify({xml:true,officialLocal:false,provisionalAt:'2026-12-15 00:00:00'})).toMatchObject({kind:'xml',target:''});
    expect(classify({xml:true,officialLocal:false,draft:'',provisionalAt:'2026-12-15 00:00:00'})).toBeNull();
  });
  it('không suy máy sửa sau khi truyền là người nhập nháp', () => {
    expect(classify({draftAt:'2026-12-16 11:10:00'})).toMatchObject({kind:'review',target:''});
  });
  it('mốc 01/12 và thời điểm bật áp dụng riêng', () => {
    expect(classify({day:'2026-11-28'})).toMatchObject({kind:'cover',legacy:true});
    expect(classify({day:'2026-11-28',draft:''})).toBeNull();
    for(const x of [{day:'2026-11-30'},{enrolled:'2026-12-16T10:59:00Z'},{reviewed:true},{split:true},
      {manual:true},{decision:'keep'},{staff:'Chi'},{ambiguous:true},{mst:'0000000000'},{restored:true}]) {
      const e={...all,...x}; expect(mayAutoApply(e, classifyOperatorReview(e), settings)).toBe(false);
    }
    expect(mayAutoApply(all,classify(),settings)).toBe(true);
    expect(mayAutoApply(all,classify(),{...settings,mode:'suggest'})).toBe(false);
  });
  it('khóa mốc cũ, bộ chọn MST và chế độ chỉ quản trị mới ghi', () => {
    const now = new Date('2026-12-27T12:00:00Z');
    expect(() => parseOperatorSettings({...settings,from:'2026-11-30'},now,'admin')).toThrow();
    expect(() => parseOperatorSettings({...settings,taxCodes:[]},now,'admin')).toThrow();
    expect(parseOperatorSettings(settings,now,'admin').enabledAt).toBe(now.toISOString());
  });
});
