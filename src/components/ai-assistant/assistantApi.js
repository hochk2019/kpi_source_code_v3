import { requestV4Json } from "@/lib/v4WriteRequest.js";

// Client của API trợ lý AI /api/v4/ai (spec ai-assistant). Lỗi ném V4WriteError mang câu tiếng Việt
// của máy chủ để hiện thẳng cho người dùng.
const BASE = "/api/v4/ai";

export function createAssistantApi({ request = requestV4Json } = {}) {
  return {
    notes: () => request("GET", `${BASE}/notes`),
    saveNote: (payload) => request("POST", `${BASE}/notes`, payload),
    removeNote: (id) => request("DELETE", `${BASE}/notes/${encodeURIComponent(id)}`),
    evidence: (payload) => request("POST", `${BASE}/evidence`, payload),
    status: () => request("GET", `${BASE}/status`),
    operations: () => request("GET", `${BASE}/operations`),
    learning: () => request("GET", `${BASE}/learning`),
    explainTrends: () => request("POST", `${BASE}/learning/explain`, {}),
    decidePattern: (payload) => request("POST", `${BASE}/learning/decision`, payload),
    chat: (payload) => request("POST", `${BASE}/chat`, payload),
    conversation: (id) => request("GET", `${BASE}/conversations/${encodeURIComponent(id)}`),
    feedback: (id, helpful) => request("POST", `${BASE}/messages/${encodeURIComponent(id)}/feedback`, { helpful }),
    confirmAction: (id) => request("POST", `${BASE}/actions/${encodeURIComponent(id)}/confirm`, {}),
    cancelAction: (id) => request("POST", `${BASE}/actions/${encodeURIComponent(id)}/cancel`, {}),
    briefing: () => request("GET", `${BASE}/briefing`),
    refreshBriefing: () => request("POST", `${BASE}/briefing/refresh`, {}),
    readBriefing: () => request("POST", `${BASE}/briefing/read`, {}),
    admin: () => request("GET", `${BASE}/admin`),
    saveSettings: (patch) => request("PUT", `${BASE}/admin/settings`, patch),
    saveConnection: (body) => request("POST", `${BASE}/admin/connections`, body),
    deleteConnection: (id) => request("DELETE", `${BASE}/admin/connections/${encodeURIComponent(id)}`),
    testConnection: (body) => request("POST", `${BASE}/admin/connections/test`, body),
    models: (body) => request("POST", `${BASE}/admin/connections/models`, body),
    reviewLearning: (id, patch) => request("PUT", `${BASE}/admin/learnings/${encodeURIComponent(id)}`, patch),
    deleteLearning: (id) => request("DELETE", `${BASE}/admin/learnings/${encodeURIComponent(id)}`),
  };
}

export const assistantApi = createAssistantApi();
