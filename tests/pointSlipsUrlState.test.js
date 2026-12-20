// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';

import { readPointSlipsUrlState, writePointSlipsUrlState } from '@/components/point-slips/model/urlState.js';

// Design 5.1: mac dinh khong ghi; moi tham so round-trip; status/group la thi bo;
// tham so khac cua URL (tab, section) duoc giu nguyen.
beforeEach(() => {
  window.history.replaceState(null, '', '/?tab=abc&section=xyz');
});

describe('readPointSlipsUrlState', () => {
  it('mặc định: mọi tham số rỗng, mine bật, form đóng', () => {
    const state = readPointSlipsUrlState('');
    expect(state).toEqual({
      month: '', q: '', status: '', team: '', group: '', staff: '',
      mine: true, slip: '', new: false, ref: '',
    });
  });

  it('đọc đủ từng tham số', () => {
    const state = readPointSlipsUrlState('?month=2026-11&q=ha&status=pending&team=T%E1%BB%95%201&group=cancel&staff=H%C3%A0&mine=0&slip=a1&new=1&ref=309');
    expect(state.month).toBe('2026-11');
    expect(state.q).toBe('ha');
    expect(state.status).toBe('pending');
    expect(state.team).toBe('Tổ 1');
    expect(state.group).toBe('cancel');
    expect(state.staff).toBe('Hà');
    expect(state.mine).toBe(false);
    expect(state.slip).toBe('a1');
    expect(state.new).toBe(true);
    expect(state.ref).toBe('309');
  });

  it('status lạ thì rơi về rỗng', () => {
    expect(readPointSlipsUrlState('?status=hacking').status).toBe('');
    expect(readPointSlipsUrlState('?status=approved').status).toBe('approved');
    expect(readPointSlipsUrlState('?status=rejected').status).toBe('rejected');
  });

  it('group lạ thì rơi về rỗng', () => {
    expect(readPointSlipsUrlState('?group=hacking').group).toBe('');
    for (const key of ['cancel', 'correction', 'support', 'tax', 'attitude']) {
      expect(readPointSlipsUrlState(`?group=${key}`).group).toBe(key);
    }
  });

  it('month sai dạng thì rơi về rỗng', () => {
    expect(readPointSlipsUrlState('?month=11/2026').month).toBe('');
    expect(readPointSlipsUrlState('?month=2026-11').month).toBe('2026-11');
  });
});

describe('writePointSlipsUrlState', () => {
  it('ghi từng tham số và round-trip qua read', () => {
    writePointSlipsUrlState({ month: '2026-11' });
    expect(readPointSlipsUrlState(window.location.search).month).toBe('2026-11');
    writePointSlipsUrlState({ q: 'ha', status: 'pending', team: 'Tổ 1', group: 'support', staff: 'Hà', mine: false, slip: 'a1', new: true, ref: '309' });
    const state = readPointSlipsUrlState(window.location.search);
    expect(state).toEqual({
      month: '2026-11', q: 'ha', status: 'pending', team: 'Tổ 1', group: 'support', staff: 'Hà',
      mine: false, slip: 'a1', new: true, ref: '309',
    });
  });

  it('giá trị mặc định không được ghi vào URL', () => {
    window.history.replaceState(null, '', '/');
    writePointSlipsUrlState({ mine: true, new: false, status: '', month: '' });
    expect(window.location.search).toBe('');
    writePointSlipsUrlState({ mine: false });
    expect(window.location.search).toContain('mine=0');
    writePointSlipsUrlState({ mine: true });
    expect(window.location.search).not.toContain('mine');
  });

  it('patch không xoá tham số không liên quan', () => {
    writePointSlipsUrlState({ q: 'ha' });
    expect(window.location.search).toContain('tab=abc');
    expect(window.location.search).toContain('section=xyz');
    writePointSlipsUrlState({ q: '' });
    expect(window.location.search).not.toContain('q=');
    expect(window.location.search).toContain('tab=abc');
  });
});
