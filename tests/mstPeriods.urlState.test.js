// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';

import { readMstPeriodsUrlState, writeMstPeriodsUrlState } from '@/components/mst-periods/model/urlState.js';

const setUrl = (url) => {
  window.history.replaceState({}, '', url);
};

const searchParams = () => new URLSearchParams(window.location.search);

beforeEach(() => {
  setUrl('/');
});

describe('readMstPeriodsUrlState', () => {
  it.each(['customers', 'signals'])('giữ tab %s qua tải lại', (mstTab) => {
    writeMstPeriodsUrlState({ mstTab });
    expect(readMstPeriodsUrlState(window.location.search).mstTab).toBe(mstTab);
  });
  it('đọc đủ tham số: giá trị có trong URL, giá trị thiếu nhận mặc định', () => {
    setUrl('/?mstTab=hq&state=pending&page=3&mst=0101234567');

    expect(readMstPeriodsUrlState(window.location.search)).toEqual({
      mstTab: 'hq',
      q: '',
      state: 'pending',
      staff: '',
      team: '',
      origin: '',
      changed: '',
      page: 3,
      mst: '0101234567',
      mstView: 'assignment',
      agency: '',
      handoverTo: '',
      handoverFrom: '',
    });
  });

  it('URL trống: toàn mặc định', () => {
    expect(readMstPeriodsUrlState('')).toEqual({
      mstTab: 'mst',
      q: '',
      state: '',
      staff: '',
      team: '',
      origin: '',
      changed: '',
      page: 1,
      mst: '',
      mstView: 'assignment',
      agency: '',
      handoverTo: '',
      handoverFrom: '',
    });
  });

  it('agency=new được giữ, giá trị khác bị loại', () => {
    expect(readMstPeriodsUrlState('?agency=new').agency).toBe('new');
    expect(readMstPeriodsUrlState('?agency=bogus').agency).toBe('');
  });

  it('chỉ giữ tab hồ sơ cho MST đang mở', () => {
    setUrl('/?mst=0101234567&mstView=profile');
    expect(writeMstPeriodsUrlState({ q: 'Vina' }).mstView).toBe('profile');
    expect(writeMstPeriodsUrlState({ mst: '0101234568' }).mstView).toBe('assignment');
    expect(searchParams().has('mstView')).toBe(false);
    expect(readMstPeriodsUrlState('?mstView=history').mstView).toBe('assignment');
    expect(readMstPeriodsUrlState('?mst=0101234567&mstView=other').mstView).toBe('assignment');
  });

  it('state lạ bị loại (tính như không có)', () => {
    expect(readMstPeriodsUrlState('?state=bogus').state).toBe('');
  });

  it.each(['pending', 'partial', 'expired', 'conflict', 'assigned', 'not_required', 'review'])('state hợp lệ %s được giữ', (state) => {
    expect(readMstPeriodsUrlState(`?state=${state}`).state).toBe(state);
  });

  it('mstTab lạ về mặc định mst; origin/changed lạ bị loại; page không hợp lệ về 1', () => {
    const state = readMstPeriodsUrlState('?mstTab=bogus&origin=xyz&changed=90&page=khong-phai-so');
    expect(state).toMatchObject({ mstTab: 'mst', origin: '', changed: '', page: 1 });
  });

  it.each(['0', '-2', '2.5'])('page %s không phải số nguyên từ 1 → về 1', (page) => {
    expect(readMstPeriodsUrlState(`?page=${page}`).page).toBe(1);
  });

  it('q, staff, team giữ nguyên văn (đã giải mã URL)', () => {
    const state = readMstPeriodsUrlState('?q=c%C3%B4ng+ty&staff=Nguy%E1%BB%85n%20Th%E1%BB%8B%20H%C6%B0%C6%A1ng&team=T%E1%BB%95%201');
    expect(state).toMatchObject({ q: 'công ty', staff: 'Nguyễn Thị Hương', team: 'Tổ 1' });
  });
});

describe('writeMstPeriodsUrlState', () => {
  it('ghi giá trị mặc định: tham số biến mất khỏi URL, tham số ngoài (tab, section) còn nguyên', () => {
    setUrl('/?tab=mst-hq&section=operations&mstTab=hq&state=pending&page=3&mst=0101234567');

    writeMstPeriodsUrlState({ mstTab: 'mst', state: '', page: 1, mst: '' });

    const params = searchParams();
    expect(params.has('mstTab')).toBe(false);
    expect(params.has('state')).toBe(false);
    expect(params.has('page')).toBe(false);
    expect(params.has('mst')).toBe(false);
    expect(params.get('tab')).toBe('mst-hq');
    expect(params.get('section')).toBe('operations');
  });

  it('ghi giá trị khác mặc định: tham số xuất hiện trong URL', () => {
    setUrl('/?tab=mst-hq');

    writeMstPeriodsUrlState({ state: 'pending', q: 'playwright', page: 3, mst: '0101234567' });

    const params = searchParams();
    expect(params.get('state')).toBe('pending');
    expect(params.get('q')).toBe('playwright');
    expect(params.get('page')).toBe('3');
    expect(params.get('mst')).toBe('0101234567');
    expect(params.get('tab')).toBe('mst-hq');
  });

  it('ghi một phần: các chiều không đụng vào giữ giá trị đang có trong URL', () => {
    setUrl('/?state=conflict&staff=Nguy%E1%BB%85n%20Th%E1%BB%8B%20H%C6%B0%C6%A1ng&page=2');

    writeMstPeriodsUrlState({ mst: '0109999999' });

    const params = searchParams();
    expect(params.get('state')).toBe('conflict');
    expect(params.get('staff')).toBe('Nguyễn Thị Hương');
    expect(params.get('page')).toBe('2');
    expect(params.get('mst')).toBe('0109999999');
  });

  it('đóng panel (mst rỗng) xóa tham số mst, không đụng các tham số khác', () => {
    setUrl('/?tab=mst-hq&mst=0101234567&state=assigned');

    writeMstPeriodsUrlState({ mst: '' });

    const params = searchParams();
    expect(params.has('mst')).toBe(false);
    expect(params.get('state')).toBe('assigned');
    expect(params.get('tab')).toBe('mst-hq');
  });

  it('xóa hết giá trị khỏi URL thì không còn dấu ? trống', () => {
    setUrl('/?state=pending');

    writeMstPeriodsUrlState({ state: '' });

    expect(window.location.search).toBe('');
  });

  it('giá trị không hợp lệ khi ghi bị chuẩn hóa như khi đọc', () => {
    setUrl('/');

    writeMstPeriodsUrlState({ state: 'bogus', page: -4 });

    const params = searchParams();
    expect(params.has('state')).toBe(false);
    expect(params.has('page')).toBe(false);
  });

  it('trả về trạng thái sau khi gộp', () => {
    setUrl('/?state=pending');

    const next = writeMstPeriodsUrlState({ page: 2 });

    expect(next).toMatchObject({ state: 'pending', page: 2 });
  });
});
