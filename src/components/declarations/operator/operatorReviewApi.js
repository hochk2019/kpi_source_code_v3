import { requestV4Json } from "@/lib/v4WriteRequest.js";

const ROOT = "/api/v4/ecus-operators/review";

export const operatorReviewApi = {
  read(params) {
    const search = new URLSearchParams(Object.entries(params).filter(([,value]) => value));
    return requestV4Json("GET", ROOT + "?" + search.toString());
  },
  settings() { return requestV4Json("GET", ROOT + "/settings"); },
  saveSettings(settings) { return requestV4Json("PUT", ROOT + "/settings", settings); },
  decide(payload) { return requestV4Json("POST", ROOT + "/decision", payload); },
};
