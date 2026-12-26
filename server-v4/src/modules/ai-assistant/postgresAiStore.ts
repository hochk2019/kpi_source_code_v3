// Kho PostgreSQL của trợ lý AI (migration 033). Mỗi câu ghi là một INSERT/UPDATE/DELETE đơn vào bảng
// ai_* — các bảng này nằm trong NON_REPORTING_TABLES của pgWriteVersion nên không làm mất cache báo cáo.

import {
  normalizeAiSettings,
  type AiAction,
  type AiBriefing,
  type AiConnection,
  type AiConversation,
  type AiLearning,
  type AiMessage,
  type AiStore,
} from './aiStore.js';

type Row = Record<string, unknown>;
export type AiQueryablePool = { query(text: string, values?: unknown[]): Promise<{ rows: Row[] }> };

const iso = (value: unknown) => (value instanceof Date ? value.toISOString() : value ? new Date(String(value)).toISOString() : '');
const str = (value: unknown) => (value === null || value === undefined ? '' : String(value));
const json = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' ? (value as Record<string, unknown>) : {});

const toConnection = (row: Row): AiConnection => ({
  id: str(row.id), name: str(row.name), baseUrl: str(row.base_url), model: str(row.model),
  apiKeySealed: str(row.api_key_sealed), sortOrder: Number(row.sort_order) || 0, enabled: row.enabled === true,
});
const toMessage = (row: Row): AiMessage => ({
  id: str(row.id), conversationId: str(row.conversation_id), username: str(row.username), role: row.role === 'user' ? 'user' : 'assistant',
  content: str(row.content), payload: json(row.payload), helpful: typeof row.helpful === 'boolean' ? row.helpful : null, createdAt: iso(row.created_at),
});
const toConversation = (row: Row): AiConversation => ({ id: str(row.id), username: str(row.username), title: str(row.title), updatedAt: iso(row.updated_at) });
const toLearning = (row: Row): AiLearning => ({
  id: str(row.id), kind: row.kind === 'skill' ? 'skill' : 'note', title: str(row.title), body: str(row.body),
  status: row.status === 'approved' || row.status === 'rejected' ? row.status : 'pending',
  createdBy: str(row.created_by), reviewedBy: str(row.reviewed_by), uses: Number(row.uses) || 0, helpful: Number(row.helpful) || 0,
  createdAt: iso(row.created_at), updatedAt: iso(row.updated_at),
});
const toAction = (row: Row): AiAction => ({
  id: str(row.id), username: str(row.username), conversationId: str(row.conversation_id), kind: str(row.kind), payload: json(row.payload),
  status: (['done', 'cancelled', 'failed'].includes(str(row.status)) ? str(row.status) : 'pending') as AiAction['status'],
  result: row.result && typeof row.result === 'object' ? (row.result as Record<string, unknown>) : null, createdAt: iso(row.created_at),
});
const toBriefing = (row: Row): AiBriefing => ({
  username: str(row.username), day: str(row.day), content: str(row.content), readAt: iso(row.read_at), createdAt: iso(row.created_at),
});

export function createPostgresAiStore(pool: AiQueryablePool): AiStore {
  const one = async <T>(text: string, values: unknown[], map: (row: Row) => T): Promise<T | null> => {
    const { rows } = await pool.query(text, values);
    return rows[0] ? map(rows[0]) : null;
  };
  const many = async <T>(text: string, values: unknown[], map: (row: Row) => T): Promise<T[]> => (await pool.query(text, values)).rows.map(map);

  return {
    listConnections: () => many('SELECT * FROM ai_connections ORDER BY sort_order, name', [], toConnection),
    async saveConnection(connection, actor) {
      await pool.query(
        'INSERT INTO ai_connections (id, name, base_url, model, api_key_sealed, sort_order, enabled, updated_by) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ' +
          'ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, base_url = EXCLUDED.base_url, model = EXCLUDED.model, api_key_sealed = EXCLUDED.api_key_sealed, ' +
          'sort_order = EXCLUDED.sort_order, enabled = EXCLUDED.enabled, updated_by = EXCLUDED.updated_by, updated_at = now()',
        [connection.id, connection.name, connection.baseUrl, connection.model, connection.apiKeySealed, connection.sortOrder, connection.enabled, actor],
      );
    },
    async deleteConnection(id) {
      await pool.query('DELETE FROM ai_connections WHERE id = $1', [id]);
    },
    async readSettings() {
      const { rows } = await pool.query('SELECT settings FROM ai_settings WHERE id = 1');
      return normalizeAiSettings(rows[0]?.settings);
    },
    async writeSettings(settings, actor) {
      await pool.query(
        'INSERT INTO ai_settings (id, settings, updated_by) VALUES (1, $1::jsonb, $2) ' +
          'ON CONFLICT (id) DO UPDATE SET settings = EXCLUDED.settings, updated_by = EXCLUDED.updated_by, updated_at = now()',
        [JSON.stringify(settings), actor],
      );
    },

    async saveConversation(conversation) {
      await pool.query(
        'INSERT INTO ai_conversations (id, username, title, updated_at) VALUES ($1, $2, $3, $4::timestamptz) ' +
          'ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, updated_at = EXCLUDED.updated_at',
        [conversation.id, conversation.username, conversation.title, conversation.updatedAt],
      );
    },
    readConversation: (id) => one('SELECT * FROM ai_conversations WHERE id = $1', [id], toConversation),
    listConversations: (username, limit) =>
      many('SELECT * FROM ai_conversations WHERE username = $1 ORDER BY updated_at DESC LIMIT $2', [username, limit], toConversation),
    async addMessage(message) {
      await pool.query(
        'INSERT INTO ai_messages (id, conversation_id, username, role, content, payload, helpful, created_at) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8::timestamptz)',
        [message.id, message.conversationId, message.username, message.role, message.content, JSON.stringify(message.payload), message.helpful, message.createdAt],
      );
    },
    async listMessages(conversationId, limit) {
      const rows = await many(
        'SELECT * FROM ai_messages WHERE conversation_id = $1 ORDER BY created_at DESC, id DESC LIMIT $2',
        [conversationId, limit],
        toMessage,
      );
      return rows.reverse();
    },
    async setMessageHelpful(id, username, helpful) {
      const { rows } = await pool.query(
        'UPDATE ai_messages AS target SET helpful = $3 FROM (' +
          "SELECT id, helpful AS previous_helpful FROM ai_messages WHERE id = $1 AND username = $2 AND role = 'assistant' FOR UPDATE" +
          ') AS prev WHERE target.id = prev.id RETURNING target.*, prev.previous_helpful',
        [id, username, helpful],
      );
      if (!rows[0]) return null;
      const previous = rows[0].previous_helpful;
      return { message: toMessage(rows[0]), previousHelpful: typeof previous === 'boolean' ? previous : null };
    },
    async searchMessages(username, query, limit) {
      const needle = query.trim();
      if (!needle) return [];
      return many(
        'SELECT * FROM ai_messages WHERE username = $1 AND content ILIKE $2 ORDER BY created_at DESC LIMIT $3',
        [username, `%${needle.replace(/[\\%_]/g, (char) => `\\${char}`)}%`, limit],
        toMessage,
      );
    },
    async countQuestionsSince(username, sinceIso) {
      const { rows } = await pool.query(
        "SELECT COUNT(*)::int AS n FROM ai_messages WHERE username = $1 AND role = 'user' AND created_at >= $2::timestamptz",
        [username, sinceIso],
      );
      return Number(rows[0]?.n) || 0;
    },

    listLearnings: () => many('SELECT * FROM ai_learnings ORDER BY created_at DESC', [], toLearning),
    async saveLearning(learning) {
      await pool.query(
        'INSERT INTO ai_learnings (id, kind, title, body, status, created_by, reviewed_by, uses, helpful, created_at, updated_at) ' +
          'VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::timestamptz, $11::timestamptz) ' +
          'ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, body = EXCLUDED.body, status = EXCLUDED.status, reviewed_by = EXCLUDED.reviewed_by, updated_at = EXCLUDED.updated_at',
        [learning.id, learning.kind, learning.title, learning.body, learning.status, learning.createdBy, learning.reviewedBy, learning.uses, learning.helpful, learning.createdAt, learning.updatedAt],
      );
    },
    async deleteLearning(id) {
      await pool.query('DELETE FROM ai_learnings WHERE id = $1', [id]);
    },
    async bumpLearning(id, field, delta = 1) {
      await pool.query(
        field === 'uses'
          ? 'UPDATE ai_learnings SET uses = GREATEST(0, uses + $2) WHERE id = $1'
          : 'UPDATE ai_learnings SET helpful = GREATEST(0, helpful + $2) WHERE id = $1',
        [id, delta],
      );
    },

    async saveAction(action) {
      await pool.query(
        'INSERT INTO ai_actions (id, username, conversation_id, kind, payload, status, result, created_at) VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7::jsonb, $8::timestamptz) ' +
          'ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, result = EXCLUDED.result, updated_at = now()',
        [action.id, action.username, action.conversationId, action.kind, JSON.stringify(action.payload), action.status, action.result ? JSON.stringify(action.result) : null, action.createdAt],
      );
    },
    readAction: (id) => one('SELECT * FROM ai_actions WHERE id = $1', [id], toAction),
    async claimAction(id, username, intent) {
      const pending = "id = $1 AND username = $2 AND status = 'pending' AND COALESCE(result->>'claimed', '') <> 'true'";
      if (intent === 'cancel') {
        return one(`UPDATE ai_actions SET status = 'cancelled', updated_at = now() WHERE ${pending} RETURNING *`, [id, username], toAction);
      }
      return one(`UPDATE ai_actions SET result = '{"claimed":true}'::jsonb, updated_at = now() WHERE ${pending} RETURNING *`, [id, username], toAction);
    },

    async addUsage(usage) {
      await pool.query(
        'INSERT INTO ai_usage (username, connection_name, kind, prompt_tokens, completion_tokens) VALUES ($1, $2, $3, $4, $5)',
        [usage.username, usage.connectionName, usage.kind, usage.promptTokens, usage.completionTokens],
      );
    },
    async tokensSince(sinceIso) {
      const { rows } = await pool.query(
        'SELECT COALESCE(SUM(prompt_tokens + completion_tokens), 0)::bigint AS n FROM ai_usage WHERE created_at >= $1::timestamptz',
        [sinceIso],
      );
      return Number(rows[0]?.n) || 0;
    },
    usageByUser: (sinceIso) =>
      many(
        "SELECT username, COUNT(*) FILTER (WHERE kind = 'chat')::int AS questions, COALESCE(SUM(prompt_tokens + completion_tokens), 0)::bigint AS tokens " +
          'FROM ai_usage WHERE created_at >= $1::timestamptz GROUP BY username ORDER BY tokens DESC',
        [sinceIso],
        (row) => ({ username: str(row.username), questions: Number(row.questions) || 0, tokens: Number(row.tokens) || 0 }),
      ),

    readBriefing: (username, day) =>
      one('SELECT username, day::text AS day, content, read_at, created_at FROM ai_briefings WHERE username = $1 AND day = $2::date', [username, day], toBriefing),
    async saveBriefing(briefing) {
      await pool.query(
        'INSERT INTO ai_briefings (username, day, content, created_at) VALUES ($1, $2::date, $3, $4::timestamptz) ' +
          'ON CONFLICT (username, day) DO UPDATE SET content = EXCLUDED.content, read_at = NULL, created_at = EXCLUDED.created_at',
        [briefing.username, briefing.day, briefing.content, briefing.createdAt],
      );
    },
    async markBriefingRead(username, day, readAt) {
      await pool.query('UPDATE ai_briefings SET read_at = $3::timestamptz WHERE username = $1 AND day = $2::date AND read_at IS NULL', [username, day, readAt]);
    },
  };
}
