import { describe, it } from 'vitest';
import fc from 'fast-check';
import { clampTimeout } from '@/lib/ecusTimeoutUtils';

// Feature: ecus-sync-redesign, Property 2: Timeout Clamping Invariant
// Validates: Requirements 2.6

describe('Property 2: Timeout Clamping Invariant', () => {
  it('always returns a value in [10, 600] for any numeric input', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -1e6, max: 1e6, noNaN: true }),
        (input) => {
          const result = clampTimeout(input);
          return result >= 10 && result <= 600;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('handles edge cases: NaN, Infinity, -Infinity', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(NaN, Infinity, -Infinity),
        (input) => {
          const result = clampTimeout(input);
          // clampTimeout should handle these gracefully
          return result >= 10 && result <= 600;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('handles negative values by clamping to min', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -1e6, max: 9.99 }),
        (input) => {
          const result = clampTimeout(input);
          return result === 10;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('handles values above max by clamping to 600', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 600.01, max: 1e6 }),
        (input) => {
          const result = clampTimeout(input);
          return result === 600;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('returns integer values for all inputs', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -1e6, max: 1e6, noNaN: true }),
        (input) => {
          const result = clampTimeout(input);
          return Number.isInteger(result);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('is idempotent — clamping twice yields same result', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -1e6, max: 1e6, noNaN: true }),
        (input) => {
          const result1 = clampTimeout(input);
          const result2 = clampTimeout(result1);
          return result1 === result2;
        }
      ),
      { numRuns: 100 }
    );
  });
});
