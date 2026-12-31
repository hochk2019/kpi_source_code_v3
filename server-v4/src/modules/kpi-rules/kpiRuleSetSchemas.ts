import { z } from 'zod';

// Khung ngoài của bộ quy tắc KPI. Nội dung `groups`, `license`, `bonuses` và mọi trường lạ được giữ
// nguyên văn (KT-03): giao diện dùng bậc điểm dạng {from, to, add}, máy chủ không chuẩn hóa lại.
export const ruleSetPayloadSchema = z
  .object({
    id: z.string().trim().min(1, 'Thiếu mã bộ quy tắc.').max(120),
    name: z.string().trim().min(1, 'Tên bộ quy tắc KPI không được để trống.').max(200),
    description: z.string().max(2000).optional(),
    applyFrom: z
      .string()
      .trim()
      .regex(/^(\d{4}-\d{2}-\d{2})?$/, 'Ngày áp dụng phải theo dạng yyyy-mm-dd.')
      .optional(),
    updatedAt: z.string().optional(),
    version: z.coerce.number().int().min(0).optional(),
    groups: z.record(z.string(), z.object({}).passthrough()),
    license: z.object({}).passthrough(),
    bonuses: z.object({}).passthrough(),
  })
  .passthrough();

const confirmation = {
  confirmLicenseHistory: z.boolean().optional(),
  historyToken: z.string().max(128).optional(),
};

export const createRuleSetBodySchema = z.object({
  ...confirmation,
  ruleSet: ruleSetPayloadSchema,
  setAsDefault: z.boolean().optional(),
  effectiveFrom: z.string().trim().max(30).optional(),
});

export const saveRuleSetBodySchema = z.object({
  ...confirmation,
  ruleSet: ruleSetPayloadSchema,
  expectedVersion: z.coerce.number().int().min(0).optional(),
  setAsDefault: z.boolean().optional(),
  action: z.enum(['save', 'import', 'restore']).default('save'),
  restoredFromVersion: z.coerce.number().int().min(0).optional(),
  effectiveFrom: z.string().trim().max(30).optional(),
});

export const restoreCollectionBodySchema = z.object({
  ...confirmation,
  collection: z.object({
    version: z.coerce.number().optional(),
    activeId: z.string().trim().min(1, 'File sao lưu thiếu bộ quy tắc mặc định.'),
    sets: z.array(ruleSetPayloadSchema).min(1, 'File sao lưu không có bộ quy tắc nào.').max(50),
  }),
  effectiveFrom: z.string().trim().max(30).optional(),
});

export const ruleHistoryQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(20),
  ruleId: z.string().trim().max(120).optional(),
});
