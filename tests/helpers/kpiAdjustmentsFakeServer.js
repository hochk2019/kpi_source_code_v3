// Máy chủ giả cho /api/v4/kpi-adjustments dùng trong test client (spec v4-save-paths-data-loss-fix, task 5.11).
// Theo đúng luật của server-v4: tổng điểm = số lượng × điểm đơn vị + số lượng thêm × điểm thêm, phiên bản tăng 1
// mỗi lần ghi, lệch `expectedVersion` trả 409, duyệt tự động khi cài đặt bật và người gửi không có quyền duyệt.
const BASE = '/api/v4/kpi-adjustments';
const round = (value) => Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
const num = (value, fallback = 0) => (Number.isFinite(Number(value)) ? Number(value) : fallback);

export function createKpiAdjustmentsFakeServer({
  getSettings = () => ({}),
  actor = { username: 'staff', adjustApprove: false },
} = {}) {
  const records = new Map();
  let sequence = 0;

  const ok = (data, status = 200) => ({ status, body: { ok: true, data } });
  const fail = (status, code, message) => ({ status, body: { ok: false, error: { code, message } } });
  const historyEntry = (action, by, detail = '') => {
    const now = new Date().toISOString();
    return { id: `adj-hist-${++sequence}`, ts: now, timestamp: now, actor: by, action, detail };
  };
  const total = (record, requested) =>
    requested !== undefined && requested !== null
      ? round(num(requested))
      : round(num(record.quantity) * num(record.unitPoints) + num(record.extraQuantity) * num(record.extraUnitPoints));
  const conflict = () => fail(409, 'version_conflict', 'Điểm KPI bổ sung đã được chỉnh sửa bởi người khác. Vui lòng tải lại và thử lại.');
  const stale = (current, expected) => expected !== undefined && expected !== null && Number(expected) !== current.version;

  function create(body) {
    const now = new Date().toISOString();
    const { totalPoints, ...fields } = body ?? {};
    const record = {
      ...fields, id: `adj-srv-${++sequence}`, status: 'pending', createdAt: now, createdBy: actor.username,
      updatedAt: now, updatedBy: actor.username, version: 1, history: [historyEntry('create', actor.username, fields.note)],
    };
    record.totalPoints = total(record, totalPoints);
    const autoApprove = getSettings()?.autoApprove;
    if (autoApprove?.enabled === true && !actor.adjustApprove) {
      const approver = autoApprove.updatedBy || 'auto-approve';
      Object.assign(record, { status: 'approved', approvedAt: now, approvedBy: approver });
      record.history.push(historyEntry('status.approved', approver, autoApprove.note ? `Duyệt tự động: ${autoApprove.note}` : 'Duyệt tự động'));
    }
    records.set(record.id, record);
    return ok(structuredClone(record), 201);
  }

  function update(id, body) {
    const current = records.get(id);
    if (!current) return fail(404, 'not_found', 'Không tìm thấy điểm KPI bổ sung.');
    const { expectedVersion, totalPoints, ...fields } = body ?? {};
    if (stale(current, expectedVersion)) return conflict();
    const next = { ...current, ...fields, updatedAt: new Date().toISOString(), updatedBy: actor.username, version: current.version + 1 };
    next.totalPoints = total(next, totalPoints);
    next.history = [...current.history, historyEntry('update', actor.username, next.note)];
    records.set(id, next);
    return ok(structuredClone(next));
  }

  function changeStatus(id, body) {
    const current = records.get(id);
    if (!current) return fail(404, 'not_found', 'Không tìm thấy điểm KPI bổ sung.');
    if (stale(current, body?.expectedVersion)) return conflict();
    const now = new Date().toISOString();
    const approved = body?.status === 'approved';
    const next = {
      ...current, status: body?.status, version: current.version + 1, updatedAt: now, updatedBy: actor.username,
      approvedAt: approved ? now : undefined, approvedBy: approved ? actor.username : undefined,
      rejectedAt: approved ? undefined : now, rejectedBy: approved ? undefined : actor.username,
      history: [...current.history, historyEntry(`status.${body?.status}`, actor.username, body?.reason ?? '')],
    };
    records.set(id, next);
    return ok(structuredClone(next));
  }

  function remove(id, expectedVersion) {
    const current = records.get(id);
    if (!current) return fail(404, 'not_found', 'Không tìm thấy điểm KPI bổ sung.');
    if (stale(current, expectedVersion)) return conflict();
    records.delete(id);
    return ok({ deleted: true, id, deletedAt: new Date().toISOString(), deletedBy: actor.username });
  }

  /** Trả `{ status, body }` cho lệnh ghi phiếu; `null` nếu URL không phải của phiếu (ví dụ `/settings`). */
  function handle(method, rawUrl, body) {
    const url = new URL(String(rawUrl), 'http://localhost');
    const match = /^\/api\/v4\/kpi-adjustments(?:\/([^/]+))?(\/status)?\/?$/.exec(url.pathname);
    if (!match || match[1] === 'settings') return null;
    const id = match[1] ? decodeURIComponent(match[1]) : null;
    const verb = String(method || 'GET').toUpperCase();
    if (!id && verb === 'POST') return create(body);
    if (id && match[2] && verb === 'POST') return changeStatus(id, body);
    if (id && !match[2] && verb === 'PATCH') return update(id, body);
    if (id && !match[2] && verb === 'DELETE') return remove(id, url.searchParams.get('expectedVersion') ?? undefined);
    return null;
  }

  /** Dùng trong mock `fetch`/`fetchWithAuth`: trả đối tượng giống Response, hoặc `null` để mock khác xử lý. */
  function respond(rawUrl, init = {}) {
    let body;
    try { body = init.body ? JSON.parse(init.body) : undefined; } catch { body = undefined; }
    const result = handle(init.method, rawUrl, body);
    return result ? { ok: result.status >= 200 && result.status < 300, status: result.status, json: async () => result.body } : null;
  }

  return { handle, respond, records, basePath: BASE };
}
