// Máy chủ giả cho /api/v4/mst-assignments dùng trong test client (spec v4-save-paths-data-loss-fix, task 8.16).
// Theo đúng luật của server-v4: ghi cả lô hoặc không ghi gì; trùng khóa 409 `mst_row_conflict`; dòng không còn 404
// `mst_row_not_found`; dòng đã bị người khác sửa (khác `expected`) 409 `mst_row_stale`; lịch sử chỉ theo dõi người phụ
// trách và ngày hiệu lực; trạng thái rỗng được tự đặt.
const FIELDS = ['mst', 'company', 'person_import', 'person_export', 'team', 'effective_from', 'effective_to', 'status'];
const TRACKED = ['person_import', 'person_export', 'effective_from', 'effective_to'];
const text = (value) => String(value ?? '').trim();
const clone = (value) => JSON.parse(JSON.stringify(value));
const keyOf = (row) => `${text(row?.mst).replace(/\D/g, '')}__${text(row?.effective_from)}__${text(row?.effective_to)}`;
const toRow = (input) => {
  const row = Object.fromEntries(FIELDS.map((field) => [field, text(input?.[field])]));
  row.mst = row.mst.replace(/\D/g, '');
  if (!row.status) row.status = row.person_import && row.person_export ? 'Đã gán nhân viên' : 'Chưa gán nhân viên';
  return row;
};
const sameRow = (a, b) => FIELDS.every((field) => text(a?.[field]) === text(b?.[field]));
const sortRows = (rows) =>
  [...rows].sort((a, b) => a.mst.localeCompare(b.mst) || a.effective_from.localeCompare(b.effective_from)
    || (a.effective_to || '9999-12-31').localeCompare(b.effective_to || '9999-12-31'));

export function createMstAssignmentsFakeServer({ initial = [], actor = 'tester' } = {}) {
  const state = { rows: initial.map(toRow), history: [], failWith: null, calls: [] };

  const ok = (data) => ({ status: 200, body: { ok: true, data } });
  const fail = (status, code, message, details) => ({ status, body: { ok: false, error: { code, message, ...(details ? { details } : {}) } } });
  const rowError = (status, code, message, index, row) =>
    fail(status, code, message, { index, mst: row.mst, effective_from: row.effective_from, effective_to: row.effective_to });

  function applyBatch(body) {
    const changes = Array.isArray(body?.changes) ? body.changes : [];
    if (!changes.length) return fail(400, 'invalid_request', 'Không có thay đổi để lưu.');
    const rows = state.rows.map((row) => ({ ...row }));
    const events = [];
    const counts = { created: 0, updated: 0, deleted: 0 };
    const event = (type, row, field, from, to) =>
      events.push({ id: `mst-evt-${state.history.length + events.length + 1}`, mst: row.mst, field, from, to, actor, timestamp: new Date().toISOString(), rowKey: keyOf(row), type });
    const created = (row) => TRACKED.forEach((field) => row[field] && event('create', row, field, '', row[field]));
    const removed = (row) => TRACKED.forEach((field) => row[field] && event('delete', row, field, row[field], ''));

    for (const [index, change] of changes.entries()) {
      if (change.op === 'create') {
        const row = toRow(change.row);
        if (!row.mst) return rowError(400, 'invalid_request', 'MST không hợp lệ.', index, row);
        if (rows.some((entry) => keyOf(entry) === keyOf(row))) {
          return rowError(409, 'mst_row_conflict', `MST ${row.mst} với ngày áp dụng trùng với dòng khác.`, index, row);
        }
        rows.push(row);
        counts.created += 1;
        created(row);
        continue;
      }
      const at = rows.findIndex((entry) => keyOf(entry) === keyOf(change.key));
      if (at < 0) {
        return rowError(404, 'mst_row_not_found', `Không tìm thấy bản ghi gốc của MST ${text(change.key?.mst)}. Hãy tải lại trang trước khi cập nhật.`, index, toRow(change.key));
      }
      if (!sameRow(rows[at], change.expected)) {
        return rowError(409, 'mst_row_stale', `Dòng MST ${rows[at].mst} đã được người khác chỉnh sửa. Vui lòng tải lại trang và thử lại.`, index, rows[at]);
      }
      const before = rows[at];
      if (change.op === 'delete') {
        rows.splice(at, 1);
        counts.deleted += 1;
        removed(before);
        continue;
      }
      const row = toRow(change.row);
      if (rows.some((entry, i) => i !== at && keyOf(entry) === keyOf(row))) {
        return rowError(409, 'mst_row_conflict', `MST ${row.mst} với ngày áp dụng trùng với dòng khác.`, index, row);
      }
      rows[at] = row;
      counts.updated += 1;
      if (keyOf(before) !== keyOf(row)) {
        removed(before);
        created(row);
      } else {
        TRACKED.forEach((field) => before[field] !== row[field] && event('update', row, field, before[field], row[field]));
      }
    }
    state.rows = sortRows(rows);
    state.history = [...events.reverse(), ...state.history];
    return ok({ ...counts, historyCount: events.length, rows: clone(state.rows) });
  }

  function syncCompanies(body) {
    let updated = 0;
    for (const item of Array.isArray(body?.items) ? body.items : []) {
      for (const row of state.rows) {
        if (row.mst === text(item.mst).replace(/\D/g, '') && row.company !== text(item.company)) {
          row.company = text(item.company);
          updated += 1;
        }
      }
    }
    return ok({ updated, rows: clone(state.rows) });
  }

  /** Trả `{ status, body }`; `null` nếu URL không thuộc API gán MST (kể cả đọc `mst_rows_v2`, `mst_history_v1`). */
  function handle(method, rawUrl, body) {
    const url = new URL(String(rawUrl), 'http://localhost');
    const verb = String(method || 'GET').toUpperCase();
    const storage = /^\/api\/v4\/shared-sync\/storage\/(mst_rows_v2|mst_history_v1)$/.exec(url.pathname);
    if (storage && verb === 'GET') {
      const value = storage[1] === 'mst_rows_v2' ? clone(state.rows) : clone(state.history);
      return { status: 200, body: { ok: true, key: storage[1], value, raw: JSON.stringify(value) } };
    }
    if (verb !== 'POST' || !/^\/api\/v4\/mst-assignments\/(batch|company-sync)$/.test(url.pathname)) return null;
    state.calls.push({ method: verb, path: url.pathname, body: body === undefined ? undefined : clone(body) });
    if (state.failWith) return fail(state.failWith.status, state.failWith.code, state.failWith.message);
    return url.pathname.endsWith('/batch') ? applyBatch(body) : syncCompanies(body);
  }

  /** Dùng trong mock `fetch`/`fetchWithAuth`: trả đối tượng giống Response, hoặc `null` để mock khác xử lý. */
  function respond(rawUrl, init = {}) {
    let body;
    try { body = init.body ? JSON.parse(init.body) : undefined; } catch { body = undefined; }
    const outcome = handle(init.method, rawUrl, body);
    return outcome ? { ok: outcome.status >= 200 && outcome.status < 300, status: outcome.status, json: async () => outcome.body } : null;
  }

  /** `mstApi` giả cho `createMSTAssignmentStore`: ném lỗi có `status`, `code`, `details` như V4WriteError. */
  function createApi() {
    const call = async (path, body) => {
      const outcome = handle('POST', path, body);
      if (outcome.status >= 400) {
        throw Object.assign(new Error(outcome.body.error.message), { status: outcome.status, code: outcome.body.error.code, details: outcome.body.error.details });
      }
      return outcome.body.data;
    };
    return {
      saveMstChanges: (payload) => call('/api/v4/mst-assignments/batch', payload),
      syncMstCompanyNames: (items) => call('/api/v4/mst-assignments/company-sync', { items }),
    };
  }

  /** Đặt dữ liệu đang lưu đúng nguyên văn (không tự điền trạng thái), ví dụ theo cache mà test đã gieo sẵn. */
  function setRows(rows) {
    state.rows = sortRows((Array.isArray(rows) ? rows : []).map((input) => ({ ...Object.fromEntries(FIELDS.map((field) => [field, text(input?.[field])])), mst: text(input?.mst).replace(/\D/g, '') })).filter((row) => row.mst));
  }

  function reset(rows = initial) {
    Object.assign(state, { rows: rows.map(toRow), history: [], failWith: null, calls: [] });
  }

  return { state, handle, respond, createApi, reset, setRows };
}
