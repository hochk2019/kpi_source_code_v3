// Cổng gọi AI (spec ai-assistant T1/T2). Một chuẩn duy nhất: API kiểu OpenAI (/chat/completions có gọi
// công cụ). OpenAI, Gemini, OpenRouter, DeepSeek, GLM, Kimi, Qwen, MiniMax, 9router… đều theo chuẩn này,
// nên đổi nhà cung cấp chỉ là đổi địa chỉ, khoá và tên mô hình. Thử lần lượt các kết nối theo thứ tự;
// kết nối nào lỗi thì chuyển sang kết nối kế tiếp. Dùng fetch có sẵn của Node, không thêm thư viện.

export type ChatToolCall = { id: string; type: 'function'; function: { name: string; arguments: string } };

export type ChatMessage = {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: ChatToolCall[];
  tool_call_id?: string;
};

export type ChatTool = {
  type: 'function';
  function: { name: string; description: string; parameters: Record<string, unknown> };
};

export type GatewayConnection = { name: string; baseUrl: string; model: string; apiKey: string };
export type GatewayAttempt = { name: string; reason: string };

export type GatewayResult = {
  message: ChatMessage;
  usage: { promptTokens: number; completionTokens: number };
  connectionName: string;
  /** Các kết nối đã thử và lỗi trước khi có kết nối trả lời được. */
  attempts: GatewayAttempt[];
};

export type AiFetch = (url: string, init?: RequestInit) => Promise<Response>;

// Giới hạn token trả lời: không gửi max_tokens thì OpenRouter tính theo mức tối đa của mô hình
// (vd 131.072) và từ chối khi tài khoản chỉ đủ trả cho vài chục nghìn token (lỗi 402).
const MAX_OUTPUT_TOKENS = 4096;

export class AiGatewayError extends Error {
  constructor(
    message: string,
    readonly attempts: GatewayAttempt[] = [],
  ) {
    super(message);
    this.name = 'AiGatewayError';
  }
}

function endpoint(baseUrl: string, path: string): string {
  return `${baseUrl.trim().replace(/\/+$/, '')}${path}`;
}

function headers(connection: GatewayConnection): Record<string, string> {
  const base: Record<string, string> = { 'Content-Type': 'application/json' };
  if (connection.apiKey) base.Authorization = `Bearer ${connection.apiKey}`;
  return base;
}

function describeStatus(status: number): string {
  if (status === 401 || status === 403) return `khoá API không đúng hoặc đã hết hạn (mã ${status})`;
  if (status === 402 || status === 429) return `hết lượt dùng hoặc hết tiền (mã ${status})`;
  if (status === 404) return 'sai địa chỉ hoặc sai tên mô hình (mã 404)';
  if (status === 400 || status === 422) return `bên cung cấp không nhận yêu cầu, thường do mô hình không hỗ trợ gọi công cụ (mã ${status})`;
  if (status >= 500) return `bên cung cấp đang lỗi (mã ${status})`;
  return `lỗi không rõ (mã ${status})`;
}

function readAssistantMessage(body: unknown): ChatMessage | null {
  const choice = (body as { choices?: Array<{ message?: Record<string, unknown> }> } | null)?.choices?.[0]?.message;
  if (!choice || typeof choice !== 'object') return null;
  const toolCalls = Array.isArray(choice.tool_calls)
    ? (choice.tool_calls as ChatToolCall[]).filter((call) => call && typeof call.function?.name === 'string')
    : [];
  const content = typeof choice.content === 'string' ? choice.content : null;
  if (content === null && toolCalls.length === 0) return null;
  return {
    role: 'assistant',
    content,
    ...(toolCalls.length
      ? {
          tool_calls: toolCalls.map((call, index) => ({
            id: typeof call.id === 'string' && call.id ? call.id : `call_${index}`,
            type: 'function' as const,
            function: { name: call.function.name, arguments: typeof call.function.arguments === 'string' ? call.function.arguments : '{}' },
          })),
        }
      : {}),
  };
}

export async function completeChat(input: {
  connections: readonly GatewayConnection[];
  messages: readonly ChatMessage[];
  tools?: readonly ChatTool[];
  fetchImpl?: AiFetch;
  timeoutMs?: number;
}): Promise<GatewayResult> {
  const fetchImpl = input.fetchImpl ?? (fetch as AiFetch);
  if (input.connections.length === 0) {
    throw new AiGatewayError('Chưa có kết nối AI nào đang bật.');
  }
  const attempts: GatewayAttempt[] = [];
  for (const connection of input.connections) {
    // Workers AI yêu cầu content là chuỗi, kể cả khi assistant chỉ gọi công cụ.
    const workersAi = /^https:\/\/api\.cloudflare\.com\/client\/v4\/accounts\/[^/]+\/ai\/v1\/*$/i.test(connection.baseUrl.trim());
    const messages = workersAi
      ? input.messages.map((message) => message.role === 'assistant' && message.content === null ? { ...message, content: '' } : message)
      : input.messages;
    let response: Response;
    try {
      response = await fetchImpl(endpoint(connection.baseUrl, '/chat/completions'), {
        method: 'POST',
        headers: headers(connection),
        body: JSON.stringify({
          model: connection.model,
          messages,
          ...(input.tools?.length ? { tools: input.tools, tool_choice: 'auto' } : {}),
          temperature: 0.2,
          max_tokens: MAX_OUTPUT_TOKENS,
        }),
        signal: AbortSignal.timeout(input.timeoutMs ?? 90_000),
      });
    } catch (error) {
      const timedOut = (error as Error)?.name === 'TimeoutError';
      attempts.push({ name: connection.name, reason: timedOut ? 'quá lâu không trả lời' : 'không kết nối được tới địa chỉ này' });
      continue;
    }
    if (!response.ok) {
      attempts.push({ name: connection.name, reason: describeStatus(response.status) });
      continue;
    }
    const body = (await response.json().catch(() => null)) as { usage?: Record<string, unknown> } | null;
    const message = readAssistantMessage(body);
    if (!message) {
      attempts.push({ name: connection.name, reason: 'trả lời không đúng dạng API kiểu OpenAI' });
      continue;
    }
    return {
      message,
      usage: {
        promptTokens: Number(body?.usage?.prompt_tokens) || 0,
        completionTokens: Number(body?.usage?.completion_tokens) || 0,
      },
      connectionName: connection.name,
      attempts,
    };
  }
  throw new AiGatewayError(
    `Không kết nối AI nào trả lời được. ${attempts.map((item) => `${item.name}: ${item.reason}.`).join(' ')}`,
    attempts,
  );
}

/** Danh sách tên mô hình của một kết nối (GET /models) để quản trị viên chọn thay vì gõ tay. */
export async function listModels(connection: GatewayConnection, fetchImpl: AiFetch = fetch as AiFetch): Promise<string[]> {
  let response: Response;
  try {
    response = await fetchImpl(endpoint(connection.baseUrl, '/models'), {
      method: 'GET',
      headers: headers(connection),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new AiGatewayError('Không kết nối được tới địa chỉ này.');
  }
  if (!response.ok) {
    throw new AiGatewayError(`Không lấy được danh sách mô hình: ${describeStatus(response.status)}.`);
  }
  const body = (await response.json().catch(() => null)) as { data?: Array<{ id?: unknown }> } | null;
  const ids = (Array.isArray(body?.data) ? body.data : [])
    .map((item) => (typeof item?.id === 'string' ? item.id : ''))
    .filter(Boolean);
  return [...new Set(ids)].sort((a, b) => a.localeCompare(b));
}
