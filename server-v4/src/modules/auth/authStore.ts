import type {
  AccountAdminRecord,
  AuthAccountRecord,
  AuthAccountStatus,
  AuthSessionRecord,
  CreateSessionMeta,
  SessionAdminRecord,
} from './authTypes.js';

export interface AuthStore {
  listAccounts(): Promise<AuthAccountRecord[]>;
  saveAccounts(accounts: readonly AuthAccountRecord[]): Promise<void>;
  // cng-gtdy.23: ghi đúng một dòng — tạo/sửa một tài khoản không ghi đè các
  // tài khoản khác như khi lưu cả danh sách. Store thiếu thành viên này
  // (SQLite) thì service quay về saveAccounts (blob thay thế toàn bộ).
  saveAccount?(account: AuthAccountRecord): Promise<void>;
  readSession(token: string): Promise<AuthSessionRecord | null>;
  createSession(username: string, meta?: CreateSessionMeta): Promise<AuthSessionRecord>;
  deleteSession(token: string): Promise<void>;
  deleteSessionsForUser(username: string): Promise<void>;
  // design 4.2 (T17): các thành viên tùy chọn — chỉ PostgresAuthStore triển khai;
  // store thiếu chúng (SQLite) thì tính năng tương ứng được bỏ qua.
  listAllAccounts?(): Promise<AccountAdminRecord[]>;
  setAccountStatus?(username: string, status: AuthAccountStatus): Promise<void>;
  setMustChangePassword?(username: string, value: boolean): Promise<void>;
  recordLoginSuccess?(username: string, at: Date): Promise<void>;
  recordLoginFailure?(
    username: string,
    at: Date,
  ): Promise<{ failedCount: number; lockedUntil: Date | null }>;
  // tasks.md B6: quản trị đặt lại mật khẩu xóa khóa tạm — người dùng đăng nhập
  // được ngay, không phải chờ hết 5 phút.
  clearLoginLock?(username: string): Promise<void>;
  listSessions?(): Promise<SessionAdminRecord[]>;
  touchSessions?(seen: Array<{ token: string; at: number }>): Promise<void>;
  reset?(): void;
}
