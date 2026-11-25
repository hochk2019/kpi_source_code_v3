import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { firstZodIssueMessage } from '../../server-v4/src/http/zodErrorMessage.ts';

const FALLBACK = 'Dữ liệu chưa hợp lệ.';

function zodErrorOf(schema, input) {
  const result = schema.safeParse(input);
  if (result.success) throw new Error('Expected schema to fail');
  return result.error;
}

describe('firstZodIssueMessage', () => {
  it('trả câu tiếng Việt do schema đặt', () => {
    const error = zodErrorOf(z.object({ name: z.string().min(1, 'Tên bộ quy tắc KPI không được để trống.') }), { name: '' });
    expect(firstZodIssueMessage(error, FALLBACK)).toBe('Tên bộ quy tắc KPI không được để trống.');
  });

  it('câu mặc định tiếng Anh của zod → fallback', () => {
    const error = zodErrorOf(z.object({ a: z.string() }), {});
    expect(firstZodIssueMessage(error, FALLBACK)).toBe(FALLBACK);
  });

  it.each([
    ['Error thường', new Error('x')],
    ['null', null],
  ])('%s → fallback', (_label, input) => {
    expect(firstZodIssueMessage(input, FALLBACK)).toBe(FALLBACK);
  });
});
