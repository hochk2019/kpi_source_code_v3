import { describe, it } from 'vitest';
import fc from 'fast-check';
import { formatMstBadge } from '@/lib/ecusMstBadge';

// Feature: ecus-sync-redesign, Property 1: MST Badge Count Correctness
// Validates: Requirements 2.2, 2.3

describe('Property 1: MST Badge Count Correctness', () => {
  it('returns "Tất cả MST" for empty arrays', () => {
    fc.assert(
      fc.property(fc.constant([]), (codes) => {
        const result = formatMstBadge(codes);
        return result === 'Tất cả MST';
      }),
      { numRuns: 100 }
    );
  });

  it('returns "{count} MST" for non-empty arrays', () => {
    fc.assert(
      fc.property(
        fc.array(fc.string(), { minLength: 1, maxLength: 100 }),
        (codes) => {
          const result = formatMstBadge(codes);
          const expectedCount = codes.length;
          return result === `${expectedCount} MST`;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('handles arrays with duplicate tax codes correctly', () => {
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom('0100109106', '0100109107', '0100109108'), {
          minLength: 1,
          maxLength: 50,
        }),
        (codes) => {
          const result = formatMstBadge(codes);
          // formatMstBadge should count all elements, including duplicates
          return result === `${codes.length} MST`;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('is idempotent — calling twice yields same result', () => {
    fc.assert(
      fc.property(fc.array(fc.string()), (codes) => {
        const result1 = formatMstBadge(codes);
        const result2 = formatMstBadge(codes);
        return result1 === result2;
      }),
      { numRuns: 100 }
    );
  });
});
