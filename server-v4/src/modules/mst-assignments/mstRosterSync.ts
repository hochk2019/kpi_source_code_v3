import type { PgTransactionClient } from '../../persistence/postgresTransaction.js';
import { makeRowKey, normalizePersonName, type ActiveMember, type MstHistoryEvent } from './mstAssignmentChanges.js';
import { insertMstEvents, LOCK_MST_ASSIGNMENTS_SQL, READ_ACTIVE_MEMBERS_SQL } from './postgresMstAssignmentsStore.js';

// Lưu Tổ đội kéo theo gán MST trong cùng giao dịch (design C.6): nhân viên đổi tên hoặc chuyển tổ thì dòng gán MST
// của họ đổi theo. Cùng luật với `applyTeamRosterToMST` phía giao diện, khác ở chỗ đổi tên được nhận ra qua khóa
// ngoại tới nhân viên thay cho bảng "roster trước".

export type MstRosterSyncResult = { status: 'synced' | 'unsupported'; updatedRows: number; historyCount: number };

type AssignmentLinkRow = {
  id: string;
  tax_code: string;
  effective_from: string;
  effective_to: string;
  import_member_id: string | null;
  export_member_id: string | null;
  person_import_name: string;
  person_export_name: string;
  team_id: string | null;
  team_name: string;
};

const READ_ASSIGNMENT_LINKS_SQL =
  'SELECT ma.id, ma.tax_code, ' +
  "COALESCE(lower(ma.valid_during)::text, '') AS effective_from, " +
  "CASE WHEN upper_inf(ma.valid_during) THEN '' ELSE COALESCE((upper(ma.valid_during) - 1)::text, '') END AS effective_to, " +
  'ma.import_member_id, ma.export_member_id, ma.person_import_name, ma.person_export_name, ma.team_id, ma.team_name ' +
  'FROM mst_assignments ma ORDER BY ma.tax_code ASC, ma.id ASC';

const UPDATE_ASSIGNMENT_LINKS_SQL =
  'UPDATE mst_assignments ma SET import_member_id = u.import_member_id, export_member_id = u.export_member_id, ' +
  'person_import_name = u.person_import, person_export_name = u.person_export, team_id = u.team_id, team_name = u.team, ' +
  'updated_by_username = $8 ' +
  'FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[]) ' +
  'AS u(id, import_member_id, export_member_id, person_import, person_export, team_id, team) WHERE ma.id = u.id';

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/**
 * Gọi bên trong giao dịch lưu Tổ đội, SAU khi nơi gọi đã giữ khóa `team_roster` (thứ tự khóa luôn là `team_roster`
 * rồi `mst_assignments` để hai lệnh ghi không kẹt chéo). Không mở giao dịch riêng, không xóa dòng gán nào.
 */
export async function syncMstAssignmentsWithRoster(
  client: PgTransactionClient,
  options: { actor: string; now: string },
): Promise<MstRosterSyncResult> {
  await client.query(LOCK_MST_ASSIGNMENTS_SQL);
  const members = (await client.query<ActiveMember>(READ_ACTIVE_MEMBERS_SQL)).rows ?? [];
  const rows = (await client.query<AssignmentLinkRow>(READ_ASSIGNMENT_LINKS_SQL)).rows ?? [];

  const memberById = new Map(members.map((member) => [member.id, member]));
  // Người đứng trước theo thứ tự tổ rồi thứ tự thành viên thắng khi trùng tên.
  const memberByName = new Map<string, ActiveMember>();
  for (const member of members) {
    const key = normalizePersonName(member.full_name);
    if (key && !memberByName.has(key)) memberByName.set(key, member);
  }
  // Theo khóa ngoại nếu nhân viên còn; không thì theo tên đã lưu.
  const findMember = (memberId: string | null, name: string) =>
    (memberId ? memberById.get(memberId) : undefined) ?? memberByName.get(normalizePersonName(name)) ?? null;

  const changed: Array<AssignmentLinkRow> = [];
  const events: MstHistoryEvent[] = [];
  for (const row of rows) {
    const importMember = findMember(row.import_member_id, row.person_import_name);
    const exportMember = findMember(row.export_member_id, row.person_export_name);
    const teamSource = importMember ?? exportMember;
    const next: AssignmentLinkRow = {
      ...row,
      import_member_id: importMember?.id ?? null,
      export_member_id: exportMember?.id ?? null,
      // Không tìm thấy nhân viên (đã bị xóa khỏi Tổ đội): giữ tên và tổ đã lưu.
      person_import_name: importMember ? text(importMember.full_name) : text(row.person_import_name),
      person_export_name: exportMember ? text(exportMember.full_name) : text(row.person_export_name),
      team_id: teamSource ? teamSource.team_id : (row.team_id ?? null),
      team_name: teamSource ? text(teamSource.team_name) : text(row.team_name),
    };

    const same =
      (row.import_member_id ?? null) === next.import_member_id &&
      (row.export_member_id ?? null) === next.export_member_id &&
      text(row.person_import_name) === next.person_import_name &&
      text(row.person_export_name) === next.person_export_name &&
      (row.team_id ?? null) === next.team_id &&
      text(row.team_name) === next.team_name;
    if (same) continue;
    changed.push(next);

    const key = { mst: row.tax_code, effective_from: text(row.effective_from), effective_to: text(row.effective_to) };
    for (const [field, from, to] of [
      ['person_import', text(row.person_import_name), next.person_import_name],
      ['person_export', text(row.person_export_name), next.person_export_name],
    ] as const) {
      if (from === to) continue;
      events.push({
        assignmentId: row.id,
        taxCode: row.tax_code,
        eventType: 'update',
        payload: { field, from, to, rowKey: makeRowKey(key), mst: row.tax_code },
        actor: options.actor,
        occurredAt: options.now,
      });
    }
  }

  if (changed.length) {
    await client.query(UPDATE_ASSIGNMENT_LINKS_SQL, [
      changed.map((row) => row.id),
      changed.map((row) => row.import_member_id),
      changed.map((row) => row.export_member_id),
      changed.map((row) => row.person_import_name),
      changed.map((row) => row.person_export_name),
      changed.map((row) => row.team_id),
      changed.map((row) => row.team_name),
      options.actor,
    ]);
  }
  await insertMstEvents(client, events);

  return { status: 'synced', updatedRows: changed.length, historyCount: events.length };
}