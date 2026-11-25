/**
 * Property 2: Preservation - Chuẩn hóa cấu hình cột của máy chủ trùng với client;
 * người không phải admin luôn ẩn cột nhạy cảm.
 * **Validates: Requirements 2.31, 3.14**
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';

import { createImportColumnConfigStore } from '@/lib/importColumnConfig.js';
import { IMPORT_COLUMN_IDS, IMPORT_CONFIG_COLUMN_IDS } from '../../packages/domain/src/importColumnIds.js';
import {
  MAX_IMPORT_COLUMN_WIDTH,
  applySensitiveColumnDefaults,
  normalizeImportColumns,
} from '../../server-v4/src/modules/ui-preferences/uiPreferencesService.ts';

const PBT = { numRuns: 100 };
const UNKNOWN_IDS = ['xyz', 'agency2', 'la', 'History'];

// hidden = tập con ngẫu nhiên của mã cột hợp lệ + 0–3 mã lạ + vài mã trùng, trộn thứ tự.
const hiddenArb = fc
  .tuple(
    fc.subarray([...IMPORT_CONFIG_COLUMN_IDS]),
    fc.array(fc.constantFrom(...UNKNOWN_IDS), { maxLength: 3 }),
    fc.array(fc.constantFrom(...IMPORT_CONFIG_COLUMN_IDS), { maxLength: 2 }),
  )
  .chain(([subset, unknown, dups]) => {
    const all = [...subset, ...unknown, ...dups];
    return fc.shuffledSubarray(all, { minLength: all.length, maxLength: all.length });
  });

const widthValueArb = fc.oneof(
  fc.integer({ min: -100, max: 5000 }),
  fc.double({ min: -100, max: 5000, noNaN: true }),
);
const widthsArb = fc.dictionary(fc.constantFrom(...IMPORT_CONFIG_COLUMN_IDS, ...UNKNOWN_IDS), widthValueArb, { maxKeys: 8 });

function clientNormalize(hidden, widths) {
  const store = createImportColumnConfigStore({
    readUILayoutConfig: () => ({ importData: { columns: { hidden, version: 2, widths } } }),
  });
  return store.getImportColumnConfig();
}

describe('uiPreferences normalization parity (property)', () => {
  it('Property A: admin — máy chủ chuẩn hóa giống client khi còn ít nhất một cột dữ liệu', () => {
    fc.assert(
      fc.property(hiddenArb, widthsArb, (hidden, widths) => {
        fc.pre(!IMPORT_COLUMN_IDS.every((key) => hidden.includes(key)));
        const server = normalizeImportColumns({ hidden, widths });
        const client = clientNormalize(hidden, widths);

        expect(new Set(server.hidden)).toEqual(new Set(client.hidden));
        expect(server.hidden).toHaveLength(new Set(server.hidden).size);
        expect(server.version).toBe(2);
        expect(Object.keys(server.widths).sort()).toEqual(Object.keys(client.widths).sort());
        for (const [key, clientWidth] of Object.entries(client.widths)) {
          if (clientWidth <= MAX_IMPORT_COLUMN_WIDTH) {
            expect(server.widths[key]).toBe(clientWidth);
          } else {
            expect(server.widths[key]).toBe(MAX_IMPORT_COLUMN_WIDTH);
          }
        }
      }),
      PBT,
    );
  });

  it('Property B: không phải admin — luôn ẩn Trạng thái, Lịch sử, Cập nhật', () => {
    fc.assert(
      fc.property(hiddenArb, widthsArb, (hidden, widths) => {
        const result = applySensitiveColumnDefaults(normalizeImportColumns({ hidden, widths }), false);
        expect(result.hidden).toEqual(expect.arrayContaining(['status', 'history', 'update']));
        expect(result.hidden).toHaveLength(new Set(result.hidden).size);
      }),
      PBT,
    );
  });
});
