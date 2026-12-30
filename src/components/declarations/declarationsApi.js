import { fetchWithAuth } from "@/auth/localAuth.js";
import { requestV4Json } from "@/lib/v4WriteRequest.js";

// Client đọc/ghi của trang Tờ khai trên miền /api/v4/declarations (design 3, 4, 6.6).
// Lỗi ném V4WriteError với câu tiếng Việt của máy chủ để hiện thẳng trong giao diện.
// getPage nhận signal để hook hủy request bị thay thế (design 7.2): fetchFn bọc đưa signal
// vào init — abort thật ở tầng fetch, còn kết quả/lỗi của request cũ hook bỏ qua.

const BASE = "/api/v4/declarations";
const AGENCY_EDITS = "/api/v4/mst-roles/agency-edits";

/** Query string của GET /page từ trạng thái URL: chỉ gửi giá trị khác mặc định;
 *  `size` của URL map thành `pageSize` của máy chủ. */
export function buildPageQuery(state) {
  const pairs = [];
  if (state?.range && state.range !== "month") pairs.push(["range", state.range]);
  if (state?.month) pairs.push(["month", state.month]);
  if (state?.from) pairs.push(["from", state.from]);
  if (state?.to) pairs.push(["to", state.to]);
  if (state?.q) pairs.push(["q", state.q]);
  if (state?.staff) pairs.push(["staff", state.staff]);
  if (state?.team) pairs.push(["team", state.team]);
  if (state?.type) pairs.push(["type", state.type]);
  if (state?.hq) pairs.push(["hq", state.hq]);
  if (state?.kind) pairs.push(["kind", state.kind]);
  if (state?.flags) pairs.push(["flags", state.flags]);
  if (state?.deleted === "1") pairs.push(["deleted", "1"]);
  if (state?.sort && state.sort !== "date_desc") pairs.push(["sort", state.sort]);
  if (Number(state?.page) > 1) pairs.push(["page", String(state.page)]);
  if (Number(state?.size) && Number(state.size) !== 50) pairs.push(["pageSize", String(state.size)]);
  return pairs.map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join("&");
}

export function createDeclarationsApi({ request = requestV4Json } = {}) {
  const get = (url, signal) => {
    if (!signal) return request("GET", url);
    const fetchFn = (u, init) => fetchWithAuth(u, { ...init, signal });
    return request("GET", url, undefined, { fetchFn });
  };

  return {
    /** Một trang danh sách: { period, total, page, pageSize, rows, strip, options } (design 3.3). */
    getPage(state, { signal } = {}) {
      const query = buildPageQuery(state);
      return get(`${BASE}/page${query ? `?${query}` : ""}`, signal);
    },
    /** Khóa của mọi tờ khớp bộ lọc cho "Chọn tất cả" (design 7.6): server trả { total, keys },
     *  keys bị cắt ở 500 — bar so total trước khi gọi. */
    getKeys(state, { signal } = {}) {
      const query = buildPageQuery(state);
      const sep = query ? "&" : "";
      return get(`${BASE}/page?${query}${sep}keysOnly=1`, signal);
    },
    /** Chỉ dải số `strip` của kỳ (perf-read-speedup C2): server trả { period, strip },
     *  không rows/options — trang Báo cáo chỉ cần 4 con số, không tải 25 dòng tờ khai. */
    getStrip(state, { signal } = {}) {
      const query = buildPageQuery(state);
      const sep = query ? "&" : "";
      return get(`${BASE}/page?${query}${sep}stripOnly=1`, signal);
    },
    /** Chi tiết một tờ khai cho panel: { row, events, eventsHidden, slips } (design 4.1). */
    getDetail(key) {
      return get(`${BASE}/detail?key=${encodeURIComponent(key)}`);
    },
    /** Gán hàng loạt nhân viên/tổ/đại lý (design 4.2). */
    bulk(keys, patch) {
      return request("POST", `${BASE}/bulk`, { keys, patch });
    },
    listManualAgencies() {
      return get(`${AGENCY_EDITS}/catalog`);
    },
    previewAgencyEdit(selection) {
      return request("POST", `${AGENCY_EDITS}/preview`, selection);
    },
    applyAgencyEdit(selection) {
      return request("POST", `${AGENCY_EDITS}/apply`, selection);
    },
    /** Sửa số giấy phép của một tờ khai (route có sẵn, design 4.3). */
    patchLicenses(key, fields) {
      return request("PATCH", `${BASE}/${encodeURIComponent(key)}`, fields ?? {});
    },
    /** Đánh dấu / bỏ rà soát (route có sẵn). */
    review(keys) {
      return request("POST", `${BASE}/imports/alerts/review`, { keys });
    },
    unreview(keys) {
      return request("POST", `${BASE}/imports/alerts/unreview`, { keys });
    },
    /** Xoá mềm / khôi phục (route có sẵn). */
    deleteRows(keys, reason) {
      const body = { keys, mode: "soft" };
      if (reason) body.reason = reason;
      return request("POST", `${BASE}/imports/delete`, body);
    },
    restoreRows(keys) {
      return request("POST", `${BASE}/imports/restore`, { keys });
    },
    /** Trạng thái đồng bộ ECUS tự động cho dải trạng thái (design 6.6). */
    getSyncStatus() {
      return get(`${BASE}/sync/status`);
    },
    /** Bấm "Đồng bộ ngay" (design 6.6). */
    runSync() {
      return request("POST", `${BASE}/sync/run`);
    },
    /** Hộp thư đồng bộ của chuông (design 7.7 bullet 3). */
    getSyncInbox() {
      return get(`${BASE}/sync/inbox`);
    },
    /** Đánh dấu đã xem một loại thông báo đồng bộ. */
    ackSyncInbox(kind) {
      return request("POST", `${BASE}/sync/inbox/ack`, { kind });
    },
  };
}
