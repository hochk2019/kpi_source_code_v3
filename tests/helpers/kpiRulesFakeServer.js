import { createDefaultRuleCollection } from '../../packages/domain/src/defaultRules.js';

// Máy chủ giả cho /api/v4/kpi-rules (và bí danh /api/v4/rules) dùng trong test client
// (spec v4-save-paths-data-loss-fix, task 6.12). Theo đúng luật của server-v4: phiên bản = phiên bản đang lưu + 1,
// lệch `expectedVersion` trả 409, không xóa bộ cuối cùng, lịch sử ghi khi lưu/import/khôi phục.
const clone = (value) => JSON.parse(JSON.stringify(value));

export function createKpiRulesFakeServer({ initial = createDefaultRuleCollection(), actor = 'tester' } = {}) {
  const state = { collection: clone(initial), history: [], failWith: null, calls: [] };

  const ok = (data, status = 200) => ({ status, body: { ok: true, data } });
  const fail = (status, code, message) => ({ status, body: { ok: false, error: { code, message } } });
  const find = (id) => state.collection.sets.find((entry) => entry.id === id);
  const notFound = () => fail(404, 'not_found', 'Không tìm thấy bộ quy tắc KPI.');
  const conflict = (stored) =>
    fail(409, 'version_conflict', `Bộ quy tắc "${stored.name}" đã được chỉnh sửa bởi người khác. Vui lòng tải lại và thử lại.`);
  const stale = (stored, expected) => expected !== undefined && expected !== null && Number(expected) !== (stored.version ?? 0);
  const record = (ruleSet, action) =>
    state.history.unshift({
      id: String(state.history.length + 1), ruleId: ruleSet.id, version: ruleSet.version ?? 0, name: ruleSet.name,
      action, actor, savedAt: new Date().toISOString(), rules: clone(ruleSet),
    });
  const result = (ruleSet) => ok({ collection: clone(state.collection), ...(ruleSet ? { ruleSet: clone(ruleSet) } : {}) });

  function create(body) {
    const input = body?.ruleSet;
    if (!input?.id || !input?.name) return fail(400, 'invalid_request', 'Dữ liệu bộ quy tắc KPI không hợp lệ.');
    if (find(input.id)) return fail(409, 'rule_set_exists', 'Mã bộ quy tắc đã tồn tại. Vui lòng tải lại trang.');
    const ruleSet = { ...clone(input), version: (input.version ?? 0) + 1, updatedAt: new Date().toISOString() };
    state.collection.sets.push(ruleSet);
    if (body.setAsDefault) state.collection.activeId = ruleSet.id;
    return { ...result(ruleSet), status: 201 };
  }

  function save(id, body) {
    const input = body?.ruleSet;
    if (!input || input.id !== id) return fail(400, 'invalid_request', 'Mã bộ quy tắc không khớp đường dẫn.');
    const stored = find(id);
    if (!stored) return notFound();
    if (stale(stored, body.expectedVersion)) return conflict(stored);
    const ruleSet = { ...clone(input), version: (stored.version ?? 0) + 1, updatedAt: new Date().toISOString() };
    state.collection.sets = state.collection.sets.map((entry) => (entry.id === id ? ruleSet : entry));
    if (body.setAsDefault) state.collection.activeId = id;
    record(ruleSet, body.action ?? 'save');
    const response = result(ruleSet);
    // licenseReconcile chỉ có khi test đặt state.licenseReconcile (B4: PUT bộ đang áp dụng trả kết quả đối chiếu).
    if (state.licenseReconcile !== undefined) response.body.data.licenseReconcile = clone(state.licenseReconcile);
    return response;
  }

  function remove(id, expectedVersion) {
    const stored = find(id);
    if (!stored) return notFound();
    if (state.collection.sets.length <= 1) return fail(409, 'last_rule_set', 'Không thể xóa bộ quy tắc cuối cùng.');
    if (stale(stored, expectedVersion)) return conflict(stored);
    state.collection.sets = state.collection.sets.filter((entry) => entry.id !== id);
    if (state.collection.activeId === id) state.collection.activeId = state.collection.sets[0].id;
    return result();
  }

  function activate(id, body) {
    const stored = find(id);
    if (!stored) return notFound();
    if (stale(stored, body?.expectedVersion)) {
      return fail(409, 'stale_rule_set', 'Bộ quy tắc đã được cập nhật. Vui lòng xem lại tác động trước khi xác nhận.');
    }
    state.collection.activeId = id;
    return result();
  }

  function restore(body) {
    const sets = body?.collection?.sets;
    if (!Array.isArray(sets) || !sets.length) return fail(400, 'invalid_request', 'File sao lưu không có bộ quy tắc nào.');
    const seen = new Set();
    for (const entry of sets) {
      if (seen.has(entry.id)) return fail(400, 'duplicate_rule_id', `File sao lưu có hai bộ quy tắc trùng mã "${entry.id}".`);
      seen.add(entry.id);
    }
    state.collection = { version: 2, activeId: seen.has(body.collection.activeId) ? body.collection.activeId : sets[0].id, sets: clone(sets) };
    for (const entry of state.collection.sets) record(entry, 'restore_collection');
    return result();
  }

  /** Trả `{ status, body }`; `null` nếu URL không thuộc API quy tắc. */
  function handle(method, rawUrl, body) {
    const url = new URL(String(rawUrl), 'http://localhost');
    const match = /^\/api\/v4\/(?:kpi-rules|rules)(\/.*)?$/.exec(url.pathname);
    if (!match) return null;
    const verb = String(method || 'GET').toUpperCase();
    const parts = (match[1] ?? '').split('/').filter(Boolean).map(decodeURIComponent);
    if (verb === 'GET' && parts[0] === 'history') return { status: 200, body: { ok: true, history: clone(state.history) } };
    if (verb === 'GET') return null;
    state.calls.push({ method: verb, path: url.pathname + url.search, body: body === undefined ? undefined : clone(body) });
    if (state.failWith) return fail(state.failWith.status, state.failWith.code, state.failWith.message);
    if (verb === 'POST' && parts.length === 1 && parts[0] === 'sets') return create(body);
    if (verb === 'PUT' && parts.length === 2 && parts[0] === 'sets') return save(parts[1], body);
    if (verb === 'DELETE' && parts.length === 2 && parts[0] === 'sets') return remove(parts[1], url.searchParams.get('expectedVersion') ?? undefined);
    if (verb === 'POST' && parts.length === 2 && parts[0] === 'collection' && parts[1] === 'restore') return restore(body);
    if (verb === 'POST' && parts.length === 2 && parts[1] === 'activate') return activate(parts[0], body);
    return null;
  }

  /** Dùng trong mock `fetch`/`fetchWithAuth`: trả đối tượng giống Response, hoặc `null` để mock khác xử lý. */
  function respond(rawUrl, init = {}) {
    let body;
    try { body = init.body ? JSON.parse(init.body) : undefined; } catch { body = undefined; }
    const outcome = handle(init.method, rawUrl, body);
    return outcome ? { ok: outcome.status >= 200 && outcome.status < 300, status: outcome.status, json: async () => outcome.body } : null;
  }

  function reset(collection = initial) {
    Object.assign(state, { collection: clone(collection), history: [], failWith: null, calls: [] });
  }

  return { state, handle, respond, reset };
}
