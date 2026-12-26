import type { AuthPermissionMap } from '../auth/authTypes.js';
import type { MstRosterSyncResult } from '../mst-assignments/mstRosterSync.js';
import type { ApplyTeamCommandInput, ApplyTeamCommandResult, TeamEventRecord } from './postgresTeamCommandsStore.js';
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
  /** Áp một lệnh Tổ đội trong một transaction (design 5.2); không có nghĩa là store không hỗ trợ lệnh. */
  applyCommand?(input: ApplyTeamCommandInput): Promise<ApplyTeamCommandResult>;
  /** Xem trước chuyển tổ: đếm tờ khai sẽ đổi và tờ khai đã rà soát bị bỏ qua. */
  previewMove?(input: { memberId: string; toTeamId: string; from: string }): Promise<{ willChange: number; skippedReviewed: number; changeFingerprint?: string }>;
  /** Xem trước sửa ngày giai đoạn (design team-roster-manager-dates 2.6): năm trường, 0/rỗng khi không có hiệu ứng. */
  previewDateChange?(input: { memberId: string; from: string; newFrom: string }): Promise<{ willChange: number; skippedReviewed: number; fromDate: string; toDate: string; toTeam: string; changeFingerprint?: string }>;
  /** Lịch sử lệnh Tổ đội, mới nhất trước. */
  readHistory?(input: { limit: number; before: number | null }): Promise<{ events: TeamEventRecord[]; nextBefore: number | null }>;
  /** Số liệu thô cho trang tổng quan: MST đang chạy và đếm tờ khai theo tên nhân viên. */
  readOverviewFacts?(today: string): Promise<{
    runningMst: Array<{ taxCode: string; personImport: string; personExport: string }>;
    staffCounts: Array<{ name: string; declarations: number; lastDate: string }>;
  }>;
}
