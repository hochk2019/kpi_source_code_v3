import type { EcusStatus } from '../importWorkspaceTypes';

export type EcusConnectionState =
  | { state: 'loading' }
  | { state: 'ready'; label: string; checkedAt: string }
  | { state: 'not_configured' }
  | { state: 'timeout'; message: string }
  | { state: 'error'; message: string };

/** Ánh xạ phản hồi `readEcusStatus()` sang trạng thái kết nối hiển thị. */
export function mapEcusStatusToConnection(status: EcusStatus): EcusConnectionState {
  const db = status.database as { ok?: unknown; state?: unknown; message?: unknown };
  if (db.ok === true) {
    const conn = status.config?.connection;
    return {
      state: 'ready',
      label: `${conn?.server ?? ''}/${conn?.database ?? ''}`,
      checkedAt: status.backend.checkedAt,
    };
  }
  if (db.state === 'not_configured') return { state: 'not_configured' };
  const message = typeof db.message === 'string' ? db.message : '';
  if (db.state === 'timeout') return { state: 'timeout', message };
  return { state: 'error', message };
}
