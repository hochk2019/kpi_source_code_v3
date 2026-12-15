export type AuthPermissionMap = Record<string, boolean>;

export type AuthAccountStatus = 'active' | 'locked' | 'deleted';

export interface AuthAccountRecord {
  username: string;
  passwordHash: string;
  role: string;
  name: string;
  permissions: AuthPermissionMap;
  updatedAt: string;
  memberId: string | null;
  memberName: string | null;
  teamId: string | null;
  teamName: string | null;
}

export interface AuthAccountView {
  username: string;
  role: string;
  name: string;
  permissions: AuthPermissionMap;
  memberId: string | null;
  memberName: string | null;
  teamId: string | null;
  teamName: string | null;
  mustChangePassword?: boolean;
}

// design 4.2: bản ghi đầy đủ của mọi trạng thái, chỉ có khi store hỗ trợ
// (PostgreSQL); các cột thời gian chuẩn hóa ISO string, null khi chưa có.
export interface AccountAdminRecord extends AuthAccountRecord {
  status: AuthAccountStatus;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  lockedUntil: string | null;
  createdAt: string | null;
}

export interface AuthSessionRecord {
  token: string;
  username: string;
  createdAt: number;
  expiresAt: number;
  // design 4.6 (B6): ten dang nhap cua quan tri vien da bat xem-thu phien nay;
  // null/undefined voi phien dang nhap thuong.
  viewAsBy?: string | null;
}

// design 4.2: phiên chưa hết hạn kèm nhận diện máy khách (7.1).
export interface SessionAdminRecord {
  token: string;
  username: string;
  createdAt: number;
  expiresAt: number;
  lastSeenAt: number | null;
  ip: string | null;
  machineName: string | null;
  userAgent: string | null;
  viewAsBy: string | null;
}

export type CreateSessionMeta = {
  ip?: string | null;
  machineName?: string | null;
  userAgent?: string | null;
  viewAsBy?: string | null;
  ttlMs?: number;
};
