import { fetchWithAuth } from "../auth/localAuth.js";
import { API_V4_ROUTES } from "./apiRoutes.js";

function readData(payload) {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  return Object.prototype.hasOwnProperty.call(payload, "data") ? payload.data : payload;
}

export async function fetchRuleEditorCatalog() {
  const payload = await fetchWithAuth(API_V4_ROUTES.rules.editorCatalog);
  return readData(payload) || {};
}

export async function fetchRuleEditorTestDeclarations(limit = 50) {
  const payload = await fetchWithAuth(
    `${API_V4_ROUTES.rules.testDeclarations}?limit=${encodeURIComponent(limit)}`
  );
  const data = readData(payload);
  return Array.isArray(data?.rows) ? data.rows : [];
}

export async function simulateRuleImpactOnServer({ draftRule, baselineRuleId } = {}) {
  const payload = await fetchWithAuth(API_V4_ROUTES.rules.ruleImpactSimulate, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ draftRule: draftRule ?? null, baselineRuleId }),
  });
  return readData(payload);
}

export async function simulateRuleTimelineImpactOnServer({
  effectiveFrom,
  impactMode = "save",
  draftRule,
  collectionActiveId,
} = {}) {
  const payload = await fetchWithAuth(API_V4_ROUTES.rules.ruleTimelineImpact, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ effectiveFrom, impactMode, draftRule, collectionActiveId }),
  });
  return readData(payload);
}