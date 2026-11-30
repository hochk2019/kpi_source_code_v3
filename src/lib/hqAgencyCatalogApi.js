import { requestV4Json } from "@/lib/v4WriteRequest.js";

const BASE = "/api/v4/hq-agencies/catalog";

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
  };
}
