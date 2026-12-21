import { requestV4Json } from "@/lib/v4WriteRequest.js";

// Client của API máy tính /api/v4/ecus-operators (design 5.3). Lỗi ném V4WriteError mang câu
// tiếng Việt của máy chủ để hiện thẳng; module này không giữ cache.
export const ECUS_OPERATORS_ROUTES = Object.freeze({
  machines: "/api/v4/ecus-operators/machines",
  markExternal: "/api/v4/ecus-operators/machines/mark-external",
  triage: "/api/v4/ecus-operators/machines/triage",
  triageSettings: "/api/v4/ecus-operators/machines/triage-settings",
  mstSummary: "/api/v4/ecus-operators/mst-summary",
  mstMode: "/api/v4/ecus-operators/mst-mode",
  mstModes: "/api/v4/ecus-operators/mst-modes",
  splitPreview: "/api/v4/ecus-operators/split/preview",
  split: "/api/v4/ecus-operators/split",
  refetch: "/api/v4/ecus-operators/refetch",
});

export function createEcusMachinesApi({ request = requestV4Json } = {}) {
  return {
    /** Danh sách máy kèm người phụ trách, số tờ 90 ngày, gợi ý. */
    async listMachines() {
      const body = await request("GET", ECUS_OPERATORS_ROUTES.machines);
      return Array.isArray(body?.machines) ? body.machines : [];
    },
    /** Đặt loại, ghi chú và các khoảng người phụ trách của một máy; trả máy sau khi lưu. */
    async updateMachine(pcName, { kind, note = "", owners = [] }) {
      const body = await request("PUT", `${ECUS_OPERATORS_ROUTES.machines}/${encodeURIComponent(pcName)}`, {
        kind,
        note,
        owners,
      });
      return body?.machine ?? null;
    },
    /** Đánh dấu nhiều máy là máy ngoài; trả số máy đã đổi. */
    async markExternal(pcNames) {
      const body = await request("POST", ECUS_OPERATORS_ROUTES.markExternal, { pcNames });
      return Number(body?.updated) || 0;
    },
    /** Đánh dấu máy ngoài kèm ghi chú từng máy (vd "Máy của đại lý JNB"); trả số máy đã đổi. */
    async markExternalItems(items) {
      const body = await request("POST", ECUS_OPERATORS_ROUTES.markExternal, { items });
      return Number(body?.updated) || 0;
    },
    /** Phân loại máy chờ: { machines, gaps, settings } (spec agency-machine-triage L2–L4). */
    async triage() {
      const body = await request("GET", ECUS_OPERATORS_ROUTES.triage);
      return {
        machines: Array.isArray(body?.machines) ? body.machines : [],
        gaps: Array.isArray(body?.gaps) ? body.gaps : [],
        settings: body?.settings ?? { autoExternal: true },
      };
    },
    /** Bật/tắt tự đánh dấu máy ngoài cho máy mới có bằng chứng rõ. */
    async saveTriageSettings(autoExternal) {
      const body = await request("PUT", ECUS_OPERATORS_ROUTES.triageSettings, { autoExternal });
      return body?.settings ?? { autoExternal };
    },
    /** Tóm tắt 90 ngày của một MST theo máy truyền và theo người (design 5.3). */
    mstSummary(mst) {
      return request("GET", `${ECUS_OPERATORS_ROUTES.mstSummary}?mst=${encodeURIComponent(mst)}`);
    },
    /** Các MST đang chia theo người truyền. */
    async listMstModes() {
      const body = await request("GET", ECUS_OPERATORS_ROUTES.mstModes);
      return Array.isArray(body?.taxCodes) ? body.taxCodes : [];
    },
    /** Bật (split) hoặc tắt (assignee) chế độ chia theo người truyền của một MST. */
    async putMstMode(mst, mode) {
      const body = await request("PUT", ECUS_OPERATORS_ROUTES.mstMode, { mst, mode });
      return body?.mode ?? mode;
    },
    /** Xem trước chia theo người truyền: { mst, from?, to? }. */
    previewSplit({ mst, from, to } = {}) {
      return request("POST", ECUS_OPERATORS_ROUTES.splitPreview, { mst, from, to });
    },
    /** Áp dụng chia với số tờ đã xem trước. */
    applySplit({ mst, from, to, expectedWillChange } = {}) {
      return request("POST", ECUS_OPERATORS_ROUTES.split, { mst, from, to, expectedWillChange });
    },
    /** Lấy lại thông tin máy từ ECUS cho tối đa 7 ngày. */
    async refetch({ from, to }) {
      const body = await request("POST", ECUS_OPERATORS_ROUTES.refetch, { from, to });
      return body?.operators ?? null;
    },
  };
}
