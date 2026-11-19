// Client ghi tờ khai (v4 API) cho lớp src/lib. Không phụ thuộc React/component.
const DECLARATIONS_BASE = '/api/v4/declarations';
const IMPORTS_BASE = `${DECLARATIONS_BASE}/imports`;
const HQ_AGENCIES_BASE = '/api/v4/hq-agencies';

async function readJsonSafe(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function buildHttpError(response, body) {
  const status = Number(response?.status) || 0;
  const errorBody = body && typeof body.error === 'object' && body.error ? body.error : {};
  const code = typeof errorBody.code === 'string' ? errorBody.code : '';
  const message =
    typeof errorBody.message === 'string' && errorBody.message
      ? errorBody.message
      : `Yêu cầu thất bại (HTTP ${status}).`;
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

export function createDeclarationsWriteApi(fetchFn) {
  if (typeof fetchFn !== 'function') {
    throw new TypeError('createDeclarationsWriteApi cần fetchFn là một hàm.');
  }

  async function request(method, url, payload) {
    const init = { method };
    if (payload !== undefined) {
      init.headers = { 'Content-Type': 'application/json' };
      init.body = JSON.stringify(payload);
    }
    const response = await fetchFn(url, init);
    const body = await readJsonSafe(response);
    if (!response || !response.ok || (body && body.ok === false)) {
      throw buildHttpError(response, body);
    }
    return body ?? {};
  }

  const unwrapResult = (body) => (body && body.result !== undefined ? body.result : body);
  const withReason = (base, reason) => (reason ? { ...base, reason } : base);

  return {
    patchDeclaration: (key, fields) =>
      request('PATCH', `${DECLARATIONS_BASE}/${encodeURIComponent(key)}`, fields ?? {}),

    deleteDeclarations: async ({ keys, mode, reason } = {}) =>
      unwrapResult(await request('POST', `${IMPORTS_BASE}/delete`, withReason({ keys, mode }, reason))),

    restoreDeclarations: async ({ keys, reason } = {}) =>
      unwrapResult(await request('POST', `${IMPORTS_BASE}/restore`, withReason({ keys }, reason))),

    reviewDeclarations: (keys) => request('POST', `${IMPORTS_BASE}/alerts/review`, { keys }),

    unreviewDeclarations: (keys) => request('POST', `${IMPORTS_BASE}/alerts/unreview`, { keys }),

    resolveDuplicates: async ({ groups } = {}) =>
      unwrapResult(await request('POST', `${IMPORTS_BASE}/duplicates/resolve`, { groups })),

    readDuplicateMarks: async () => {
      const body = await request('GET', `${IMPORTS_BASE}/duplicates/marks`);
      return body.marks && typeof body.marks === 'object' ? body.marks : {};
    },

    upsertHqAgency: (body) => request('POST', HQ_AGENCIES_BASE, body ?? {}),

    deleteHqAgency: (taxCode) =>
      request('DELETE', `${HQ_AGENCIES_BASE}/${encodeURIComponent(taxCode)}`),
  };
}
