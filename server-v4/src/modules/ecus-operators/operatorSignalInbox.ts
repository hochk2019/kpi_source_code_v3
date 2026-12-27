import type { PgTransactionPool } from '../../persistence/postgresTransaction.js';
import type { MachinesRoster } from './ecusOperatorsService.js';
import { EcusOperatorsHttpError } from './machinePlan.js';
import { readSignalRows } from './operatorEvidence.js';
import { buildOperatorSignals } from './operatorSignals.js';

type Feedback = {
  signal_id: string;
  token: string;
  action: 'later' | 'support';
  until_day: string | null;
};

function windowDays(value: unknown): number {
  if (value === undefined || value === '90' || value === 90) return 90;
  if (value === '30' || value === 30) return 30;
  throw new EcusOperatorsHttpError(400, 'invalid_request', 'Chọn 30 hoặc 90 ngày để xem phân công.');
}

function stale(): never {
  throw new EcusOperatorsHttpError(409, 'signal_stale', 'Cảnh báo đã thay đổi hoặc đã được xử lý. Tải lại danh sách để kiểm tra.');
}

async function computeSignals(pool: PgTransactionPool, roster: MachinesRoster, today: string, days: unknown) {
  const rows = await readSignalRows(pool, roster, today, windowDays(days));
  return buildOperatorSignals(rows);
}

export async function readSignals(
  pool: PgTransactionPool, roster: MachinesRoster, today: string, days: unknown, countOnly: boolean, pageInput?: unknown,
) {
  const signals = await computeSignals(pool, roster, today, days);
  const replies = new Map<string, Feedback>();
  if (signals.length) {
    const result = await pool.query<Feedback>(
      `SELECT signal_id, token, action, to_char(until_day, 'YYYY-MM-DD') AS until_day
       FROM operator_signal_ack WHERE signal_id = ANY($1::text[])`,
      [signals.map(item => item.id)],
    );
    for (const row of result.rows) replies.set(row.signal_id, row);
  }
  const items = signals.filter(item => {
    const reply = replies.get(item.id);
    if (!reply) return true;
    // Hỗ trợ chỉ xác nhận đúng bằng chứng đã xem, hẹn xem sau ẩn đến ngày đã hẹn.
    if (reply.action === 'support') return item.token !== reply.token;
    return !reply.until_day || reply.until_day <= today;
  });
  if (countOnly) return { count: items.length };
  const size = 25;
  const page = Math.min(Math.max(1, Math.floor(Number(pageInput)) || 1), Math.max(1,Math.ceil(items.length / size)));
  return pageInput === undefined ? { count: items.length, items } :
    { count: items.length, page, size, items: items.slice((page-1)*size,page*size) };
}

export async function acknowledgeSignal(
  pool: PgTransactionPool, roster: MachinesRoster, today: string, body: Record<string, unknown>, actor: string,
): Promise<{ ok: true }> {
  const { action, id, token, days } = body ?? {};
  if ((action !== 'support' && action !== 'later') || typeof id !== 'string' || !id.trim() ||
    typeof token !== 'string' || !token.trim()) {
    throw new EcusOperatorsHttpError(400, 'invalid_request', 'Chọn cảnh báo và cách xử lý hợp lệ.');
  }
  const signals = await computeSignals(pool, roster, today, days);
  const signal = signals.find(item => item.id === id && item.token === token);
  if (!signal) stale();

  // today là ngày lịch Việt Nam. Cộng trên UTC để độc lập múi giờ máy chạy API.
  const nextWeek = new Date(today + 'T00:00:00Z');
  nextWeek.setUTCDate(nextWeek.getUTCDate() + 7);
  const untilDay = action === 'later' ? nextWeek.toISOString().slice(0, 10) : null;
  // Không đè quyết định cùng bằng chứng hoặc nhắc lại trước hẹn nếu hai người cùng thao tác.
  const result = await pool.query(
    `INSERT INTO operator_signal_ack (signal_id, token, action, until_day, actor)
     VALUES ($1, $2, $3, $4::date, $5)
     ON CONFLICT (signal_id) DO UPDATE SET
       token = EXCLUDED.token, action = EXCLUDED.action, until_day = EXCLUDED.until_day,
       actor = EXCLUDED.actor, updated_at = now()
     WHERE (operator_signal_ack.action = 'support' AND operator_signal_ack.token <> EXCLUDED.token)
        OR (operator_signal_ack.action = 'later' AND operator_signal_ack.until_day <= $6::date)`,
    [signal.id, signal.token, action, untilDay, actor, today],
  );
  if (!result.rowCount) stale();
  return { ok: true };
}
