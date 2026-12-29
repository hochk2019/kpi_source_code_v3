import type { PgTransactionClient } from '../../persistence/postgresTransaction.js';
import type { DeclarationImportCommitEntry } from './declarationsStore.js';
import { mergeDeclarationRows } from './declarationsImportService.js';
import { buildCanonicalDeclaration, type CanonicalDeclarationRow } from './postgresDeclarationAsyncReader.js';

type LockedRow = { key: string; id: string; deleted: boolean; reviewed_row?: CanonicalDeclarationRow; payer_state?: string; agency_text?: string };

/** Kiểm tra lại định danh và trạng thái rà soát ngay trong giao dịch ghi. */
export async function lockImportTargets(
  client: PgTransactionClient,
  entries: DeclarationImportCommitEntry[],
  restoreKeys: ReadonlySet<string>,
) {
  const inserted = new Set(entries.filter((entry) => entry.kind === 'insert').map((entry) => entry.key));
  const targets = new Set(entries.filter((entry) => !inserted.has(entry.key)).map((entry) => entry.key));
  for (const key of restoreKeys) targets.add(key);
  const byKey = new Map<string, LockedRow[]>();
  if (targets.size) {
    const result = await client.query<LockedRow>(
      "SELECT declaration_no || '_' || branch_code AS key, id, deleted_at IS NOT NULL AS deleted, " +
      "payer_decision->>'state' AS payer_state, agency_text, CASE WHEN reviewed THEN to_jsonb(d) END AS reviewed_row " +
      "FROM declarations d WHERE declaration_no = ANY($1::text[]) AND declaration_no || '_' || branch_code = ANY($2::text[]) " +
      'ORDER BY id FOR UPDATE',
      [[...targets].map((key) => key.split('_')[0]), [...targets]],
    );
    for (const row of result.rows) {
      const candidates = byKey.get(row.key) ?? [];
      candidates.push(row);
      byKey.set(row.key, candidates);
    }
  }

  // Dòng lặp trong cùng lô phải dùng cả các ô vừa được bổ sung ở dòng trước.
  const reviewed = new Map<string, Record<string, unknown>>();
  return (entry: DeclarationImportCommitEntry) => {
    const restoring = restoreKeys.has(entry.key);
    const expectedId = !inserted.has(entry.key) && (entry.current?.declaration_id || entry.current?.id);
    const rows = byKey.get(entry.key) ?? [];
    const candidates = rows.filter((r) => r.deleted === restoring && (!expectedId || r.id === expectedId));
    if (candidates.length > 1 || (restoring && rows.some((r) => !r.deleted))) {
      throw new Error('Không xác định được duy nhất tờ khai cần ghi. Vui lòng kiểm tra lại trước khi nhập.');
    }
    const target = candidates[0];
    if (target?.payer_state && !restoring && (target.payer_state !== entry.current?.payerState ||
        (target.agency_text ?? '') !== (entry.current?.agency_text ?? entry.current?.agency ?? ''))) {
      throw new Error('Đã thay đổi bên thuê trong lúc nhập. Hãy tải lại dữ liệu trước khi nhập lại.');
    }
    if (!inserted.has(entry.key) && !target) {
      throw new Error('Tờ khai vừa bị xóa trong lúc nhập. Hãy kiểm tra lại dữ liệu trước khi nhập lại.');
    }
    if (!target?.reviewed_row) return { id: target?.id, record: entry.nextRecord, keepLicenses: false };
    const previous = reviewed.get(target.id) ?? buildCanonicalDeclaration(target.reviewed_row);
    const { row } = mergeDeclarationRows(previous, entry.nextRecord);
    reviewed.set(target.id, row);
    return { id: target.id, record: row, keepLicenses: true };
  };
}
