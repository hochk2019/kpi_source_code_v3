import { describe, it } from 'vitest';
import fc from 'fast-check';
import { requestTimeoutToMs, normalizeRequestTimeout } from '../../server-v4/src/modules/declarations/ecusSyncConfig';

// Feature: ecus-sync-redesign, Property 6: Timeout Unit Conversion (Seconds → Milliseconds)
// Validates: Requirements 6.4, 6.5

describe('Property 6: Timeout Unit Conversion', () => {
  it('converts seconds to milliseconds correctly for all valid values', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 10, max: 600 }),
        (seconds) => {
          const result = requestTimeoutToMs(seconds);
          return result === seconds * 1000;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('uses default 120000ms when timeout is undefined', () => {
    fc.assert(
      fc.property(fc.constant(undefined), (timeout) => {
        const result = requestTimeoutToMs(timeout);
        return result === 120000;
      }),
      { numRuns: 100 }
    );
  });

  it('uses default 120000ms when timeout is null', () => {
    fc.assert(
      fc.property(fc.constant(null), (timeout) => {
        const result = requestTimeoutToMs(timeout);
        return result === 120000;
      }),
      { numRuns: 100 }
    );
  });

  it('normalizeRequestTimeout clamps values to [10, 600]', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -1000, max: 2000 }),
        (input) => {
          const result = normalizeRequestTimeout(input);
          return result >= 10 && result <= 600;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('normalizeRequestTimeout returns 120 for undefined/NaN, 10 for null/0', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(undefined, NaN),
        (input) => {
          const result = normalizeRequestTimeout(input);
          return result === 120;
        }
      ),
      { numRuns: 100 }
    );

    fc.assert(
      fc.property(
        fc.constantFrom(null, 0),
        (input) => {
          const result = normalizeRequestTimeout(input);
          // null → Number(null) = 0 → clamps to MIN (10), not DEFAULT (120)
          return result === 10;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('round-trip: normalize then convert yields expected ms', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -100, max: 1000 }),
        (input) => {
          const normalized = normalizeRequestTimeout(input);
          const ms = requestTimeoutToMs(normalized);
          return ms >= 10000 && ms <= 600000;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('converting boundary values: 10s → 10000ms, 600s → 600000ms', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(10, 600),
        (seconds) => {
          const result = requestTimeoutToMs(seconds);
          return result === seconds * 1000;
        }
      ),
      { numRuns: 100 }
    );
  });
});
