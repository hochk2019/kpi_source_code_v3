import type { AuthPermissionMap } from '../auth/authTypes.js';
import type { MstRosterSyncResult } from '../mst-assignments/mstRosterSync.js';
import type { TeamRoster } from './teamRosterDocument.js';

export type TeamsActor = {
  username: string;
  role: string;
  name: string;
  permissions: AuthPermissionMap;
  memberId: string | null;
  memberName: string | null;
  teamId: string | null;
  teamName: string | null;
};

export type TeamRosterWriteResult = { roster: TeamRoster; mstSync: MstRosterSyncResult };

export interface TeamsStore {
  /** Chữ ký cũ: lưu Tổ đội (kèm đồng bộ gán MST nếu store hỗ trợ, người thao tác `system`) và trả roster. */
  writeRoster(roster: TeamRoster): Promise<TeamRoster>;
  /** Lưu Tổ đội và đồng bộ gán MST trong cùng một giao dịch; `mstSync` cho biết bao nhiêu dòng gán MST đổi theo. */
  writeRosterWithSync(roster: TeamRoster, options?: { actor?: string }): Promise<TeamRosterWriteResult>;
}
