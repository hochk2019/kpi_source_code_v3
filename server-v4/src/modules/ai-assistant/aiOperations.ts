import type { PgTransactionPool } from '../../persistence/postgresTransaction.js';
import { createBackupStatusReader } from '../admin/overviewReaders.js';
import { backupStale } from '../admin/todos/backupStale.js';
import { formatCount, formatVietnamDateTime } from '../admin/todos/todoFormat.js';
import { listPendingPayers } from '../mst-roles/declarationPayers.js';
import { readPartnerLinks } from '../mst-roles/partnerLinks.js';
import { scheduleUsesEmail } from '../report-delivery/reportDeliveryPeriod.js';
import type { ReportDeliveryRuntime } from '../report-delivery/reportDeliveryRuntime.js';
import { isAdmin } from './aiPrivacy.js';
import type { AiActor } from './aiTools.js';

export type OperationItem = {
  id: string;
  title: string;
  detail: string;
  level: 'ok' | 'info' | 'warning' | 'error' | 'unknown';
  href: string;
  action: string;
};

type Result = Pick<OperationItem, 'level' | 'detail'> & { id?: string };
type ReadSync = () => Promise<Record<string, unknown>>;
const declarations = '/?section=operations&tab=import&importTab=';
const when = (value: unknown) =>
  formatVietnamDateTime(value instanceof Date ? value.toISOString() : String(value ?? '')) || 'chưa ghi nhận';

async function syncStatus(pool: PgTransactionPool, readSync: ReadSync): Promise<Result> {
  const [sync, manual] = await Promise.all([
    readSync(),
    pool.query(`SELECT max(finished_at) AS manual_at FROM import_jobs
      WHERE source = 'ecus' AND status = 'completed'
      AND reason NOT LIKE 'auto:%' AND actor <> 'auto-sync' AND owner_username <> 'auto-sync'`),
  ]);
  const failures = Number(sync.consecutiveFailures) || 0;
  const failing = failures > 0 || sync.health === 'failing';
  const disabled = sync.health === 'off' || !sync.enabled || sync.tickerActive === false;
  const state = sync.running
    ? 'đang chạy, dữ liệu chưa hoàn tất'
    : sync.health === 'unsupported'
      ? 'không hỗ trợ'
      : sync.tickerActive === false
        ? 'đang tắt trên máy chủ'
        : disabled
          ? 'đang tắt'
          : failing
            ? 'lượt gần nhất lỗi'
            : sync.lastSuccessAt
              ? 'đã hoàn tất'
              : 'chưa đồng bộ thành công';
  const lines = [
    'Tự động ' + state + (failures ? ' (' + formatCount(failures) + ' lần lỗi liên tiếp)' : '') + '.',
    'Thành công gần nhất ' + when(sync.lastSuccessAt) + '.',
    'Nhập thủ công thành công gần nhất ' + when(manual.rows[0]?.manual_at) + '.',
  ];
  return {
    id: failures >= 3 ? 'sync-failing' : 'sync',
    level: failing ? 'error' : sync.running || disabled || !sync.lastSuccessAt ? 'info' : 'ok',
    detail: lines.join(' '),
  };
}

async function backupStatus(pool: PgTransactionPool): Promise<Result> {
  const status = await createBackupStatusReader({
    query: async (sql, params) => ({ rows: (await pool.query(sql, [...(params ?? [])])).rows }),
  })();
  const stale = await backupStale({ readBackupStatus: async () => status });
  const failed =
    status.lastFailureAt &&
    (!status.lastSuccessAt || Date.parse(status.lastFailureAt) > Date.parse(status.lastSuccessAt));
  const lines = ['Thành công gần nhất ' + when(status.lastSuccessAt) + '.'];
  if (!status.enabled) lines.unshift('Lịch tự động đang tắt.');
  if (failed) lines.push('Lần lỗi gần nhất ' + when(status.lastFailureAt) + '.');
  if (stale) lines.unshift('Sao lưu quá hạn.');
  return {
    id: stale ? 'backup-stale' : 'backup',
    level: stale || failed ? 'error' : !status.enabled || !status.lastSuccessAt ? 'info' : 'ok',
    detail: lines.join(' '),
  };
}

async function reportStatus(pool: PgTransactionPool, delivery: ReportDeliveryRuntime): Promise<Result> {
  const [status, schedules] = await Promise.all([delivery.readStatus(false), delivery.tickDeps.listSchedules()]);
  const ids = schedules.filter((s) => s.active && scheduleUsesEmail(s)).map((s) => s.id);
  if (!ids.length) return { level: 'info', detail: 'Chưa bật lịch gửi email nào.' };

  // Giữ riêng kết quả mới nhất của từng lịch đang bật và từng loại gửi.
  // Giới hạn toàn bộ nhật ký theo số lượt sẽ làm mất lịch ít chạy khi gửi thử nhiều lần.
  const { rows } = await pool.query<{ schedule_id: string; status: string; is_test: boolean; created_at: Date }>(
    `SELECT DISTINCT ON (schedule_id, (period_key LIKE 'test:%'))
       schedule_id, period_key LIKE 'test:%' AS is_test, status, created_at
     FROM report_delivery_runs WHERE schedule_id = ANY($1::text[])
     ORDER BY schedule_id, (period_key LIKE 'test:%'), created_at DESC, id DESC`,
    [ids],
  );
  const scheduled = rows.filter((run) => !run.is_test);
  const errors = scheduled.filter((run) => run.status === 'failed')
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  const failed = errors.length;
  const test = rows
    .filter((run) => run.is_test)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];
  const lines: string[] = [];
  if (!status.enabled) lines.push('Gửi tự động đang tắt.');
  if (!status.smtpConfigured) lines.push('Chưa cấu hình tài khoản gửi.');
  if (!scheduled.length) lines.push('Chưa có lượt gửi theo lịch.');
  else {
    lines.push(
      failed
        ? 'Lần gửi gần nhất bị lỗi ở ' + failed + '/' + ids.length + ' lịch đang bật.'
        : 'Lần gửi gần nhất thành công ở ' + scheduled.length + '/' + ids.length + ' lịch đang bật.',
    );
    for (const run of errors.slice(0, 3)) {
      const name = schedules.find((s) => s.id === run.schedule_id)?.name?.trim();
      const label = name && !name.includes('@') ? name.slice(0, 60) : 'Lịch gửi';
      lines.push(label + ' · ' + when(run.created_at) + '.');
    }
    if (scheduled.length < ids.length) lines.push(ids.length - scheduled.length + ' lịch chưa gửi.');
  }
  if (test)
    lines.push('Gửi thử gần nhất ' + when(test.created_at) + (test.status === 'failed' ? ' bị lỗi.' : ' thành công.'));
  return {
    level: failed
      ? 'error'
      : !status.enabled || !status.smtpConfigured
        ? 'warning'
        : !scheduled.length || test?.status === 'failed'
          ? 'info'
          : 'ok',
    detail: lines.join(' '),
  };
}

export function createOperationsReader(pool: PgTransactionPool, readSync: ReadSync, delivery: ReportDeliveryRuntime) {
  return async (actor: AiActor): Promise<{ checkedAt: string; items: OperationItem[] }> => {
    const checkedAt = new Date().toISOString();
    const p = actor.permissions;
    if (!isAdmin(actor) || !p.aiUse) return { checkedAt, items: [] };
    const sources: Promise<OperationItem>[] = [];
    function add(id: string, title: string, href: string, action: string, read: () => Promise<Result>) {
      const item = { id, title, href, action };
      sources.push(
        read()
          .then((result) => ({ ...item, ...result }))
          .catch(
            (): OperationItem => ({
              ...item,
              level: 'unknown',
              detail: 'Chưa đọc được dữ liệu. Hãy thử lại.',
            }),
          ),
      );
    }
    if (p.syncManage) {
      add('sync', 'Đồng bộ ECUS', declarations + 'settings&importSection=filters', 'Mở cài đặt đồng bộ', () =>
        syncStatus(pool, readSync),
      );
    }
    if (p.importEdit || p.accountManage) {
      add('mismatch', 'Lệch người làm', declarations + 'list&range=all&flags=mismatch', 'Xem tờ lệch', async () => {
        const { rows } = await pool.query(
          `SELECT count(*) AS total FROM declarations d
           JOIN declaration_operator_view v ON v.declaration_id = d.id
           WHERE d.deleted_at IS NULL AND v.state = 'mismatch'`,
        );
        const total = Number(rows[0]?.total);
        if (!Number.isSafeInteger(total)) throw Error('Missing count');
        return { level: total ? 'warning' : 'ok', detail: formatCount(total) + ' tờ cần xử lý trên tất cả các kỳ.' };
      });
      add('payers', 'Xác nhận bên thuê', declarations + 'list&payers=1', 'Xem tờ chờ xác nhận', async () => {
        const { total } = await listPendingPayers(pool, actor, {});
        return { level: total ? 'warning' : 'ok', detail: formatCount(total) + ' tờ chờ xác nhận từ 01/12/2026.' };
      });
    }
    if (p.mstEdit || p.accountManage) {
      add('partner-links', 'Quan hệ đại lý', '/?section=operations&tab=mst-hq&mstTab=hq&partnerReview=1',
        'Đối chiếu quan hệ', async () => {
          const { conflicts } = await readPartnerLinks(pool);
          return { level: conflicts.length ? 'warning' : 'ok',
            detail: formatCount(conflicts.length) + ' MST có vai trò khác liên kết HQ cũ cần đối chiếu.' };
        });
    }
    if (p.reportsSchedule || p.accountManage) {
      add('reports', 'Gửi báo cáo', '/?tab=admin&view=schedule', 'Xem lịch gửi', () => reportStatus(pool, delivery));
    }
    if (p.dataHealthManage || p.accountManage) {
      add('backup', 'Sao lưu', '/?tab=admin&view=backup', 'Xem sao lưu', () => backupStatus(pool));
    }
    return { checkedAt, items: await Promise.all(sources) };
  };
}
