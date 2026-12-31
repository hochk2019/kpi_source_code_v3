// Kho dữ liệu của trợ lý AI (spec ai-assistant T4). Giao diện AiStore có hai bản: bộ nhớ (test và
// khi không có PostgreSQL) và PostgreSQL (postgresAiStore.ts). Mọi thời điểm là chuỗi ISO.

export type AiConnection = {
  id: string;
  name: string;
  baseUrl: string;
  model: string;
  /** Khoá API đã mã hoá bằng secretBox; '' khi kết nối không cần khoá. Không bao giờ gửi ra trình duyệt. */
  apiKeySealed: string;
  sortOrder: number;
  enabled: boolean;
};

export type AiSettings = {
  externalDefault: boolean;
  /** Trần tổng lượt chữ (token) cả công ty mỗi tháng; 0 = không giới hạn. */
  monthlyTokenBudget: number;
  /** Số câu hỏi tối đa mỗi người mỗi ngày; 0 = không giới hạn. */
  dailyQuestionLimit: number;
  /** L4: 'admin' = điều trợ lý học phải được quản trị viên duyệt; 'auto' = dùng ngay. */
  learningApproval: 'admin' | 'auto';
  briefingEnabled: boolean;
  /** Giờ sớm nhất trong ngày (0–23) để tạo bản tin sáng. */
  briefingHour: number;
};

export const DEFAULT_AI_SETTINGS: AiSettings = Object.freeze({
  externalDefault: true,
  monthlyTokenBudget: 3_000_000,
  dailyQuestionLimit: 80,
  learningApproval: 'admin',
  briefingEnabled: true,
  briefingHour: 7,
});

export type AiLearningKind = 'note' | 'skill';
export type AiLearningStatus = 'pending' | 'approved' | 'rejected';

export type AiLearning = {
  id: string;
  kind: AiLearningKind;
  /** Tên cách làm; với ghi nhớ thì để ''. */
  title: string;
  body: string;
  status: AiLearningStatus;
  createdBy: string;
  reviewedBy: string;
  uses: number;
  helpful: number;
  createdAt: string;
  updatedAt: string;
};

export type AiMessage = {
  id: string;
  conversationId: string;
  username: string;
  role: 'user' | 'assistant';
  content: string;
  payload: Record<string, unknown>;
  helpful: boolean | null;
  createdAt: string;
};

export type AiConversation = { id: string; username: string; title: string; updatedAt: string };

export type AiAction = {
  id: string;
  username: string;
  conversationId: string;
  kind: string;
  payload: Record<string, unknown>;
  status: 'pending' | 'done' | 'cancelled' | 'failed';
  result: Record<string, unknown> | null;
  createdAt: string;
};

export type AiBriefing = { username: string; day: string; content: string; readAt: string; createdAt: string };

export type AiUsageInput = {
  username: string;
  connectionName: string;
  kind: 'chat' | 'briefing' | 'test';
  promptTokens: number;
  completionTokens: number;
};

export interface AiStore {
  listConnections(): Promise<AiConnection[]>;
  saveConnection(connection: AiConnection, actor: string): Promise<void>;
  deleteConnection(id: string): Promise<void>;
  readSettings(): Promise<AiSettings>;
  writeSettings(settings: AiSettings, actor: string): Promise<void>;

  saveConversation(conversation: AiConversation): Promise<void>;
  readConversation(id: string): Promise<AiConversation | null>;
  listConversations(username: string, limit: number): Promise<AiConversation[]>;
  addMessage(message: AiMessage): Promise<void>;
  /** Tin nhắn của một cuộc trò chuyện, cũ trước; chỉ lấy `limit` tin gần nhất. */
  listMessages(conversationId: string, limit: number): Promise<AiMessage[]>;
  setMessageHelpful(id: string, username: string, helpful: boolean): Promise<{ message: AiMessage; previousHelpful: boolean | null } | null>;
  searchMessages(username: string, query: string, limit: number): Promise<AiMessage[]>;
  countQuestionsSince(username: string, sinceIso: string): Promise<number>;

  listLearnings(): Promise<AiLearning[]>;
  saveLearning(learning: AiLearning): Promise<void>;
  deleteLearning(id: string): Promise<void>;
  bumpLearning(id: string, field: 'uses' | 'helpful', delta?: number): Promise<void>;

  saveAction(action: AiAction): Promise<void>;
  readAction(id: string): Promise<AiAction | null>;
  /**
   * Chỉ một yêu cầu được nhận việc đang chờ. confirm đánh dấu đang xử lý; cancel chuyển sang đã hủy.
   * Trả bản ghi sau khi nhận, hoặc null nếu việc không còn chờ.
   */
  claimAction(id: string, username: string, intent: 'confirm' | 'cancel'): Promise<AiAction | null>;

  addUsage(usage: AiUsageInput): Promise<void>;
  tokensSince(sinceIso: string): Promise<number>;
  usageByUser(sinceIso: string): Promise<Array<{ username: string; questions: number; tokens: number }>>;

  readBriefing(username: string, day: string): Promise<AiBriefing | null>;
  saveBriefing(briefing: AiBriefing): Promise<void>;
  markBriefingRead(username: string, day: string, readAt: string): Promise<void>;
}

export function normalizeAiSettings(input: unknown): AiSettings {
  const source = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const int = (value: unknown, fallback: number, min: number, max: number) => {
    const num = Number(value);
    return Number.isFinite(num) ? Math.min(max, Math.max(min, Math.trunc(num))) : fallback;
  };
  return {
    externalDefault: source.externalDefault === undefined ? DEFAULT_AI_SETTINGS.externalDefault : source.externalDefault === true,
    monthlyTokenBudget: int(source.monthlyTokenBudget, DEFAULT_AI_SETTINGS.monthlyTokenBudget, 0, 2_000_000_000),
    dailyQuestionLimit: int(source.dailyQuestionLimit, DEFAULT_AI_SETTINGS.dailyQuestionLimit, 0, 100_000),
    learningApproval: source.learningApproval === 'auto' ? 'auto' : 'admin',
    briefingEnabled: source.briefingEnabled === undefined ? DEFAULT_AI_SETTINGS.briefingEnabled : source.briefingEnabled === true,
    briefingHour: int(source.briefingHour, DEFAULT_AI_SETTINGS.briefingHour, 0, 23),
  };
}

const fold = (value: string) =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

/** Kho trong bộ nhớ: dùng cho test và khi hệ thống không chạy PostgreSQL (dữ liệu mất khi khởi động lại). */
export function createMemoryAiStore(): AiStore {
  const connections = new Map<string, AiConnection>();
  let settings: AiSettings = { ...DEFAULT_AI_SETTINGS };
  const conversations = new Map<string, AiConversation>();
  const messages: AiMessage[] = [];
  const learnings = new Map<string, AiLearning>();
  const actions = new Map<string, AiAction>();
  const usage: Array<AiUsageInput & { at: string }> = [];
  const briefings = new Map<string, AiBriefing>();
  const copy = <T>(value: T): T => structuredClone(value);

  return {
    async listConnections() {
      return [...connections.values()].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)).map(copy);
    },
    async saveConnection(connection) {
      connections.set(connection.id, copy(connection));
    },
    async deleteConnection(id) {
      connections.delete(id);
    },
    async readSettings() {
      return { ...settings };
    },
    async writeSettings(next) {
      settings = { ...next };
    },
    async saveConversation(conversation) {
      conversations.set(conversation.id, copy(conversation));
    },
    async readConversation(id) {
      const found = conversations.get(id);
      return found ? copy(found) : null;
    },
    async listConversations(username, limit) {
      return [...conversations.values()]
        .filter((item) => item.username === username)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, limit)
        .map(copy);
    },
    async addMessage(message) {
      messages.push(copy(message));
    },
    async listMessages(conversationId, limit) {
      return messages.filter((item) => item.conversationId === conversationId).slice(-limit).map(copy);
    },
    async setMessageHelpful(id, username, helpful) {
      const found = messages.find((item) => item.id === id && item.username === username && item.role === 'assistant');
      if (!found) return null;
      const previousHelpful = found.helpful;
      found.helpful = helpful;
      return { message: copy(found), previousHelpful };
    },
    async searchMessages(username, query, limit) {
      const needle = fold(query.trim());
      if (!needle) return [];
      return messages
        .filter((item) => item.username === username && fold(item.content).includes(needle))
        .slice(-limit)
        .reverse()
        .map(copy);
    },
    async countQuestionsSince(username, sinceIso) {
      return messages.filter((item) => item.username === username && item.role === 'user' && item.createdAt >= sinceIso).length;
    },
    async listLearnings() {
      return [...learnings.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(copy);
    },
    async saveLearning(learning) {
      learnings.set(learning.id, copy(learning));
    },
    async deleteLearning(id) {
      learnings.delete(id);
    },
    async bumpLearning(id, field, delta = 1) {
      const found = learnings.get(id);
      if (found) found[field] = Math.max(0, found[field] + delta);
    },
    async saveAction(action) {
      actions.set(action.id, copy(action));
    },
    async readAction(id) {
      const found = actions.get(id);
      return found ? copy(found) : null;
    },
    async claimAction(id, username, intent) {
      const found = actions.get(id);
      if (!found || found.username !== username || found.status !== 'pending' || found.result?.claimed === true) return null;
      if (intent === 'cancel') found.status = 'cancelled';
      else found.result = { claimed: true };
      return copy(found);
    },
    async addUsage(input) {
      usage.push({ ...input, at: new Date().toISOString() });
    },
    async tokensSince(sinceIso) {
      return usage.filter((item) => item.at >= sinceIso).reduce((sum, item) => sum + item.promptTokens + item.completionTokens, 0);
    },
    async usageByUser(sinceIso) {
      const byUser = new Map<string, { username: string; questions: number; tokens: number }>();
      for (const item of usage) {
        if (item.at < sinceIso) continue;
        const row = byUser.get(item.username) ?? { username: item.username, questions: 0, tokens: 0 };
        if (item.kind === 'chat') row.questions += 1;
        row.tokens += item.promptTokens + item.completionTokens;
        byUser.set(item.username, row);
      }
      return [...byUser.values()].sort((a, b) => b.tokens - a.tokens);
    },
    async readBriefing(username, day) {
      const found = briefings.get(`${username}|${day}`);
      return found ? copy(found) : null;
    },
    async saveBriefing(briefing) {
      briefings.set(`${briefing.username}|${briefing.day}`, copy(briefing));
    },
    async markBriefingRead(username, day, readAt) {
      const found = briefings.get(`${username}|${day}`);
      if (found && !found.readAt) found.readAt = readAt;
    },
  };
}
