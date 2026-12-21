import { describe, expect, it, vi } from 'vitest';

import { AiGatewayError, completeChat, listModels } from '../../server-v4/src/modules/ai-assistant/aiGateway.ts';

// spec ai-assistant T1/T2: một chuẩn kết nối kiểu OpenAI, nhiều kết nối xếp thứ tự, tự chuyển khi lỗi.
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
const fail = (status: number, text = 'x') => new Response(text, { status });
const reply = (content: string) => ({ choices: [{ message: { role: 'assistant', content } }], usage: { prompt_tokens: 11, completion_tokens: 7 } });
const A = { name: 'Chính', baseUrl: 'https://a.test/v1/', model: 'm-a', apiKey: 'key-a' };
const B = { name: 'Dự phòng', baseUrl: 'http://b.test/v1', model: 'm-b', apiKey: '' };
const MESSAGES = [{ role: 'user' as const, content: 'xin chào' }];

describe('completeChat', () => {
  it('gọi đúng địa chỉ /chat/completions, gửi khoá, mô hình, công cụ; trả tin nhắn và lượt dùng', async () => {
    const fetchImpl = vi.fn(async () => ok(reply('chào')));
    const tools = [{ type: 'function' as const, function: { name: 't', description: 'd', parameters: { type: 'object', properties: {} } } }];
    const result = await completeChat({ connections: [A], messages: MESSAGES, tools, fetchImpl });
    expect(result).toMatchObject({ connectionName: 'Chính', message: { role: 'assistant', content: 'chào' }, usage: { promptTokens: 11, completionTokens: 7 } });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://a.test/v1/chat/completions');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer key-a');
    expect(JSON.parse(String(init.body))).toMatchObject({ model: 'm-a', messages: MESSAGES, tools, tool_choice: 'auto', max_tokens: 4096 });
  });

  it('kết nối đầu lỗi thì tự chuyển sang kết nối sau; kết nối không khoá thì không gửi Authorization', async () => {
    const fetchImpl = vi.fn(async (url: string) => (url.startsWith('https://a.test') ? fail(429) : ok(reply('từ B'))));
    const result = await completeChat({ connections: [A, B], messages: MESSAGES, fetchImpl: fetchImpl as never });
    expect(result.connectionName).toBe('Dự phòng');
    expect(result.attempts).toEqual([{ name: 'Chính', reason: 'hết lượt dùng hoặc hết tiền (mã 429)' }]);
    const init = fetchImpl.mock.calls[1][1 as never] as RequestInit;
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
    expect(JSON.parse(String(init.body)).tools).toBeUndefined();
  });

  it('mọi kết nối đều lỗi: ném lỗi tiếng Việt kể từng lý do', async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.startsWith('https://a.test')) return fail(401);
      throw new Error('ECONNREFUSED');
    });
    const error = await completeChat({ connections: [A, B], messages: MESSAGES, fetchImpl: fetchImpl as never }).catch((e) => e);
    expect(error).toBeInstanceOf(AiGatewayError);
    expect(error.attempts).toEqual([
      { name: 'Chính', reason: 'khoá API không đúng hoặc đã hết hạn (mã 401)' },
      { name: 'Dự phòng', reason: 'không kết nối được tới địa chỉ này' },
    ]);
    expect(error.message).toBe('Không kết nối AI nào trả lời được. Chính: khoá API không đúng hoặc đã hết hạn (mã 401). Dự phòng: không kết nối được tới địa chỉ này.');
  });

  it('trả lời không đúng dạng (thiếu choices) cũng tính là lỗi và chuyển tiếp', async () => {
    const fetchImpl = vi.fn(async (url: string) => (url.startsWith('https://a.test') ? ok({ error: 'x' }) : ok(reply('ổn'))));
    const result = await completeChat({ connections: [A, B], messages: MESSAGES, fetchImpl: fetchImpl as never });
    expect(result.connectionName).toBe('Dự phòng');
    expect(result.attempts[0].reason).toBe('trả lời không đúng dạng API kiểu OpenAI');
  });

  it('không có kết nối nào: lỗi rõ ràng', async () => {
    await expect(completeChat({ connections: [], messages: MESSAGES })).rejects.toThrow('Chưa có kết nối AI nào đang bật.');
  });
});

describe('listModels', () => {
  it('đọc /models và trả tên mô hình đã sắp xếp', async () => {
    const fetchImpl = vi.fn(async () => ok({ data: [{ id: 'z-model' }, { id: 'a-model' }, { name: 'x' }] }));
    expect(await listModels(A, fetchImpl as never)).toEqual(['a-model', 'z-model']);
    expect(fetchImpl.mock.calls[0][0 as never]).toBe('https://a.test/v1/models');
  });
});
