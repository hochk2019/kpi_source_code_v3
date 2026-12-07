import { requestV4Json } from "@/lib/v4WriteRequest.js";

// Client của API máy tính /api/v4/ecus-operators (design 5.3). Lỗi ném V4WriteError mang câu
// tiếng Việt của máy chủ để hiện thẳng; module này không giữ cache.
export const ECUS_OPERATORS_ROUTES = Object.freeze({
  machines: "/api/v4/ecus-operators/machines",
  markExternal: "/api/v4/ecus-operators/machines/mark-external",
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
