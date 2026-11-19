import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ImportApiError } from '@/components/importWorkspace/importApiErrors';
import { IMPORT_COPY } from '@/components/importWorkspace/importWorkspaceCopy';
import { useSettingsForm } from '@/components/importWorkspace/settings/useSettingsForm';

const toastSuccess = vi.hoisted(() => vi.fn());
vi.mock('@/shared/toast', () => ({ toast: { success: toastSuccess } }));

interface Cfg { name: string }

async function setup(save: (d: Cfg) => Promise<Cfg>) {
  const load = vi.fn().mockResolvedValue({ name: 'a' });
  const hook = renderHook(() => useSettingsForm<Cfg>(load, save));
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  return hook;
}

describe('useSettingsForm', () => {
  beforeEach(() => toastSuccess.mockClear());

  it('tải dữ liệu ban đầu, chưa dirty', async () => {
    const { result } = await setup(async (d) => d);
    expect(result.current.initial).toEqual({ name: 'a' });
    expect(result.current.draft).toEqual({ name: 'a' });
    expect(result.current.dirty).toBe(false);
  });

  it('sửa nháp → dirty; submit thành công lấy kết quả server, hết dirty, toast', async () => {
    const save = vi.fn(async (d: Cfg) => ({ name: `${d.name}!` }));
    const { result } = await setup(save);
    act(() => result.current.setDraft((p) => ({ ...p, name: 'b' })));
    expect(result.current.dirty).toBe(true);
    let ok = false;
    await act(async () => { ok = await result.current.submit(); });
    expect(ok).toBe(true);
    expect(save).toHaveBeenCalledWith({ name: 'b' });
    expect(result.current.initial).toEqual({ name: 'b!' });
    expect(result.current.draft).toEqual({ name: 'b!' });
    expect(result.current.dirty).toBe(false);
    expect(toastSuccess).toHaveBeenCalledWith(IMPORT_COPY.settings.saved, { prefix: false });
  });

  it('submit lỗi giữ draft, đặt error, không toast', async () => {
    const save = vi.fn().mockRejectedValue(new ImportApiError(500, '', 'x'));
    const { result } = await setup(save);
    act(() => result.current.setDraft(() => ({ name: 'b' })));
    let ok = true;
    await act(async () => { ok = await result.current.submit(); });
    expect(ok).toBe(false);
    expect(result.current.draft).toEqual({ name: 'b' });
    expect(result.current.dirty).toBe(true);
    expect(result.current.error?.status).toBe(500);
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it('reset trả draft về initial', async () => {
    const { result } = await setup(async (d) => d);
    act(() => result.current.setDraft(() => ({ name: 'zzz' })));
    act(() => result.current.reset());
    expect(result.current.draft).toEqual({ name: 'a' });
    expect(result.current.dirty).toBe(false);
  });

  it('tải lỗi đặt error', async () => {
    const load = vi.fn().mockRejectedValue(new ImportApiError(0, 'network', 'm'));
    const { result } = renderHook(() => useSettingsForm<Cfg>(load, async (d) => d));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error?.code).toBe('network');
    expect(result.current.draft).toBeNull();
  });
});
