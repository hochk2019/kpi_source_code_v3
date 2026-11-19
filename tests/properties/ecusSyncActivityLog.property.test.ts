import { describe, it } from 'vitest';
import fc from 'fast-check';
import { createSyncActivityLogEntry, type SyncActivityLogEntry } from '../../server-v4/src/modules/declarations/ecusSyncActivityLog';

// Feature: ecus-sync-redesign, Property 5: Commit Activity Log Invariant
// Validates: Requirements 5.6

const outcomeArb = fc.constantFrom('success', 'error', 'cancelled');
const operationArb = fc.constantFrom('preview', 'commit');

describe('Property 5: Commit Activity Log Invariant', () => {
  it('creates log entries with valid ISO timestamps', () => {
    fc.assert(
      fc.property(
        operationArb,
        outcomeArb,
        fc.integer({ min: 0, max: 10000 }),
        fc.integer({ min: 0, max: 600000 }),
        (operation, outcome, rowCount, durationMs) => {
          const entry = createSyncActivityLogEntry({
            operation,
            outcome,
            rowCount,
            durationMs,
          });
          const parsedDate = new Date(entry.timestamp);
          return !isNaN(parsedDate.getTime());
        }
      ),
      { numRuns: 100 }
    );
  });

  it('preserves rowCount accurately', () => {
    fc.assert(
      fc.property(
        operationArb,
        outcomeArb,
        fc.integer({ min: 0, max: 10000 }),
        fc.integer({ min: 0, max: 600000 }),
        (operation, outcome, rowCount, durationMs) => {
          const entry = createSyncActivityLogEntry({
            operation,
            outcome,
            rowCount,
            durationMs,
          });
          return entry.rowCount === rowCount;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('ensures durationMs is non-negative', () => {
    fc.assert(
      fc.property(
        operationArb,
        outcomeArb,
        fc.integer({ min: 0, max: 10000 }),
        fc.integer({ min: -1000, max: 600000 }),
        (operation, outcome, rowCount, durationMs) => {
          const entry = createSyncActivityLogEntry({
            operation,
            outcome,
            rowCount,
            durationMs,
          });
          return entry.durationMs >= 0;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('matches outcome with logged outcome', () => {
    fc.assert(
      fc.property(
        operationArb,
        outcomeArb,
        fc.integer({ min: 0, max: 10000 }),
        fc.integer({ min: 0, max: 600000 }),
        (operation, outcome, rowCount, durationMs) => {
          const entry = createSyncActivityLogEntry({
            operation,
            outcome,
            rowCount,
            durationMs,
          });
          return entry.outcome === outcome;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('includes jobId when provided', () => {
    fc.assert(
      fc.property(
        operationArb,
        outcomeArb,
        fc.integer({ min: 0, max: 10000 }),
        fc.integer({ min: 0, max: 600000 }),
        fc.uuid(),
        (operation, outcome, rowCount, durationMs, jobId) => {
          const entry = createSyncActivityLogEntry({
            operation,
            outcome,
            rowCount,
            durationMs,
            jobId,
          });
          return entry.jobId === jobId;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('includes errorMessage when provided for error outcomes', () => {
    fc.assert(
      fc.property(
        operationArb,
        fc.integer({ min: 0, max: 10000 }),
        fc.integer({ min: 0, max: 600000 }),
        fc.string({ minLength: 10, maxLength: 200 }),
        (operation, rowCount, durationMs, errorMessage) => {
          const entry = createSyncActivityLogEntry({
            operation,
            outcome: 'error',
            rowCount,
            durationMs,
            errorMessage,
          });
          return entry.errorMessage === errorMessage;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('timestamp is within reasonable time window (±5 seconds of now)', () => {
    fc.assert(
      fc.property(
        operationArb,
        outcomeArb,
        fc.integer({ min: 0, max: 10000 }),
        fc.integer({ min: 0, max: 600000 }),
        (operation, outcome, rowCount, durationMs) => {
          const before = Date.now();
          const entry = createSyncActivityLogEntry({
            operation,
            outcome,
            rowCount,
            durationMs,
          });
          const after = Date.now();
          const entryTime = new Date(entry.timestamp).getTime();
          return entryTime >= before - 5000 && entryTime <= after + 5000;
        }
      ),
      { numRuns: 100 }
    );
  });
});
