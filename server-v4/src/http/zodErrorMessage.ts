import { ZodError } from 'zod';

// Câu do schema đặt luôn là tiếng Việt có dấu; câu mặc định của zod là tiếng Anh.
const VIETNAMESE_DIACRITIC = /[À-ỹĐđ]/u;

/** Câu lỗi đầu tiên của zod nếu là câu tiếng Việt do schema đặt; ngược lại trả `fallback`. */
export function firstZodIssueMessage(error: unknown, fallback: string): string {
  if (!(error instanceof ZodError)) return fallback;
  const message = error.issues[0]?.message;
  return typeof message === 'string' && VIETNAMESE_DIACRITIC.test(message) ? message : fallback;
}
