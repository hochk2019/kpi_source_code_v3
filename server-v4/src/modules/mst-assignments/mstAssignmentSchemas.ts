import { z } from 'zod';

// Khung dữ liệu của lô thay đổi gán MST (design C.4). Luật nghiệp vụ (trùng khóa, dòng đã bị người khác sửa,
// ngày kết thúc trước ngày bắt đầu) nằm ở mstAssignmentChanges.ts.
const isoDateOrEmpty = z
  .string()
  .trim()
  .regex(/^(\d{4}-\d{2}-\d{2})?$/, 'Ngày phải theo dạng yyyy-mm-dd.')
  .default('');

export const mstRowSchema = z.object({
  mst: z
    .string()
    .trim()
    .transform((value) => value.replace(/\D/g, ''))
    .refine((value) => value.length >= 1 && value.length <= 20, 'MST không hợp lệ.'),
  company: z.string().trim().max(500).default(''),
  person_import: z.string().trim().max(200).default(''),
  person_export: z.string().trim().max(200).default(''),
  team: z.string().trim().max(200).default(''),
  effective_from: isoDateOrEmpty,
  effective_to: isoDateOrEmpty,
  status: z.string().trim().max(100).default(''),
});

export const mstRowKeySchema = mstRowSchema.pick({ mst: true, effective_from: true, effective_to: true });

export const mstChangeSchema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('create'), row: mstRowSchema }),
  z.object({ op: z.literal('update'), key: mstRowKeySchema, expected: mstRowSchema, row: mstRowSchema }),
  z.object({ op: z.literal('delete'), key: mstRowKeySchema, expected: mstRowSchema }),
]);

export const mstBatchBodySchema = z.object({
  changes: z
    .array(mstChangeSchema)
    .min(1, 'Không có thay đổi để lưu.')
    .max(10000, 'Mỗi lần lưu tối đa 10000 dòng thay đổi.'),
  source: z.enum(['table', 'row', 'import']).default('table'),
  detail: z.string().trim().max(300).optional(),
});

export const mstCompanySyncBodySchema = z.object({
  items: z
    .array(z.object({ mst: mstRowSchema.shape.mst, company: z.string().trim().min(1).max(500) }))
    .min(1)
    .max(10000),
});

export const mstHistoryQuerySchema = z.object({
  mst: z.string().trim().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(500),
});

export const mstDiscoverBodySchema = z.object({
  dryRun: z.boolean().optional().default(false),
});

// Re-apply (design 4.7): 1–500 MST mỗi lần; khoảng ngày tùy chọn, rỗng nghĩa là không lọc.
export const mstReapplyPreviewBodySchema = z.object({
  msts: z
    .array(
      z
        .string()
        .trim()
        .transform((value) => value.replace(/\D/g, ''))
        .refine((value) => value.length >= 1 && value.length <= 20, 'MST không hợp lệ.'),
    )
    .min(1, 'Chọn ít nhất một MST.')
    .max(500, 'Mỗi lần áp dụng lại tối đa 500 MST.'),
  from: isoDateOrEmpty,
  to: isoDateOrEmpty,
  // Người dùng chủ động chọn ghi đè cả tờ khai đã sửa tay nhân viên; mặc định giữ nguyên các tờ đó.
  includeManual: z.boolean().optional().default(false),
});

export const mstReapplyBodySchema = mstReapplyPreviewBodySchema.extend({
  expectedWillChange: z.number().int().min(0),
  expectedChangeFingerprint: z.string().optional(),
});

export type MstRow = z.infer<typeof mstRowSchema>;
export type MstRowKey = z.infer<typeof mstRowKeySchema>;
export type MstChange = z.infer<typeof mstChangeSchema>;
export type MstBatchBody = z.infer<typeof mstBatchBodySchema>;
