import { buildTeamTimeline, resolveTeamMember } from '../../../../packages/domain/src/teamTimeline.js';
import { normalizeMst } from '../../legacy/legacy-normalizers.js';
import { MstAssignmentsRepository } from '../mst-assignments/MstAssignmentsRepository.js';
import type { MstAssignmentAsyncReader } from '../mst-assignments/mstAssignmentAsyncReader.js';
import { resolveAssignee, type Period, type RosterMember } from '../mst-assignments/mstPeriodRules.js';
import { TeamsRepository } from '../teams/TeamsRepository.js';
import type { TeamRosterAsyncReader } from '../teams/teamRosterAsyncReader.js';
import type { ImportAssigneeLookup } from './declarationsImportPlan.js';

/**
 * Bảng tra người phụ trách cho kế hoạch nhập tờ khai (design 5.1). `load()` đọc các giai đoạn
 * gán MST (làm sạch qua `MstAssignmentsRepository.listAssignments`) và danh sách Tổ đội
 * (chuẩn hóa qua `TeamsRepository.listRoster`) rồi trả về closure trên `resolveAssignee`.
 * Lỗi đọc không bị nuốt: `load()` reject thì preview/commit thất bại theo — gán sai còn tệ hơn.
 */
export function createImportAssigneeLookup(
  mstAssignmentsReader: MstAssignmentAsyncReader,
  teamsReader: TeamRosterAsyncReader,
): ImportAssigneeLookup {
  const assignmentsRepository = new MstAssignmentsRepository(mstAssignmentsReader);
  const teamsRepository = new TeamsRepository(teamsReader);

  return {
    async load() {
      const [assignments, roster] = await Promise.all([
        assignmentsRepository.listAssignments(),
        teamsRepository.listRoster(),
      ]);
      const rosterMembers: RosterMember[] = roster.teams.flatMap((team) =>
        team.members.map((member) => ({ full_name: member.name, team_name: team.name })),
      );
      const periodsByMst = new Map<string, Period[]>();
      for (const row of assignments) {
        const periods = periodsByMst.get(row.mst) ?? [];
        periods.push(row);
        periodsByMst.set(row.mst, periods);
      }
      const timeline = buildTeamTimeline(roster);

      return {
        resolve(input) {
          const mst = normalizeMst(input.mst);
          const periods = (mst && periodsByMst.get(mst)) || [];
          const hit = resolveAssignee(periods, rosterMembers, {
            declaredAt: input.declaredAt,
            isExport: input.isExport,
          });
          if (!hit.staff) {
            return hit;
          }
          const resolved = resolveTeamMember(timeline, hit.staff, input.declaredAt);
          if (resolved.known && resolved.team) {
            return { ...hit, team: resolved.team };
          }
          return hit;
        },
        isKnown(mst) {
          const normalized = normalizeMst(mst);
          return Boolean(normalized && periodsByMst.has(normalized));
        },
        canonicalStaff(name, declaredAt) {
          const resolved = resolveTeamMember(timeline, name, declaredAt);
          if (!resolved.known) {
            return { name: '', team: '' };
          }
          return { name: resolved.name, team: resolved.team };
        },
      };
    },
  };
}
