import { requestV4Json } from "@/lib/v4WriteRequest.js";

const URL = "/api/v4/ecus-operators/signals";
export const SIGNALS_HREF = "?section=operations&tab=mst-hq&mstTab=signals";
export const SIGNALS_EVENT = "kpi:operator-signals-changed";

export function readOperatorSignals(days = 90, countOnly = false, page = 1) {
  return requestV4Json("GET", URL + "?days=" + days + (countOnly ? "&countOnly=1" : page > 1 ? "&page=" + page : ""));
}

export function acknowledgeOperatorSignal(signal, days, action) {
  return requestV4Json("POST", URL + "/ack", { id: signal.id, token: signal.token, action, days });
}
