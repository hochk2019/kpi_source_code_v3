import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ImportApiError } from '@/components/importWorkspace/importApiErrors';
import { IMPORT_COPY } from '@/components/importWorkspace/importWorkspaceCopy';
import type { EcusConnectionProfileView } from '@/components/importWorkspace/importWorkspaceTypes';
import { EcusConnectionForm } from '@/components/importWorkspace/settings/EcusConnectionForm';
import { normalizeEcusConnectionDraft } from '@/components/importWorkspace/settings/ecusConnectionUtils';
import { defaultNewProfileConnection, suggestNewProfileName } from '@/components/importWorkspace/settings/ecusProfileUtils';

vi.mock('@/shared/toast', () => ({ toast: { success: vi.fn() } }));

const confirmMock = vi.hoisted(() => vi.fn(async () => true));
vi.mock('@/hooks/useAppDialog', () => ({
  useAppDialog: () => ({ alert: vi.fn(), confirm: confirmMock }),
  AppDialogProvider: ({ children }: { children: unknown }) => children,
}));

const COPY = IMPORT_COPY.settings.connection;
const SETTINGS = IMPORT_COPY.settings;

function conn(over: Record<string, unknown> = {}) {
  return {
    server: 'srv',
    database: 'db',
    user: 'sa',
    password: '',
    port: 1433,
    requestTimeout: 120,
    hasPassword: true,
    options: { encrypt: true, trustServerCertificate: false },
    ...over,
  };
}

function profile(id: string, name: string, isActive: boolean, connection = conn()): EcusConnectionProfileView {
  return { id, name, isActive, connection, updatedAt: null, updatedBy: null };
}

function makeApi(profiles: EcusConnectionProfileView[], activeProfileId: string) {
  let state = { profiles: [...profiles], activeProfileId };
  return {
    listEcusProfiles: vi.fn(async () => ({ profiles: state.profiles, activeProfileId: state.activeProfileId })),
    createEcusProfile: vi.fn(async ({ name, connection }) => {
      const p = profile(`profile-${state.profiles.length}`, name, false, connection);
      state = { ...state, profiles: [...state.profiles, p] };
      return { profile: p, profiles: state.profiles, activeProfileId: state.activeProfileId };
    }),
    updateEcusProfile: vi.fn(async (id, body) => {
      const profiles = state.profiles.map((p) => {
        if (p.id !== id) return p;
        return {
          ...p,
          name: body.name ?? p.name,
          connection: { ...p.connection, ...(body.connection ?? {}) },
        };
      });
      state = { ...state, profiles };
      const profileRow = profiles.find((p) => p.id === id)!;
      return { profile: profileRow, profiles, activeProfileId: state.activeProfileId };
    }),
    deleteEcusProfile: vi.fn(async (id) => {
      state = { profiles: state.profiles.filter((p) => p.id !== id), activeProfileId: state.activeProfileId };
      return state;
    }),
    activateEcusProfile: vi.fn(async (id) => {
      state = {
        activeProfileId: id,
        profiles: state.profiles.map((p) => ({ ...p, isActive: p.id === id })),
      };
      return state;
    }),
    testEcusProfile: vi.fn(async () => ({ database: { ok: true } })),
    get state() {
      return state;
    },
  };
}

async function setup(api = makeApi([profile('a', 'Mặc định', true)], 'a')) {
  render(<EcusConnectionForm api={api} />);
  await screen.findByLabelText(COPY.profileName);
  return api;
}

const radiogroup = () => screen.getByRole('radiogroup', { name: COPY.profilesTitle });

describe('EcusConnectionForm — hồ sơ kết nối', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    confirmMock.mockResolvedValue(true);
  });
  afterEach(cleanup);

  it('D5: hai hồ sơ, B đang dùng — radiogroup, nhãn Đang dùng, chọn sẵn hồ sơ đang dùng', async () => {
    await setup(makeApi([profile('a', 'A', false, conn({ server: 'S1' })), profile('b', 'B', true, conn({ server: 'S2' }))], 'b'));
    expect(within(radiogroup()).getAllByRole('radio')).toHaveLength(2);
    expect(screen.getAllByText(COPY.activeBadge)).toHaveLength(1);
    expect(within(radiogroup()).getByRole('radio', { name: /B/ })).toHaveAttribute('aria-checked', 'true');
    expect((screen.getByLabelText(COPY.server) as HTMLInputElement).value).toBe('S2');
  });

  it('D6: chọn hồ sơ A không đang dùng — form A, nút Dùng và Xóa bật', async () => {
    const api = await setup(makeApi([profile('a', 'A', false, conn({ server: 'SA' })), profile('b', 'B', true)], 'b'));
    fireEvent.click(within(radiogroup()).getByRole('radio', { name: /^A/ }));
    expect((screen.getByLabelText(COPY.server) as HTMLInputElement).value).toBe('SA');
    expect(screen.getByRole('button', { name: COPY.useProfile })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: COPY.deleteProfile })).not.toBeDisabled();
    expect(api.listEcusProfiles).toHaveBeenCalled();
  });

  it('D7: hồ sơ đang dùng — không có Dùng hồ sơ; Xóa vô hiệu', async () => {
    await setup(makeApi([profile('b', 'B', true)], 'b'));
    expect(screen.queryByRole('button', { name: COPY.useProfile })).toBeNull();
    expect(screen.getByRole('button', { name: COPY.deleteProfile })).toBeDisabled();
  });

  it('D8: sửa tên chưa lưu — Kiểm tra và Dùng vô hiệu, mô tả Lưu hồ sơ trước', async () => {
    await setup(makeApi([profile('a', 'A', false), profile('b', 'B', true)], 'b'));
    fireEvent.click(within(radiogroup()).getByRole('radio', { name: /^A/ }));
    fireEvent.change(screen.getByLabelText(COPY.profileName), { target: { value: 'A đổi' } });
    expect(screen.getByRole('button', { name: COPY.test })).toBeDisabled();
    expect(screen.getByRole('button', { name: COPY.useProfile })).toBeDisabled();
    expect(screen.getByText(COPY.testNeedsSave)).toBeInTheDocument();
  });

  it('D9: Thêm hồ sơ — create với tên và ECUS5VNACCS, timeout 120', async () => {
    const { toast } = await import('@/shared/toast');
    const api = await setup();
    fireEvent.click(screen.getByRole('button', { name: COPY.addProfile }));
    await waitFor(() => expect(api.createEcusProfile).toHaveBeenCalledWith({
      name: 'Hồ sơ mới',
      connection: expect.objectContaining({ database: 'ECUS5VNACCS', requestTimeout: 120, server: '' }),
    }));
    expect(toast.success).toHaveBeenCalledWith(COPY.toastAdded, { prefix: false });
    expect(within(radiogroup()).getByRole('radio', { name: /Hồ sơ mới/ })).toHaveAttribute('aria-checked', 'true');
  });

  it('D10: đã có Hồ sơ mới, thêm nữa → Hồ sơ mới 2', async () => {
    const api = await setup(makeApi([profile('x', 'Hồ sơ mới', true)], 'x'));
    fireEvent.click(screen.getByRole('button', { name: COPY.addProfile }));
    await waitFor(() => expect(api.createEcusProfile).toHaveBeenCalledWith(expect.objectContaining({ name: 'Hồ sơ mới 2' })));
  });

  it('D11: 10 hồ sơ — Thêm vô hiệu, mô tả Tối đa 10', async () => {
    const list = Array.from({ length: 10 }, (_, i) => profile(`p${i}`, `P${i}`, i === 0));
    await setup(makeApi(list, 'p0'));
    expect(screen.getByRole('button', { name: COPY.addProfile })).toBeDisabled();
    expect(screen.getByText(COPY.profileLimit)).toBeInTheDocument();
  });

  it('D12: lưu 409 profile_name_taken — lỗi trường Tên hồ sơ', async () => {
    const api = makeApi([profile('a', 'A', true)], 'a');
    api.updateEcusProfile.mockRejectedValueOnce(new ImportApiError(409, 'profile_name_taken', COPY.profileNameTaken));
    await setup(api);
    fireEvent.change(screen.getByLabelText(COPY.profileName), { target: { value: 'Trùng' } });
    fireEvent.click(screen.getByRole('button', { name: COPY.saveProfile }));
    const name = document.getElementById('profile-name') as HTMLInputElement;
    await waitFor(() => expect(name).toHaveAttribute('aria-invalid', 'true'));
    expect(name.getAttribute('aria-describedby')).toBe('profile-name-error');
    expect(document.getElementById('profile-name-error')?.textContent).toBe(COPY.profileNameTaken);
  });

  it('D13: Dùng hồ sơ → xác nhận → activate và toast', async () => {
    const { toast } = await import('@/shared/toast');
    const api = await setup(makeApi([profile('a', 'A', false, conn({ server: 'SA', database: 'DA' })), profile('b', 'B', true)], 'b'));
    fireEvent.click(within(radiogroup()).getByRole('radio', { name: /^A/ }));
    fireEvent.click(screen.getByRole('button', { name: COPY.useProfile }));
    await waitFor(() => expect(confirmMock).toHaveBeenCalled());
    expect(confirmMock.mock.calls[0][1]?.title).toBe('Chuyển sang hồ sơ «A»?');
    await waitFor(() => expect(api.activateEcusProfile).toHaveBeenCalledWith('a'));
    expect(toast.success).toHaveBeenCalledWith('Đã chuyển sang hồ sơ «A».', { prefix: false });
    expect(screen.getAllByText(COPY.activeBadge).length).toBeGreaterThan(0);
  });

  it('D14: Xóa hồ sơ → xác nhận → delete và chọn về hồ sơ đang dùng', async () => {
    const { toast } = await import('@/shared/toast');
    const api = await setup(makeApi([profile('a', 'A', false), profile('b', 'B', true)], 'b'));
    fireEvent.click(within(radiogroup()).getByRole('radio', { name: /^A/ }));
    fireEvent.click(screen.getByRole('button', { name: COPY.deleteProfile }));
    await waitFor(() => expect(api.deleteEcusProfile).toHaveBeenCalledWith('a'));
    expect(toast.success).toHaveBeenCalledWith('Đã xóa hồ sơ «A».', { prefix: false });
    await waitFor(() => expect(within(radiogroup()).getByRole('radio', { name: /^B/ })).toHaveAttribute('aria-checked', 'true'));
  });

  it('D15: Kiểm tra kết nối gọi testEcusProfile(id đang chọn)', async () => {
    const api = await setup(makeApi([profile('a', 'A', true)], 'a'));
    fireEvent.click(screen.getByRole('button', { name: COPY.test }));
    await waitFor(() => expect(api.testEcusProfile).toHaveBeenCalledWith('a'));
    expect(await screen.findByText(COPY.testOk)).toBeInTheDocument();
  });

  it('mật khẩu: placeholder giữ nguyên, preservePassword khi lưu', async () => {
    const api = await setup();
    const pw = screen.getByLabelText(COPY.password) as HTMLInputElement;
    expect(pw.value).toBe('');
    expect(pw.placeholder).toBe(COPY.passwordKept);
    fireEvent.change(screen.getByLabelText(COPY.server), { target: { value: 'srv2' } });
    fireEvent.click(screen.getByRole('button', { name: COPY.saveProfile }));
    await waitFor(() => expect(api.updateEcusProfile).toHaveBeenCalled());
    const body = api.updateEcusProfile.mock.calls[0][1];
    expect(body.preservePassword).toBe(true);
    expect(body.connection).not.toHaveProperty('password');
  });

  it('normalizeEcusConnectionDraft giữ options hợp lệ', () => {
    const kept = normalizeEcusConnectionDraft({
      connection: conn({ password: 'x' }),
    } as never);
    expect(kept.connection.password).toBe('');
    expect(suggestNewProfileName([profile('a', 'Hồ sơ mới', true)])).toBe('Hồ sơ mới 2');
    expect(defaultNewProfileConnection().database).toBe('ECUS5VNACCS');
  });
});