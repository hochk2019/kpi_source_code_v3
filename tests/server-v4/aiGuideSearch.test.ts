import { describe, expect, it, vi } from 'vitest';
import { createGuideSearch } from '../../server-v4/src/modules/ai-assistant/aiGuideSearch.ts';

const baseUrl = 'https://api.cloudflare.com/client/v4/accounts/' + 'a'.repeat(32) + '/ai/v1';
const cloud = { name: 'Cloudflare', baseUrl, model: 'chat-only', apiKey: 'mock' };
const docs = ['Cách nhập tờ khai', 'Hướng dẫn gán đại lý'];
const vector = (x: number, y: number) => [x, y, ...Array(1022).fill(0)];
const rows = [
  { index: 2, embedding: vector(5, 0) },
  { index: 0, embedding: vector(2, 0) },
  { index: 1, embedding: vector(3, 4) },
];

describe('Tìm hướng dẫn bằng Cloudflare BGE-M3', () => {
  it('so sánh đúng chỉ mục và chỉ gửi câu mới sau khi đã ghi nhớ các hướng dẫn', async () => {
    const search = createGuideSearch();
    const fetchImpl = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({ data: [rows[1]] }))
      .mockResolvedValueOnce(Response.json({ data: rows, usage: { prompt_tokens: 42 } }));
    const question = 'Muốn đổi bên nhận mở tờ thì vào mục nào?';
    const first = await search(question, docs, [{ ...cloud, baseUrl: baseUrl + '/' }], fetchImpl);
    expect(first).toEqual({ best: 1, score: 1, margin: 0.4, tokens: 42 });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(baseUrl + '/embeddings');
    expect(init).toMatchObject({ method: 'POST', redirect: 'error', headers: { Authorization: 'Bearer mock' } });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(String(init?.body))).toEqual({ model: '@cf/baai/bge-m3', input: [question, ...docs] });
    const next = await search('Câu tiếp', [...docs], [cloud], fetchImpl);
    expect(next?.best).toBe(1);
    expect(next?.tokens).toBeGreaterThan(0);
    expect(JSON.parse(String(fetchImpl.mock.calls[1][1]?.body)).input).toEqual(['Câu tiếp']);
  });

  it('chỉ dùng kết nối Cloudflare đúng tài khoản, giao thức và đường dẫn', async () => {
    const search = createGuideSearch();
    const fetchImpl = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({ data: rows }));
    const invalid = [
      baseUrl.replace('https:', 'http:'), baseUrl.replace('cloudflare.com', 'cloudflare.com.invalid'),
      baseUrl.replace('cloudflare.com', 'cloudflare.com@other.test'), baseUrl + '?q=1',
      baseUrl + '/chat/completions', baseUrl.replace('a'.repeat(32), 'invalid'),
    ].map(url => ({ ...cloud, baseUrl: url }));
    invalid.push({ ...cloud, apiKey: ' ' });
    expect(await search('Câu hỏi', docs, invalid, fetchImpl)).toBeNull();
    expect(await search('Câu hỏi', [], [cloud], fetchImpl)).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
    await search('Câu hỏi', docs, [...invalid, cloud, { ...cloud, apiKey: 'next' }], fetchImpl);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][1]?.headers).toMatchObject({ Authorization: 'Bearer mock' });
  });

  it('làm mới chỉ mục khi đổi nội dung, tài khoản hoặc phiên dịch vụ', async () => {
    const search = createGuideSearch();
    const fetchImpl = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({ data: rows }));
    const changed = [docs[0], 'Câu mới'];
    const other = { ...cloud, baseUrl: baseUrl.replace('a'.repeat(32), 'b'.repeat(32)) };
    await search('Một', docs, [cloud], fetchImpl);
    await search('Hai', changed, [cloud], fetchImpl);
    await search('Ba', changed, [other], fetchImpl);
    await createGuideSearch()('Bốn', changed, [other], fetchImpl);
    expect(fetchImpl.mock.calls.map(([, init]) => JSON.parse(String(init?.body)).input)).toEqual([
      ['Một', ...docs], ['Hai', ...changed], ['Ba', ...changed], ['Bốn', ...changed],
    ]);
  });

  it('không dùng dữ liệu hỏng hoặc lưu chỉ mục hỏng khi API trả sai', async () => {
    const search = createGuideSearch();
    for (const bad of [
      [], rows.slice(1), [rows[0], rows[0], rows[1]], [rows[0], rows[1], { ...rows[2], index: 3 }],
      ...[[1, 0], vector(0, 0), vector(NaN, 1), ['1', ...vector(1, 0).slice(1)]]
        .map(embedding => [rows[0], rows[1], { ...rows[2], embedding }]),
    ]) {
      expect(await search('Câu hỏi', docs, [cloud], async () => Response.json({ data: bad }))).toBeNull();
    }
    expect(await search('Câu hỏi', docs, [cloud], async () => new Response('lỗi'))).toBeNull();
    expect(await search('Câu hỏi', docs, [cloud], async () => { throw Error('mất kết nối'); })).toBeNull();
    expect(await search('Câu hỏi', docs, [cloud], async () => Response.json({ data: rows }))).toMatchObject({ best: 1 });
  });

  it('tạm dừng sau lỗi 429 và tự thử lại sau một phút', async () => {
    const search = createGuideSearch();
    const fetchImpl = vi.fn(async () => Response.json({ data: rows }))
      .mockResolvedValueOnce(new Response('', { status: 429 }));
    const now = vi.spyOn(Date, 'now').mockReturnValue(1000);
    try {
      expect(await search('A', docs, [cloud], fetchImpl)).toBeNull();
      expect(await search('B', docs, [cloud], fetchImpl)).toBeNull();
      expect(fetchImpl).toHaveBeenCalledTimes(1);
      now.mockReturnValue(61000);
      expect(await search('C', docs, [cloud], fetchImpl)).toMatchObject({ best: 1 });
      expect(fetchImpl).toHaveBeenCalledTimes(2);
    } finally {
      now.mockRestore();
    }
  });

  it('ghi nhận ít nhất một token khi API báo mức sử dụng bằng 0', async () => {
    const found = await createGuideSearch()('Hỏi', docs, [cloud], async () =>
      Response.json({ data: rows, usage: { total_tokens: 0 } }));
    expect(found?.tokens).toBe(1);
  });
});
