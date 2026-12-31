import type { AiFetch, GatewayConnection } from './aiGateway.js';

const CLOUDFLARE = /^https:\/\/api\.cloudflare\.com\/client\/v4\/accounts\/[0-9a-f]{32}\/ai\/v1\/?$/i;
type Match = { best: number; score: number; margin: number; tokens: number };

export const supportsGuideSearch = (c: GatewayConnection) => Boolean(c.apiKey.trim()) && CLOUDFLARE.test(c.baseUrl);

// Chuẩn hóa một lần để tích vô hướng là độ tương đồng cosine.
function vectors(data: unknown, size: number) {
  if (!Array.isArray(data) || data.length !== size) return null;
  const result: number[][] = [];
  for (const row of data) {
    const index = row?.index;
    const values: unknown = row?.embedding;
    if (!Number.isInteger(index) || index < 0 || index >= size || result[index]) return null;
    if (!Array.isArray(values) || values.length !== 1024 || !values.every(Number.isFinite)) return null;
    const norm = Math.hypot(...values);
    if (!Number.isFinite(norm) || !norm) return null;
    result[index] = values.map(v => v / norm);
  }
  return result;
}

export function createGuideSearch() {
  // Chỉ lưu chỉ mục của bộ hướng dẫn hiện tại. Không lưu khóa, câu hỏi hay vector câu hỏi.
  let cache: { id: string; documents: number[][] } | undefined;
  let cooldown: { endpoint: string; until: number } | undefined;
  return async function search(
    question: string, documents: readonly string[], connections: readonly GatewayConnection[], fetchImpl: AiFetch = fetch,
  ): Promise<Match | null> {
    const connection = connections.find(supportsGuideSearch);
    if (!connection || !documents.length || !question.trim()) return null;
    const endpoint = connection.baseUrl.replace(/\/$/, '') + '/embeddings';
    if (cooldown?.endpoint === endpoint && Date.now() < cooldown.until) return null;
    const id = JSON.stringify([endpoint, documents]);
    const saved = cache?.id === id ? cache.documents : undefined;
    const input = saved ? [question] : [question, ...documents];
    try {
      const response = await fetchImpl(endpoint, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + connection.apiKey },
        body: JSON.stringify({ model: '@cf/baai/bge-m3', input }),
      });
      if (response.status === 429) cooldown = { endpoint, until: Date.now() + 60_000 };
      if (!response.ok) return null;
      const body = await response.json() as { data?: unknown; usage?: { prompt_tokens?: number; total_tokens?: number } } | null;
      const batch = vectors(body?.data, input.length);
      if (!batch) return null;
      const query = batch[0];
      const index = saved ?? batch.slice(1);
      if (!saved) cache = { id, documents: index };
      const scores = index.map((vector, i) => ({
        i, value: vector.reduce((sum, v, j) => sum + v * query[j], 0),
      })).sort((a, b) => b.value - a.value);
      const { i: best, value: score } = scores[0];
      const reported = body?.usage?.prompt_tokens ?? body?.usage?.total_tokens;
      // Một số phản hồi Workers AI không kèm số token. Dùng số byte UTF-8 để dự trù giới hạn.
      const tokens = typeof reported === 'number' && Number.isSafeInteger(reported) && reported >= 0
        ? Math.max(1, reported) : input.reduce((n, text) => n + Buffer.byteLength(text), 0);
      return { best, score, margin: score - (scores[1]?.value ?? 0), tokens };
    } catch {
      return null;
    }
  };
}
