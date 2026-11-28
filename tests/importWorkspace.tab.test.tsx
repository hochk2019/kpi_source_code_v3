import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  IMPORT_TAB_QUERY_PARAM,
  resolveImportTab,
  serializeImportTab,
  useImportWorkspaceTab,
} from '@/components/importWorkspace/useImportWorkspaceTab';
import type { ImportWorkspaceTabId } from '@/components/importWorkspace/importWorkspaceAccess';

const ALL: ImportWorkspaceTabId[] = ['list', 'import', 'history', 'settings'];
const STAFF: ImportWorkspaceTabId[] = ['list', 'import', 'history'];

describe('resolveImportTab / serializeImportTab', () => {
  it('dùng query importTab, không dùng tab', () => {
    expect(IMPORT_TAB_QUERY_PARAM).toBe('importTab');
    expect(resolveImportTab('?tab=import&importTab=history', ALL)).toBe('history');
    expect(resolveImportTab('?tab=history', ALL)).toBe('list');
  });
  it('giá trị lạ hoặc không được phép → tab đầu tiên', () => {
    expect(resolveImportTab('?importTab=xyz', ALL)).toBe('list');
    expect(resolveImportTab('?importTab=settings', STAFF)).toBe('list');
    expect(resolveImportTab('?importTab=history', [])).toBe('list');
  });
  it('serialize giữ mọi param khác', () => {
    const out = serializeImportTab('?section=a&tab=import&importTab=list', 'history');
    const p = new URLSearchParams(out);
    expect(out.startsWith('?')).toBe(true);
    expect(p.get('section')).toBe('a');
    expect(p.get('tab')).toBe('import');
    expect(p.get('importTab')).toBe('history');
  });
});

describe('useImportWorkspaceTab', () => {
  let replaceSpy: ReturnType<typeof vi.spyOn>;
  let pushSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    replaceSpy = vi.spyOn(window.history, 'replaceState');
    pushSpy = vi.spyOn(window.history, 'pushState');
  });
  afterEach(() => {
    replaceSpy.mockRestore();
    pushSpy.mockRestore();
  });

  it('?tab=import&importTab=history → history, không replace', () => {
    window.history.replaceState(null, '', '/?section=x&tab=import&importTab=history');
    replaceSpy.mockClear();
    const { result } = renderHook(() => useImportWorkspaceTab(ALL));
    expect(result.current.activeTab).toBe('history');
    expect(replaceSpy).not.toHaveBeenCalled();
    expect(pushSpy).not.toHaveBeenCalled();
  });

  it('importTab=xyz → list + replaceState, không pushState', () => {
    window.history.replaceState(null, '', '/?tab=import&importTab=xyz#h');
    replaceSpy.mockClear();
    const { result } = renderHook(() => useImportWorkspaceTab(ALL));
    expect(result.current.activeTab).toBe('list');
    expect(replaceSpy).toHaveBeenCalledTimes(1);
    expect(pushSpy).not.toHaveBeenCalled();
    expect(window.location.search).toContain('importTab=list');
    expect(window.location.search).toContain('tab=import');
    expect(window.location.hash).toBe('#h');
  });

  it('tab hợp lệ nhưng chưa có quyền → activeTab fallback, URL giữ nguyên deep-link', () => {
    window.history.replaceState(null, '', '/?importTab=settings');
    replaceSpy.mockClear();
    const { result } = renderHook(() => useImportWorkspaceTab(STAFF));
    expect(result.current.activeTab).toBe('list');
    expect(replaceSpy).not.toHaveBeenCalled();
    expect(new URLSearchParams(window.location.search).get('importTab')).toBe('settings');
  });

  it('quyền nâng từ hạn chế lên đầy đủ → deep-link sống lại', () => {
    window.history.replaceState(null, '', '/?importTab=import');
    const LIMITED: ImportWorkspaceTabId[] = ['list'];
    const { result, rerender } = renderHook(({ tabs }) => useImportWorkspaceTab(tabs), {
      initialProps: { tabs: LIMITED },
    });
    expect(result.current.activeTab).toBe('list');
    expect(new URLSearchParams(window.location.search).get('importTab')).toBe('import');
    rerender({ tabs: ALL });
    expect(result.current.activeTab).toBe('import');
  });

  it('setActiveTab pushState giữ section, tab; bỏ qua tab không hợp lệ', () => {
    window.history.replaceState(null, '', '/?section=s&tab=import&importTab=list');
    const { result } = renderHook(() => useImportWorkspaceTab(STAFF));
    pushSpy.mockClear();
    act(() => result.current.setActiveTab('settings'));
    expect(pushSpy).not.toHaveBeenCalled();
    expect(result.current.activeTab).toBe('list');
    act(() => result.current.setActiveTab('history'));
    expect(pushSpy).toHaveBeenCalledTimes(1);
    const p = new URLSearchParams(window.location.search);
    expect(p.get('section')).toBe('s');
    expect(p.get('tab')).toBe('import');
    expect(p.get('importTab')).toBe('history');
    expect(result.current.activeTab).toBe('history');
  });

  it('popstate đổi tab', () => {
    window.history.replaceState(null, '', '/?importTab=list');
    const { result } = renderHook(() => useImportWorkspaceTab(ALL));
    act(() => {
      window.history.replaceState(null, '', '/?importTab=import');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(result.current.activeTab).toBe('import');
  });

  it('bootstrap race: mount visibleTabs rỗng → không ghi đè deep-link, resolve đúng khi quyền load xong', () => {
    window.history.replaceState(null, '', '/?tab=import&importTab=settings');
    replaceSpy.mockClear();
    const { result, rerender } = renderHook(({ tabs }) => useImportWorkspaceTab(tabs), {
      initialProps: { tabs: [] as ImportWorkspaceTabId[] },
    });
    // Trong lúc quyền chưa load: URL deep-link phải được giữ nguyên.
    expect(replaceSpy).not.toHaveBeenCalled();
    expect(new URLSearchParams(window.location.search).get('importTab')).toBe('settings');
    rerender({ tabs: ALL });
    expect(result.current.activeTab).toBe('settings');
    expect(new URLSearchParams(window.location.search).get('importTab')).toBe('settings');
  });

  it('visibleTabs đổi → resolve lại', () => {
    window.history.replaceState(null, '', '/?importTab=settings');
    const { result, rerender } = renderHook(({ tabs }) => useImportWorkspaceTab(tabs), {
      initialProps: { tabs: ALL },
    });
    expect(result.current.activeTab).toBe('settings');
    rerender({ tabs: STAFF });
    expect(result.current.activeTab).toBe('list');
  });
});
