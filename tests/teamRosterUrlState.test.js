// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';

import { readTeamRosterUrlState, writeTeamRosterUrlState } from '@/components/team-roster/model/urlState.js';

const setUrl = (url) => {
  window.history.replaceState({}, '', url);
};

beforeEach(() => {
  setUrl('/');
});

// Design 6.8: q, left=1, panel (attention|history), member; mặc định không ghi; tham số khác giữ nguyên.
describe('readTeamRosterUrlState', () => {
  it('URL trống: toàn mặc định', () => {
    expect(readTeamRosterUrlState('')).toEqual({ q: '', left: false, panel: '', member: '' });
  });

  it('đọc đủ tham số có trong URL', () => {
    expect(readTeamRosterUrlState('?q=huong&left=1&panel=history&member=m42')).toEqual({
      q: 'huong', left: true, panel: 'history', member: 'm42',
    });
  });

  it('panel lạ bị loại về mặc định; left khác "1" là false', () => {
    const state = readTeamRosterUrlState('?panel=xyz&left=0');
    expect(state.panel).toBe('');
    expect(state.left).toBe(false);
  });
});

describe('writeTeamRosterUrlState', () => {
  it('ghi giá trị khác mặc định, giữ tab và tham số lạ', () => {
    setUrl('/?tab=teams&view=grid');
    writeTeamRosterUrlState({ q: 'lan', left: true, panel: 'attention' });
    const params = new URLSearchParams(window.location.search);
    expect(params.get('tab')).toBe('teams');
    expect(params.get('view')).toBe('grid');
    expect(params.get('q')).toBe('lan');
    expect(params.get('left')).toBe('1');
    expect(params.get('panel')).toBe('attention');
  });

  it('giá trị mặc định không xuất hiện trong URL', () => {
    setUrl('/?tab=teams');
    writeTeamRosterUrlState({ q: '', left: false, panel: '', member: '' });
    expect(window.location.search).toBe('?tab=teams');
  });

  it('ghi một chiều không đụng các chiều khác; xóa bằng cách về mặc định', () => {
    setUrl('/?tab=teams&q=huong&member=m7&panel=history');
    writeTeamRosterUrlState({ member: '' });
    const params = new URLSearchParams(window.location.search);
    expect(params.get('q')).toBe('huong');
    expect(params.get('panel')).toBe('history');
    expect(params.get('member')).toBeNull();
  });
});
