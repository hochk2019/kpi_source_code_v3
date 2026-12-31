import { API_V4_ROUTES } from "./apiRoutes.js";
import { requestV4Json } from "./v4WriteRequest.js";

export async function fetchRuleEditorCatalog() {
  return (await requestV4Json("GET", API_V4_ROUTES.rules.editorCatalog)) || {};
}

export async function fetchRuleEditorTestDeclarations(limit = 50, search = "") {
  const query = new URLSearchParams({ limit: String(limit) });
  if (search) query.set("q", search);
  const data = await requestV4Json(
    "GET",
    `${API_V4_ROUTES.rules.testDeclarations}?${query}`
  );
  return Array.isArray(data?.rows) ? data.rows : [];
}

export async function simulateRuleImpactOnServer({ draftRule, baselineRuleId } = {}) {
  return requestV4Json("POST", API_V4_ROUTES.rules.ruleImpactSimulate, {
    draftRule: draftRule ?? null, baselineRuleId,
  });
}

export async function simulateRuleTimelineImpactOnServer({
  effectiveFrom,
  impactMode = "save",
  draftRule,
  collectionActiveId,
} = {}) {
  return requestV4Json("POST", API_V4_ROUTES.rules.ruleTimelineImpact, {
    effectiveFrom, impactMode, draftRule, collectionActiveId,
  });
}
