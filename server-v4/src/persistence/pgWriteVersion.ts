/**
 * Bộ đếm phiên bản dữ liệu PostgreSQL trong tiến trình (perf-read-speedup design 5.1).
 *
 * Mọi GHI vào kho PostgreSQL của hệ thống đi qua pg Pool/Client trong chính tiến trình API này
 * (SQLite chỉ là fallback dev/test), nên vá `Pool.prototype.query` và `Client.prototype.query` là đủ
 * để biết "dữ liệu có thể đã đổi". Giới hạn đã biết: ghi tay qua psql hay từ tiến trình khác KHÔNG
 * được đếm — đó không phải đường dùng thật của hệ thống.
 *
 * Quy tắc: bump SAU khi câu ghi hoàn tất thành công (người đọc chụp phiên bản TRƯỚC khi đọc dữ liệu,
 * nên một lần đọc chen giữa luôn bị xem là cũ). Câu ghi trong transaction tường minh còn bump thêm khi
 * COMMIT/END của chính client đó hoàn tất — nếu không, lần đọc chen giữa câu ghi và COMMIT sẽ được
 * gắn phiên bản mới mà vẫn chứa dữ liệu cũ. BEGIN/COMMIT không kèm câu ghi thì không bump.
 * Bump thừa vô hại (chỉ tính lại); bump thiếu làm sai số liệu.
 */
import { Client, Pool } from 'pg';

const WRITE_VERBS = new Set([
  'INSERT',
  'UPDATE',
  'DELETE',
  'MERGE',
  'CREATE',
  'ALTER',
  'DROP',
  'TRUNCATE',
  'WITH',
  'COPY',
  'DO',
  'GRANT',
  'REVOKE',
  'LOCK',
]);

// Sổ sách truy cập: accessTracker ghi 30 giây/lần khi có người dùng, phiên đăng nhập ghi khi
// đăng nhập/hết hạn. Báo cáo không đọc các bảng này — nếu đếm, cache báo cáo chết sau mỗi
// 30 giây dù dữ liệu nghiệp vụ không đổi. Chỉ thêm bảng mà read model chắc chắn không đọc.
const NON_REPORTING_TABLES = new Set([
  'access_machines',
  'access_daily',
  'auth_sessions',
  // Trợ lý AI (migration 033): hội thoại, lượt dùng, điều đã học… — mỗi câu hỏi ghi vài dòng; nếu đếm,
  // cache báo cáo chết sau mỗi câu hỏi trong khi chính trợ lý lại đọc báo cáo.
  'ai_connections',
  'ai_settings',
  'ai_conversations',
  'ai_messages',
  'ai_learnings',
  'ai_actions',
  'ai_usage',
  'ai_briefings',
  // Nhật ký gửi báo cáo (migration 034): mỗi lần gửi ghi một dòng, báo cáo không đọc bảng này.
  'report_delivery_runs',
  'operator_signal_ack',
]);

// Symbol.for + globalThis: mọi bản nạp lại của module (vd. vitest) dùng chung một bộ đếm và một lần vá.
const PATCHED = Symbol.for('kpi.pgWriteVersion.patched');
const TX_DIRTY = Symbol.for('kpi.pgWriteVersion.txDirty');
const STATE_KEY = Symbol.for('kpi.pgWriteVersion.state');

type VersionState = { version: number };
type QueryFn = (this: unknown, ...args: unknown[]) => unknown;
type QueryOwner = { query: QueryFn; [PATCHED]?: true };

const globalState = globalThis as typeof globalThis & { [STATE_KEY]?: VersionState };
const state: VersionState = globalState[STATE_KEY] ?? (globalState[STATE_KEY] = { version: 0 });

export function getDataVersion(): number {
  return state.version;
}

export function bumpDataVersion(): void {
  state.version += 1;
}

function queryText(query: unknown): string | null {
  if (typeof query === 'string') {
    return query;
  }
  if (query && typeof query === 'object' && typeof (query as { text?: unknown }).text === 'string') {
    return (query as { text: string }).text;
  }
  return null;
}

function stripLeadingNoise(text: string): string {
  let rest = text;
  for (;;) {
    rest = rest.replace(/^\s+/, '');
    if (rest.startsWith('--')) {
      const newline = rest.indexOf('\n');
      rest = newline < 0 ? '' : rest.slice(newline + 1);
    } else if (rest.startsWith('/*')) {
      const close = rest.indexOf('*/');
      rest = close < 0 ? '' : rest.slice(close + 2);
    } else {
      return rest;
    }
  }
}

/** Động từ đầu câu SQL viết hoa (bỏ khoảng trắng và comment đầu câu); '' khi không có. */
export function leadingSqlVerb(query: unknown): string {
  const text = queryText(query);
  if (text === null) {
    return '';
  }
  const match = /^[A-Za-z]+/.exec(stripLeadingNoise(text));
  return match ? match[0].toUpperCase() : '';
}

const IDENT = String.raw`(?:"[^"]+"|[A-Za-z_][\w$]*)`;
const WRITE_TARGET_RE = new RegExp(
  String.raw`^(?:INSERT\s+INTO|UPDATE(?:\s+ONLY)?|DELETE\s+FROM(?:\s+ONLY)?)\s+(${IDENT}(?:\s*\.\s*${IDENT})?)`,
  'i',
);

/** Bảng đích của INSERT/UPDATE/DELETE đơn (bỏ schema, bỏ ngoặc kép); null với mọi dạng khác. */
export function writeTargetTable(query: unknown): string | null {
  const match = WRITE_TARGET_RE.exec(stripLeadingNoise(queryText(query) ?? ''));
  if (!match) {
    return null;
  }
  const name = match[1].split('.').pop()!.trim();
  return name.startsWith('"') ? name.slice(1, -1) : name.toLowerCase();
}

function isRollbackToSavepoint(query: unknown): boolean {
  return /^ROLLBACK\s+(?:WORK\s+|TRANSACTION\s+)?TO\b/i.test(stripLeadingNoise(queryText(query) ?? ''));
}

function invokeAndBumpOnSuccess(original: QueryFn, self: unknown, args: unknown[]): unknown {
  const last = args.length - 1;
  if (last >= 0 && typeof args[last] === 'function') {
    const callback = args[last] as (this: unknown, error: unknown, ...rest: unknown[]) => unknown;
    const wrapped = [...args];
    wrapped[last] = function bumpThenCallback(this: unknown, error: unknown, ...rest: unknown[]) {
      if (!error) {
        bumpDataVersion();
      }
      return callback.call(this, error, ...rest);
    };
    return original.apply(self, wrapped);
  }

  const config = args[0] as { callback?: unknown } | undefined;
  if (config && typeof config === 'object' && typeof config.callback === 'function') {
    const callback = config.callback as (this: unknown, error: unknown, ...rest: unknown[]) => unknown;
    const wrappedConfig = {
      ...config,
      callback(this: unknown, error: unknown, ...rest: unknown[]) {
        if (!error) {
          bumpDataVersion();
        }
        return callback.call(this, error, ...rest);
      },
    };
    return original.apply(self, [wrappedConfig, ...args.slice(1)]);
  }

  const result = original.apply(self, args);
  if (result && typeof (result as Promise<unknown>).then === 'function') {
    // Đăng ký trước người gọi nên bộ đếm đã tăng khi `await query(...)` của họ trả về.
    (result as Promise<unknown>).then(
      () => bumpDataVersion(),
      () => undefined,
    );
    return result;
  }
  // Submittable (cursor/stream): không biết lúc xong qua promise — bump ngay và bump lại khi kết thúc.
  bumpDataVersion();
  if (result && typeof (result as { once?: unknown }).once === 'function') {
    (result as { once(event: string, listener: () => void): void }).once('end', () => bumpDataVersion());
  }
  return result;
}

function wrapQuery(original: QueryFn): QueryFn {
  return function patchedQuery(this: unknown, ...args: unknown[]) {
    const owner = (this ?? {}) as Record<symbol, unknown>;
    const text = queryText(args[0]);
    const verb = leadingSqlVerb(args[0]);

    if (verb === 'BEGIN' || verb === 'START') {
      owner[TX_DIRTY] = false;
      return original.apply(this, args);
    }
    if (verb === 'COMMIT' || verb === 'END') {
      const dirty = owner[TX_DIRTY] === true;
      owner[TX_DIRTY] = false;
      return dirty ? invokeAndBumpOnSuccess(original, this, args) : original.apply(this, args);
    }
    if ((verb === 'ROLLBACK' || verb === 'ABORT') && !isRollbackToSavepoint(args[0])) {
      owner[TX_DIRTY] = false;
      return original.apply(this, args);
    }
    if (NON_REPORTING_TABLES.has(writeTargetTable(args[0]) ?? '')) {
      return original.apply(this, args);
    }
    // Không đọc được câu lệnh (cấu hình lạ): coi như ghi — bump thừa vô hại.
    if (WRITE_VERBS.has(verb) || text === null) {
      owner[TX_DIRTY] = true;
      return invokeAndBumpOnSuccess(original, this, args);
    }
    return original.apply(this, args);
  };
}

/** Vá `query` của một prototype đúng một lần (idempotent). Export để test vá prototype giả. */
export function patchQueryPrototype(prototype: object): void {
  const target = prototype as QueryOwner;
  if (Object.prototype.hasOwnProperty.call(target, PATCHED) || typeof target.query !== 'function') {
    return;
  }
  target.query = wrapQuery(target.query);
  Object.defineProperty(target, PATCHED, { value: true });
}

export function installPgWriteVersionPatch(): void {
  patchQueryPrototype(Pool.prototype);
  patchQueryPrototype(Client.prototype);
}

installPgWriteVersionPatch();
