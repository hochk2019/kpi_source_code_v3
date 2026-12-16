import bcrypt from 'bcryptjs';

import { getPermissionTemplate, mergePermissions, normalizeRoleKey, PERMISSION_LABELS, ROLE_LABELS } from '../../../../packages/domain/src/accountRoles.js';
import type { SystemEventInput, SystemEventWriter } from '../admin/systemEvents.js';
import type { AuthStore } from './authStore.js';
import {
  generateTemporaryPassword,
  hashPassword,
  LOGIN_LOCK_AFTER,
  MIN_PASSWORD_LENGTH,
  normalizeDisplayName,
  normalizeNullableText,
  normalizeStoredAccountRecord,
  sanitizeAuthAccount,
  sortAuthAccounts,
  toUsernameKey,
} from './authShared.js';
import type { AccountAdminRecord, AuthAccountRecord, AuthAccountStatus, AuthAccountView } from './authTypes.js';

// Nhận diện mạng của máy khách (design 7.1) do controller đọc từ request và
// truyền xuống — service không phụ thuộc Express.
export type AuthNetworkContext = {
  ip?: string | null;
  machineName?: string | null;
  userAgent?: string | null;
};

export type AuthServiceDeps = {
  events?: SystemEventWriter;
};

export type LoginPayload = {
  username: string;
  password: string;
};

type PermissionOverrides = Partial<Record<string, boolean | undefined>>;

export type CreateAccountPayload = {
  username: string;
  // design 4.4: tùy chọn — thiếu thì máy chủ sinh mật khẩu tạm.
  password?: string;
  role?: string;
  name?: string;
  permissions?: PermissionOverrides;
  memberId?: string | null;
  memberName?: string | null;
  teamId?: string | null;
  teamName?: string | null;
};

export type UpdateAccountPayload = {
  role?: string;
  name?: string;
  permissions?: PermissionOverrides;
  memberId?: string | null;
  memberName?: string | null;
  teamId?: string | null;
  teamName?: string | null;
  // design 4.5: khóa/mở khóa tài khoản; xóa mềm và khôi phục đi qua route riêng.
  status?: 'active' | 'locked';
};

export type SetAccountPasswordPayload = {
  username: string;
  // design 4.4: tùy chọn — thiếu thì máy chủ sinh mật khẩu tạm.
  password?: string;
};

export type ChangeOwnPasswordPayload = {
  username: string;
  currentPassword: string;
  newPassword: string;
};

export class AuthHttpError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
    readonly extras?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'AuthHttpError';
  }
}

// cng-gtdy.23: khóa loại trừ trong tiến trình, gắn với STORE (không phải từng
// service instance) — mọi thao tác đọc-sửa-ghi tài khoản trên cùng một kho
// chạy tuần tự. Nhờ đó hai quản trị viên cùng sửa (kể cả hai tài khoản khác
// nhau) không đọc phải trạng thái cũ của nhau rồi ghi đè, và guard "phải còn
// một người giữ quyền quản lý tài khoản" đếm trên trạng thái thật. Ứng dụng
// chạy một tiến trình máy chủ duy nhất nên khóa trong bộ nhớ là đủ.
const accountMutationQueues = new WeakMap<AuthStore, Promise<void>>();

function withAccountMutationLock<T>(authStore: AuthStore, operation: () => Promise<T>): Promise<T> {
  const queue = accountMutationQueues.get(authStore) ?? Promise.resolve();
  const run = queue.then(operation);
  accountMutationQueues.set(
    authStore,
    run.then(
      () => undefined,
      () => undefined,
    ),
  );
  return run;
}

export class AuthService {
  constructor(
    private readonly authStore: AuthStore,
    private readonly deps: AuthServiceDeps = {},
  ) {}

  private withAccountMutationLock<T>(operation: () => Promise<T>): Promise<T> {
    return withAccountMutationLock(this.authStore, operation);
  }

  // design 4.3: thứ tự kiểm tra cố định — không tồn tại/đã xóa, bị khóa, đang
  // khóa tạm, rồi mới so mật khẩu. Không xóa phiên cũ khi đăng nhập (L5: nhiều
  // máy cùng lúc). Khi store thiếu các thành viên tùy chọn (SQLite) thì không
  // có khóa tạm, không có last-login: sai mật khẩu luôn trả câu trơn.
  async login(payload: LoginPayload, network?: AuthNetworkContext): Promise<{
    user: AuthAccountView;
    token: string;
    expiresAt: number;
  }> {
    const accounts = await this.listAccountsIncludingLocked();
    const account = findAccount(accounts, payload.username);
    const usernameInput = `${payload.username ?? ''}`.trim();

    // (1) không biết tài khoản hoặc tài khoản đã xóa.
    if (!account || accountStatusOf(account) === 'deleted') {
      await this.recordEvent({
        area: 'auth',
        action: 'login.failed',
        actor: null,
        subject: usernameInput || null,
        summary: 'Đăng nhập sai mật khẩu',
        payload: { username: usernameInput },
      }, network);
      throw new AuthHttpError(401, 'invalid_credentials', 'Sai tên đăng nhập hoặc mật khẩu.');
    }

    // (2) tài khoản bị quản trị viên khóa.
    if (accountStatusOf(account) === 'locked') {
      await this.recordEvent({
        area: 'auth',
        action: 'login.failed',
        actor: null,
        subject: account.username,
        summary: 'Đăng nhập sai mật khẩu',
        payload: { username: account.username },
      }, network);
      throw new AuthHttpError(403, 'account_locked', 'Tài khoản đã bị khóa. Liên hệ quản trị viên.');
    }

    // (3) đang trong thời gian khóa tạm — kể cả khi mật khẩu đúng.
    const lockedUntilMs = lockedUntilTimeOf(account);
    if (lockedUntilMs !== null && lockedUntilMs > Date.now()) {
      throw this.buildLoginLockedError(lockedUntilMs);
    }

    const ok = await bcrypt.compare(payload.password, account.passwordHash);
    if (!ok) {
      if (!this.authStore.recordLoginFailure) {
        await this.recordEvent({
          area: 'auth',
          action: 'login.failed',
          actor: null,
          subject: account.username,
          summary: 'Đăng nhập sai mật khẩu',
          payload: { username: account.username },
        }, network);
        throw new AuthHttpError(401, 'invalid_credentials', 'Sai tên đăng nhập hoặc mật khẩu.');
      }

      const failure = await this.authStore.recordLoginFailure(account.username, new Date());
      // (5) lần sai thứ 10: khóa tạm 5 phút.
      if (failure.lockedUntil && failure.lockedUntil.getTime() > Date.now()) {
        await this.recordEvent({
          area: 'auth',
          action: 'login.locked',
          actor: null,
          subject: account.username,
          summary: 'Tài khoản tạm khóa 5 phút vì nhập sai mật khẩu 10 lần',
          payload: { username: account.username },
        }, network);
        throw this.buildLoginLockedError(failure.lockedUntil.getTime());
      }

      // (4) còn lượt thử.
      const remaining = Math.max(0, LOGIN_LOCK_AFTER - failure.failedCount);
      await this.recordEvent({
        area: 'auth',
        action: 'login.failed',
        actor: null,
        subject: account.username,
        summary: 'Đăng nhập sai mật khẩu',
        payload: { username: account.username },
      }, network);
      throw new AuthHttpError(
        401,
        'invalid_credentials',
        `Sai tên đăng nhập hoặc mật khẩu. Còn ${remaining} lần thử, sau đó tài khoản tạm khóa 5 phút.`,
      );
    }

    // (6) đúng mật khẩu.
    await this.authStore.recordLoginSuccess?.(account.username, new Date());
    const session = await this.authStore.createSession(account.username, {
      ip: network?.ip ?? null,
      machineName: network?.machineName ?? null,
      userAgent: network?.userAgent ?? null,
    });

    await this.recordEvent({
      area: 'auth',
      action: 'login.ok',
      actor: account.username,
      subject: account.username,
      summary: 'Đăng nhập',
    }, network);

    return {
      user: sanitizeAuthAccountWithFlags(account),
      token: session.token,
      expiresAt: session.expiresAt,
    };
  }

  async restoreSession(token: string): Promise<{
    user: AuthAccountView | null;
    expiresAt: number | null;
    clearCookie: boolean;
    viewAsBy: string | null;
  }> {
    const context = await this.readSessionAccount(token);
    if (!context) {
      return {
        user: null,
        expiresAt: null,
        clearCookie: Boolean(`${token ?? ''}`.trim()),
        viewAsBy: null,
      };
    }

    return {
      user: await this.sanitizeWithStoreFlags(context.account),
      expiresAt: context.expiresAt,
      clearCookie: false,
      viewAsBy: context.viewAsBy,
    };
  }

  async logout(token: string, network?: AuthNetworkContext): Promise<void> {
    const normalizedToken = `${token ?? ''}`.trim();
    if (!normalizedToken) {
      return;
    }

    const session = await this.authStore.readSession(normalizedToken);
    await this.authStore.deleteSession(normalizedToken);
    if (session) {
      await this.recordEvent({
        area: 'auth',
        action: 'logout',
        actor: session.username,
        subject: session.username,
        summary: 'Đăng xuất',
      }, network);
    }
  }

  async listAccounts(token: string): Promise<{ accounts: AuthAccountView[] }> {
    await this.requireAccountManager(token);
    const accounts = await this.authStore.listAccounts();

    return {
      accounts: accounts.map((entry) => sanitizeAuthAccount(entry)!).filter(Boolean),
    };
  }

  async createAccount(token: string, payload: CreateAccountPayload, network?: AuthNetworkContext): Promise<{
    account: AuthAccountView;
    accounts: AuthAccountView[];
    temporaryPassword?: string;
  }> {
    return this.withAccountMutationLock(() => this.createAccountInner(token, payload, network));
  }

  private async createAccountInner(token: string, payload: CreateAccountPayload, network?: AuthNetworkContext): Promise<{
    account: AuthAccountView;
    accounts: AuthAccountView[];
    temporaryPassword?: string;
  }> {
    const actor = await this.requireAccountManager(token);
    const accounts = await this.authStore.listAccounts();
    const username = `${payload.username ?? ''}`.trim();

    if (!username) {
      throw new AuthHttpError(400, 'invalid_request', 'Thiếu tài khoản cần tạo.');
    }
    // design 4.4: password tùy chọn — thiếu thì sinh mật khẩu tạm; dù có hay
    // không, tài khoản mới đều phải đổi mật khẩu ở lần đăng nhập đầu.
    const explicitPassword = typeof payload.password === 'string' ? payload.password.trim() : '';
    let temporaryPassword: string | undefined;
    let rawPassword = explicitPassword;
    if (!rawPassword) {
      temporaryPassword = generateTemporaryPassword();
      rawPassword = temporaryPassword;
    } else if (rawPassword.length < MIN_PASSWORD_LENGTH) {
      throw new AuthHttpError(
        400,
        'invalid_request',
        `Mật khẩu cần tối thiểu ${MIN_PASSWORD_LENGTH} ký tự.`,
      );
    }
    if (findAccount(accounts, username)) {
      throw new AuthHttpError(409, 'conflict', 'Tài khoản đã tồn tại.');
    }

    const role = normalizeRoleKey(payload.role);
    const nextAccount = normalizeStoredAccountRecord({
      username,
      passwordHash: await hashPassword(rawPassword),
      role,
      name: normalizeDisplayName(payload.name, username),
      permissions: mergePermissions(role, payload.permissions),
      updatedAt: new Date().toISOString(),
      ...resolveMemberFields(payload, null),
    });

    if (!nextAccount) {
      throw new AuthHttpError(400, 'invalid_request', 'Không thể tạo tài khoản.');
    }

    const nextAccounts = [...accounts, nextAccount];
    sortAuthAccounts(nextAccounts);
    // cng-gtdy.23: ghi đúng dòng của tài khoản mới — không ghi lại cả bảng,
    // nên thao tác đồng thời trên tài khoản khác không bị ghi đè.
    if (this.authStore.saveAccount) {
      await this.authStore.saveAccount(nextAccount);
    } else {
      await this.authStore.saveAccounts(nextAccounts);
    }
    if (this.authStore.setMustChangePassword) {
      await this.authStore.setMustChangePassword(nextAccount.username, true);
    }

    await this.recordEvent(
      {
        area: 'account',
        action: 'created',
        actor: actor.username,
        subject: nextAccount.username,
        summary: `Tạo tài khoản ${nextAccount.username}, vai trò ${ROLE_LABELS[role] ?? role}`,
      },
      network,
    );

    const accountView = sanitizeAuthAccount(nextAccount)!;
    if (this.authStore.setMustChangePassword) {
      accountView.mustChangePassword = true;
    }

    return {
      account: accountView,
      accounts: nextAccounts.map((entry) => sanitizeAuthAccount(entry)!).filter(Boolean),
      ...(temporaryPassword ? { temporaryPassword } : {}),
    };
  }

  async updateAccount(
    token: string,
    usernameInput: string,
    payload: UpdateAccountPayload,
    network?: AuthNetworkContext,
  ): Promise<{
    account: AuthAccountView;
    accounts: AuthAccountView[];
  }> {
    return this.withAccountMutationLock(() => this.updateAccountInner(token, usernameInput, payload, network));
  }

  private async updateAccountInner(
    token: string,
    usernameInput: string,
    payload: UpdateAccountPayload,
    network?: AuthNetworkContext,
  ): Promise<{
    account: AuthAccountView;
    accounts: AuthAccountView[];
  }> {
    const actor = await this.requireAccountManager(token);
    // design 4.5: khóa/mở khóa cần nhìn cả tài khoản đang locked — đọc đầy đủ
    // khi store hỗ trợ; tài khoản deleted coi như không tồn tại.
    const allAccounts = this.authStore.listAllAccounts
      ? await this.authStore.listAllAccounts()
      : await this.authStore.listAccounts();
    const username = `${usernameInput ?? ''}`.trim();

    const current = findAccount(allAccounts, username);
    if (!current || accountStatusOf(current) === 'deleted') {
      throw new AuthHttpError(404, 'not_found', 'Không tìm thấy tài khoản.');
    }

    // --- Phần trạng thái (design 4.5): chỉ nhận 'active' | 'locked'. ---
    const nextStatus = payload.status;
    const statusChanging = nextStatus !== undefined && nextStatus !== accountStatusOf(current);
    // Vi phạm G2 ghi nhận trước nhưng throw sau — G1 được kiểm tra trước (design 3.4).
    const selfLockViolation =
      Boolean(statusChanging) &&
      nextStatus === 'locked' &&
      toUsernameKey(actor.username) === toUsernameKey(current.username);

    // --- Phần hồ sơ/vai trò/quyền: giữ nguyên luật G3 từ A3. ---
    const nextRole = normalizeRoleKey(payload.role ?? current.role);
    const roleChanging = payload.role !== undefined && nextRole !== normalizeRoleKey(current.role);

    // G3 (design 3.4): đổi vai trò thì quyền về đúng mẫu của vai trò mới — mọi sửa quyền tay
    // trong cùng yêu cầu bị bỏ qua; quản trị viên chỉnh lại quyền ở bước sau.
    const nextPermissions = roleChanging
      ? getPermissionTemplate(nextRole)
      : // G2: ap phan quyen gui len TREN quyen hien tai — hai quan tri vien cung sua thi
        // quyen nguoi kia vua cap khong bi ghi de (client chi gui o vua doi).
        mergePermissions(nextRole, { ...current.permissions, ...(payload.permissions ?? {}) });

    const nextAccount = normalizeStoredAccountRecord({
      ...stripAccountAdminFields(current),
      role: nextRole,
      name: payload.name !== undefined ? normalizeDisplayName(payload.name, current.username) : current.name,
      permissions: nextPermissions,
      updatedAt: new Date().toISOString(),
      ...resolveMemberFields(payload, current),
    });

    if (!nextAccount) {
      throw new AuthHttpError(400, 'invalid_request', 'Không thể cập nhật tài khoản.');
    }

    const profileChanging =
      nextAccount.role !== current.role ||
      nextAccount.name !== current.name ||
      nextAccount.memberId !== current.memberId ||
      nextAccount.teamId !== current.teamId;
    const permissionDiff = diffPermissionKeys(current.permissions, nextPermissions);
    const permissionsChanging = !roleChanging && (permissionDiff.added.length > 0 || permissionDiff.removed.length > 0);

    // G1 trước G2 (design 3.4): đếm holder trên trạng thái CUỐI CÙNG sau khi áp
    // dụng mọi thay đổi — cả status lẫn quyền — nên phải giữ cột quản trị khi đếm;
    // không được để hệ thống mất người giữ quyền quản lý tài khoản cuối cùng.
    const nextStates = allAccounts.map((entry) => {
      if (toUsernameKey(entry.username) !== toUsernameKey(current.username)) {
        return entry;
      }
      return {
        ...entry,
        ...nextAccount,
        status: statusChanging ? nextStatus! : accountStatusOf(entry),
      };
    });
    if (countAccountManagers(nextStates) <= 0) {
      throw new AuthHttpError(409, 'last_admin', 'Phải còn ít nhất một tài khoản đang dùng có quyền quản lý tài khoản.');
    }
    if (selfLockViolation) {
      throw new AuthHttpError(409, 'self_forbidden', 'Bạn không tự khóa hay xóa tài khoản của chính mình được.');
    }

    // cng-gtdy.23: ghi đúng dòng của tài khoản đang sửa — không ghi lại cả
    // bảng, nên thao tác đồng thời trên tài khoản khác không bị ghi đè.
    if (this.authStore.saveAccount) {
      await this.authStore.saveAccount(nextAccount);
    } else {
      const nextAccounts = nextStates.map((entry) => stripAccountAdminFields(entry));
      sortAuthAccounts(nextAccounts);
      await this.authStore.saveAccounts(nextAccounts);
    }

    if (statusChanging && this.authStore.setAccountStatus) {
      await this.authStore.setAccountStatus(current.username, nextStatus!);
      if (nextStatus === 'locked') {
        await this.authStore.deleteSessionsForUser(current.username);
      }
    }

    // --- Sự kiện hệ thống (design 6.1). ---
    if (statusChanging) {
      await this.recordEvent(
        {
          area: 'account',
          action: nextStatus === 'locked' ? 'locked' : 'unlocked',
          actor: actor.username,
          subject: current.username,
          summary: `${nextStatus === 'locked' ? 'Khóa' : 'Mở khóa'} tài khoản ${current.username}`,
        },
        network,
      );
    }
    if (roleChanging) {
      await this.recordEvent(
        {
          area: 'account',
          action: 'role',
          actor: actor.username,
          subject: current.username,
          summary: `Đổi vai trò của ${current.username}: ${ROLE_LABELS[normalizeRoleKey(current.role)] ?? current.role} thành ${ROLE_LABELS[nextRole] ?? nextRole}`,
        },
        network,
      );
    }
    if (permissionsChanging) {
      const parts: string[] = [];
      if (permissionDiff.added.length > 0) {
        parts.push(`thêm ${permissionDiff.added.map((key) => PERMISSION_LABELS[key] ?? key).join(', ')}`);
      }
      if (permissionDiff.removed.length > 0) {
        parts.push(`bớt ${permissionDiff.removed.map((key) => PERMISSION_LABELS[key] ?? key).join(', ')}`);
      }
      await this.recordEvent(
        {
          area: 'account',
          action: 'permissions',
          actor: actor.username,
          subject: current.username,
          summary: `Đổi quyền của ${current.username}: ${parts.join(', ')}`,
          payload: { added: permissionDiff.added, removed: permissionDiff.removed },
        },
        network,
      );
    }
    if (profileChanging && !roleChanging) {
      await this.recordEvent(
        {
          area: 'account',
          action: 'profile',
          actor: actor.username,
          subject: current.username,
          summary: `Sửa thông tin tài khoản ${current.username}`,
        },
        network,
      );
    }

    const accountView = sanitizeAuthAccount(nextAccount)!;
    const refreshed = await this.authStore.listAccounts();

    return {
      account: accountView,
      accounts: refreshed.map((entry) => sanitizeAuthAccount(entry)!).filter(Boolean),
    };
  }

  async setAccountPassword(
    token: string,
    payload: SetAccountPasswordPayload,
    network?: AuthNetworkContext,
  ): Promise<{
    account: AuthAccountView;
    accounts: AuthAccountView[];
    temporaryPassword?: string;
  }> {
    return this.withAccountMutationLock(() => this.setAccountPasswordInner(token, payload, network));
  }

  private async setAccountPasswordInner(
    token: string,
    payload: SetAccountPasswordPayload,
    network?: AuthNetworkContext,
  ): Promise<{
    account: AuthAccountView;
    accounts: AuthAccountView[];
    temporaryPassword?: string;
  }> {
    const actor = await this.requireAccountManager(token);
    const accounts = await this.authStore.listAccounts();
    const username = `${payload.username ?? ''}`.trim();
    const currentIndex = accounts.findIndex(
      (entry) => toUsernameKey(entry.username) === toUsernameKey(username),
    );

    if (currentIndex < 0) {
      throw new AuthHttpError(404, 'not_found', 'Không tìm thấy tài khoản.');
    }
    // design 4.4: password tùy chọn — thiếu thì sinh mật khẩu tạm và bắt đổi
    // ở lần đăng nhập kế tiếp.
    const explicitPassword = typeof payload.password === 'string' ? payload.password.trim() : '';
    let temporaryPassword: string | undefined;
    let rawPassword = explicitPassword;
    if (!rawPassword) {
      temporaryPassword = generateTemporaryPassword();
      rawPassword = temporaryPassword;
    } else if (rawPassword.length < MIN_PASSWORD_LENGTH) {
      throw new AuthHttpError(
        400,
        'invalid_request',
        `Mật khẩu cần tối thiểu ${MIN_PASSWORD_LENGTH} ký tự.`,
      );
    }

    const current = accounts[currentIndex];
    const nextAccount = normalizeStoredAccountRecord({
      ...current,
      passwordHash: await hashPassword(rawPassword),
      updatedAt: new Date().toISOString(),
    });

    if (!nextAccount) {
      throw new AuthHttpError(400, 'invalid_request', 'Không thể cập nhật mật khẩu tài khoản.');
    }

    accounts[currentIndex] = nextAccount;
    sortAuthAccounts(accounts);
    // cng-gtdy.23: ghi đúng một dòng khi store hỗ trợ.
    if (this.authStore.saveAccount) {
      await this.authStore.saveAccount(nextAccount);
    } else {
      await this.authStore.saveAccounts(accounts);
    }
    await this.authStore.deleteSessionsForUser(nextAccount.username);
    if (this.authStore.setMustChangePassword) {
      await this.authStore.setMustChangePassword(nextAccount.username, true);
    }
    // tasks.md B6: reset mật khẩu xóa khóa tạm — người dùng đăng nhập được ngay.
    if (this.authStore.clearLoginLock) {
      await this.authStore.clearLoginLock(nextAccount.username);
    }

    await this.recordEvent(
      {
        area: 'account',
        action: 'password.reset',
        actor: actor.username,
        subject: nextAccount.username,
        summary: `Đặt lại mật khẩu cho ${nextAccount.username}`,
      },
      network,
    );

    return {
      account: sanitizeAuthAccount(nextAccount)!,
      accounts: accounts.map((entry) => sanitizeAuthAccount(entry)!).filter(Boolean),
      ...(temporaryPassword ? { temporaryPassword } : {}),
    };
  }

  async deleteAccount(
    token: string,
    usernameInput: string,
    network?: AuthNetworkContext,
  ): Promise<{ accounts: AuthAccountView[] }> {
    return this.withAccountMutationLock(() => this.deleteAccountInner(token, usernameInput, network));
  }

  private async deleteAccountInner(
    token: string,
    usernameInput: string,
    network?: AuthNetworkContext,
  ): Promise<{ accounts: AuthAccountView[] }> {
    const actor = await this.requireAccountManager(token);
    // design 4.5: xóa mềm — đọc đầy đủ khi store hỗ trợ để xóa được cả tài khoản
    // đang locked. cng-gtdy.23: xóa là đánh dấu deleted tường minh qua
    // setAccountStatus, không trông chờ vào luật "vắng mặt = đã xóa" (đã bỏ).
    const accounts = this.authStore.listAllAccounts
      ? await this.authStore.listAllAccounts()
      : await this.authStore.listAccounts();
    const username = `${usernameInput ?? ''}`.trim();
    const target = findAccount(accounts, username);

    if (!target || accountStatusOf(target) === 'deleted') {
      throw new AuthHttpError(404, 'not_found', 'Không tìm thấy tài khoản.');
    }
    const remaining = accounts.filter(
      (entry) => toUsernameKey(entry.username) !== toUsernameKey(username),
    );

    // G1 trước G2 (design 3.4): xóa holder cuối cùng — kể cả khi đó là chính mình — báo last_admin.
    // Đếm trên bản ghi còn nguyên cột trạng thái: holder là tài khoản ACTIVE có accountManage.
    if (isHolder(target) && countAccountManagers(remaining) <= 0) {
      throw new AuthHttpError(409, 'last_admin', 'Phải còn ít nhất một tài khoản đang dùng có quyền quản lý tài khoản.');
    }
    // G2: không ai tự xóa tài khoản của chính mình.
    if (toUsernameKey(actor.username) === toUsernameKey(username)) {
      throw new AuthHttpError(409, 'self_forbidden', 'Bạn không tự khóa hay xóa tài khoản của chính mình được.');
    }

    // cng-gtdy.23: xóa tường minh đúng một dòng — không ghi lại cả bảng, nên
    // tài khoản tạo đồng thời không bị đánh dấu xóa nhầm. Store thiếu
    // setAccountStatus (SQLite) thì ghi lại danh sách đã lọc như trước.
    if (this.authStore.setAccountStatus) {
      await this.authStore.setAccountStatus(target.username, 'deleted');
    } else {
      await this.authStore.saveAccounts(remaining.map((entry) => stripAccountAdminFields(entry)));
    }
    await this.authStore.deleteSessionsForUser(username);

    await this.recordEvent(
      {
        area: 'account',
        action: 'deleted',
        actor: actor.username,
        subject: target.username,
        summary: `Xóa tài khoản ${target.username}`,
      },
      network,
    );

    const refreshed = await this.authStore.listAccounts();
    return {
      accounts: refreshed.map((entry) => sanitizeAuthAccount(entry)!).filter(Boolean),
    };
  }

  // design 4.5: khôi phục tài khoản đã xóa (deleted → active); 404 khi tài
  // khoản không tồn tại hoặc không ở trạng thái deleted. Store không hỗ trợ
  // vòng đời (SQLite fallback) không lưu tài khoản deleted nên luôn 404.
  async restoreAccount(
    token: string,
    usernameInput: string,
    network?: AuthNetworkContext,
  ): Promise<{ accounts: AuthAccountView[] }> {
    const actor = await this.requireAccountManager(token);
    const username = `${usernameInput ?? ''}`.trim();

    if (!this.authStore.listAllAccounts || !this.authStore.setAccountStatus) {
      throw new AuthHttpError(404, 'not_found', 'Không tìm thấy tài khoản.');
    }

    const allAccounts = await this.authStore.listAllAccounts();
    const target = findAccount(allAccounts, username);
    if (!target || accountStatusOf(target) !== 'deleted') {
      throw new AuthHttpError(404, 'not_found', 'Không tìm thấy tài khoản.');
    }

    await this.authStore.setAccountStatus(target.username, 'active');

    await this.recordEvent(
      {
        area: 'account',
        action: 'restored',
        actor: actor.username,
        subject: target.username,
        summary: `Khôi phục tài khoản ${target.username}`,
      },
      network,
    );

    const refreshed = await this.authStore.listAccounts();
    return {
      accounts: refreshed.map((entry) => sanitizeAuthAccount(entry)!).filter(Boolean),
    };
  }

  async changeOwnPassword(
    token: string,
    payload: ChangeOwnPasswordPayload,
    network?: AuthNetworkContext,
  ): Promise<{
    account: AuthAccountView;
    token: string;
    expiresAt: number;
  }> {
    return this.withAccountMutationLock(() => this.changeOwnPasswordInner(token, payload, network));
  }

  private async changeOwnPasswordInner(
    token: string,
    payload: ChangeOwnPasswordPayload,
    network?: AuthNetworkContext,
  ): Promise<{
    account: AuthAccountView;
    token: string;
    expiresAt: number;
  }> {
    const sessionAccount = await this.requireAuthenticatedAccount(token);
    if (toUsernameKey(sessionAccount.username) !== toUsernameKey(payload.username)) {
      throw new AuthHttpError(403, 'forbidden', 'Bạn chỉ có thể đổi mật khẩu của chính mình.');
    }

    const accounts = await this.authStore.listAccounts();
    const currentIndex = accounts.findIndex(
      (entry) => toUsernameKey(entry.username) === toUsernameKey(payload.username),
    );

    if (currentIndex < 0) {
      throw new AuthHttpError(404, 'not_found', 'Không tìm thấy tài khoản.');
    }
    if (payload.newPassword.trim().length < MIN_PASSWORD_LENGTH) {
      throw new AuthHttpError(
        400,
        'invalid_request',
        `Mật khẩu cần tối thiểu ${MIN_PASSWORD_LENGTH} ký tự.`,
      );
    }

    const current = accounts[currentIndex];
    const matches = await bcrypt.compare(payload.currentPassword, current.passwordHash);
    if (!matches) {
      throw new AuthHttpError(401, 'invalid_credentials', 'Mật khẩu hiện tại không đúng.');
    }

    const nextAccount = normalizeStoredAccountRecord({
      ...current,
      passwordHash: await hashPassword(payload.newPassword.trim()),
      updatedAt: new Date().toISOString(),
    });

    if (!nextAccount) {
      throw new AuthHttpError(400, 'invalid_request', 'Không thể đổi mật khẩu.');
    }

    accounts[currentIndex] = nextAccount;
    sortAuthAccounts(accounts);
    // cng-gtdy.23: ghi đúng một dòng khi store hỗ trợ.
    if (this.authStore.saveAccount) {
      await this.authStore.saveAccount(nextAccount);
    } else {
      await this.authStore.saveAccounts(accounts);
    }
    await this.authStore.deleteSessionsForUser(nextAccount.username);
    // design 4.4: đổi mật khẩu thành công xóa cờ bắt đổi (nếu store hỗ trợ).
    if (this.authStore.setMustChangePassword) {
      await this.authStore.setMustChangePassword(nextAccount.username, false);
    }
    // G2: phien moi mang IP/may/trinh duyet nhu phien dang nhap (design 4.3 dong 6).
    const session = await this.authStore.createSession(nextAccount.username, {
      ip: network?.ip ?? null,
      machineName: network?.machineName ?? null,
      userAgent: network?.userAgent ?? null,
    });

    await this.recordEvent(
      {
        area: 'auth',
        action: 'password.changed',
        actor: nextAccount.username,
        subject: nextAccount.username,
        summary: 'Tự đổi mật khẩu',
      },
      network,
    );

    return {
      account: sanitizeAuthAccount(nextAccount)!,
      token: session.token,
      expiresAt: session.expiresAt,
    };
  }

  private async requireAccountManager(token: string): Promise<AuthAccountRecord> {
    const session = await this.requireAuthenticatedAccount(token);
    // P1 (design 3.3): chỉ kiểm tra quyền accountManage, không kiểm tra vai trò.
    if (!session.permissions.accountManage) {
      throw new AuthHttpError(403, 'forbidden', 'Tài khoản hiện chưa được cấp quyền quản lý tài khoản.');
    }
    return session;
  }

  private async requireAuthenticatedAccount(token: string): Promise<AuthAccountRecord> {
    const context = await this.readSessionAccount(token);
    if (!context) {
      throw new AuthHttpError(401, 'auth_required', 'Bạn cần đăng nhập bằng tài khoản quản trị.');
    }
    return context.account;
  }

  private async readSessionAccount(token: string): Promise<{
    account: AuthAccountRecord;
    expiresAt: number;
    viewAsBy: string | null;
  } | null> {
    const normalizedToken = `${token ?? ''}`.trim();
    if (!normalizedToken) {
      return null;
    }

    const session = await this.authStore.readSession(normalizedToken);
    if (!session) {
      return null;
    }
    if (session.expiresAt <= Date.now()) {
      await this.authStore.deleteSession(normalizedToken);
      return null;
    }

    const accounts = await this.authStore.listAccounts();
    const account = findAccount(accounts, session.username);
    if (!account) {
      await this.authStore.deleteSession(normalizedToken);
      return null;
    }

    return {
      account,
      expiresAt: session.expiresAt,
      viewAsBy: session.viewAsBy ?? null,
    };
  }

  // design 4.2/4.3: đăng nhập cần nhìn cả tài khoản locked/deleted (để trả đúng
  // mã lỗi) khi store hỗ trợ; store không hỗ trợ (SQLite) thì chỉ thấy active.
  private async listAccountsIncludingLocked(): Promise<AuthAccountRecord[]> {
    if (this.authStore.listAllAccounts) {
      return this.authStore.listAllAccounts();
    }
    return this.authStore.listAccounts();
  }

  private async sanitizeWithStoreFlags(account: AuthAccountRecord): Promise<AuthAccountView> {
    if (!this.authStore.listAllAccounts) {
      return sanitizeAuthAccount(account)!;
    }

    const all = await this.authStore.listAllAccounts();
    const adminRecord = findAccount(all, account.username);
    return sanitizeAuthAccountWithFlags(adminRecord ?? account);
  }

  private buildLoginLockedError(lockedUntilMs: number): AuthHttpError {
    const msLeft = Math.max(0, lockedUntilMs - Date.now());
    const minutesLeft = Math.max(1, Math.ceil(msLeft / 60000));
    const retryAfterSeconds = Math.max(1, Math.ceil(msLeft / 1000));
    return new AuthHttpError(
      429,
      'login_locked',
      `Tài khoản tạm khóa vì nhập sai mật khẩu 10 lần. Thử lại sau ${minutesLeft} phút.`,
      { retryAfterSeconds },
    );
  }

  // design 6.1: nhật ký hệ thống cho auth. Ghi nhận best-effort — writer tự
  // nuốt lỗi — và KHÔNG BAO GIỜ chứa mật khẩu, mật khẩu tạm, token hay hash.
  private async recordEvent(
    event: Omit<SystemEventInput, 'ip' | 'machineName' | 'userAgent'>,
    network?: AuthNetworkContext,
  ): Promise<void> {
    if (!this.deps.events) {
      return;
    }

    await this.deps.events.record({
      ...event,
      ip: network?.ip ?? null,
      machineName: network?.machineName ?? null,
      userAgent: network?.userAgent ?? null,
    });
  }
}

function accountStatusOf(account: AuthAccountRecord): AuthAccountStatus {
  const status = (account as Partial<AccountAdminRecord>).status;
  return status === 'locked' || status === 'deleted' ? status : 'active';
}

function lockedUntilTimeOf(account: AuthAccountRecord): number | null {
  // pg driver trả TIMESTAMPTZ dạng Date; store chuẩn hóa ISO string — nhận cả hai.
  const lockedUntil: unknown = (account as Partial<AccountAdminRecord>).lockedUntil;
  if (!lockedUntil) {
    return null;
  }
  const ms = lockedUntil instanceof Date ? lockedUntil.getTime() : Date.parse(`${lockedUntil}`);
  return Number.isNaN(ms) ? null : ms;
}

function sanitizeAuthAccountWithFlags(account: AuthAccountRecord): AuthAccountView {
  const view = sanitizeAuthAccount(account)!;
  const mustChangePassword = (account as Partial<AccountAdminRecord>).mustChangePassword;
  if (typeof mustChangePassword === 'boolean') {
    view.mustChangePassword = mustChangePassword;
  }
  return view;
}

function findAccount(
  accounts: readonly AuthAccountRecord[],
  usernameInput: string,
): AuthAccountRecord | null {
  const usernameKey = toUsernameKey(usernameInput);
  return accounts.find((entry) => toUsernameKey(entry.username) === usernameKey) ?? null;
}

// "Holder" (design 3.4): tài khoản đang dùng (status active) có accountManage.
// Store chưa hỗ trợ status (SQLite fallback) thì mọi bản ghi coi như active.
function isHolder(account: AuthAccountRecord): boolean {
  return accountStatusOf(account) === 'active' && account.permissions.accountManage === true;
}

function countAccountManagers(accounts: readonly AuthAccountRecord[]): number {
  return accounts.filter(isHolder).length;
}

// Bản ghi đọc từ listAllAccounts mang theo cột quản trị (status, cờ đổi mật
// khẩu…); saveAccounts chỉ hiểu trường hồ sơ nên phải tách ra trước khi lưu.
function stripAccountAdminFields(account: AuthAccountRecord): AuthAccountRecord {
  const {
    status: _status,
    mustChangePassword: _mustChangePassword,
    lastLoginAt: _lastLoginAt,
    lockedUntil: _lockedUntil,
    createdAt: _createdAt,
    ...base
  } = account as AuthAccountRecord & Partial<AccountAdminRecord>;
  return base;
}

// Diff quyền dạng boolean true/false cho sự kiện account/permissions (design 6.1):
// added = quyền từ không-true thành true, removed = quyền từ true thành không-true.
function diffPermissionKeys(
  before: Record<string, boolean>,
  after: Record<string, boolean>,
): { added: string[]; removed: string[] } {
  const keys = Array.from(new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])).sort();
  const added: string[] = [];
  const removed: string[] = [];
  for (const key of keys) {
    const wasTrue = before?.[key] === true;
    const isTrue = after?.[key] === true;
    if (!wasTrue && isTrue) {
      added.push(key);
    } else if (wasTrue && !isTrue) {
      removed.push(key);
    }
  }
  return { added, removed };
}

function resolveMemberFields(
  payload: UpdateAccountPayload | CreateAccountPayload,
  current: AuthAccountRecord | null,
) {
  const hasMemberId = Object.prototype.hasOwnProperty.call(payload, 'memberId');
  const hasMemberName = Object.prototype.hasOwnProperty.call(payload, 'memberName');
  const hasTeamId = Object.prototype.hasOwnProperty.call(payload, 'teamId');
  const hasTeamName = Object.prototype.hasOwnProperty.call(payload, 'teamName');

  if (!hasMemberId && !hasMemberName && !hasTeamId && !hasTeamName && current) {
    return {
      memberId: current.memberId,
      memberName: current.memberName,
      teamId: current.teamId,
      teamName: current.teamName,
    };
  }

  const memberId = hasMemberId
    ? normalizeNullableText(payload.memberId, 160)
    : current?.memberId ?? null;
  if (!memberId) {
    return {
      memberId: null,
      memberName: null,
      teamId: null,
      teamName: null,
    };
  }

  return {
    memberId,
    memberName: hasMemberName
      ? normalizeNullableText(payload.memberName, 255)
      : current?.memberName ?? null,
    teamId: hasTeamId ? normalizeNullableText(payload.teamId, 160) : current?.teamId ?? null,
    teamName: hasTeamName
      ? normalizeNullableText(payload.teamName, 255)
      : current?.teamName ?? null,
  };
}
