import { requestV4Json } from "@/lib/v4WriteRequest.js";

const BASE = "/api/v4/hq-agencies/catalog";
const BINDINGS = "/api/v4/hq-agencies";

export function createHqAgencyCatalogApi({ request = requestV4Json } = {}) {
  return {
    list() {
      return request("GET", BASE);
    },
    create(values) {
      return request("POST", BASE, values);
    },
    update(id, values) {
      return request("PUT", `${BASE}/${encodeURIComponent(id)}`, values);
    },
    remove(id) {
      return request("DELETE", `${BASE}/${encodeURIComponent(id)}`);
    },
    /** Tổng quan: mọi đại lý kèm doanh nghiệp, người phụ trách, máy; gợi ý gán (spec agency-machine-triage L1). */
    overview() {
      return request("GET", `${BASE}/overview`);
    },
    /** Bổ sung nhanh (L4): không truyền labels = mọi tên đang gán chưa có trong danh mục. */
    seedInUse(labels) {
      return request("POST", `${BASE}/seed-in-use`, labels ? { labels } : {});
    },
    /** Gán lại danh sách đại lý của một MST (thay toàn bộ); danh sách rỗng thì gỡ hẳn. */
    saveBinding({ mst, company, agents }) {
      if (!Array.isArray(agents) || agents.length === 0) {
        return request("DELETE", `${BINDINGS}/${encodeURIComponent(mst)}`);
      }
      return request("POST", BINDINGS, { mst, company, agents });
    },
    /** Thêm một đại lý vào MST: máy chủ hợp nhất với danh sách đang lưu. */
    addBinding({ mst, company, agent }) {
      return request("POST", BINDINGS, { mst, company, agents: [agent], merge: true });
    },
  };
}
