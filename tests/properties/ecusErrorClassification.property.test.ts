import { describe, it } from 'vitest';
import fc from 'fast-check';
import { classifyEcusError, type RawError } from '@/lib/ecusErrorClassifier';

// Feature: ecus-sync-redesign, Property 4: Error Classification Completeness and Correctness
// Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5

const errorCodeArb = fc.oneof(
  fc.constantFrom('ETIMEOUT', 'EREQUEST', 'ELOGIN', 'ESOCKET', 'ENOTFOUND', 'ENETUNREACH'),
  fc.string({ minLength: 3, maxLength: 10 })
);

const errorMessageArb = fc.oneof(
  fc.constantFrom(
    'connect ETIMEDOUT',
    'query timeout',
    'request timeout',
    'login failed',
    'socket hang up',
    'network unreachable'
  ),
  fc.string()
);

const sqlErrorNumberArb = fc.option(
  fc.oneof(fc.constant(18456), fc.integer({ min: 1, max: 99999 }))
);

const rawErrorArb: fc.Arbitrary<RawError> = fc.record({
  code: fc.option(errorCodeArb),
  message: fc.option(errorMessageArb),
  name: fc.option(fc.string()),
  number: sqlErrorNumberArb,
  originalError: fc.option(
    fc.record({
      code: fc.option(errorCodeArb),
      message: fc.option(errorMessageArb),
    })
  ),
});

const contextArb = fc.record({
  timeout: fc.integer({ min: 10, max: 600 }),
  server: fc.option(fc.string()),
});

describe('Property 4: Error Classification Completeness and Correctness', () => {
  it('always returns a ClassifiedError with non-empty message', () => {
    fc.assert(
      fc.property(rawErrorArb, contextArb, (error, context) => {
        const result = classifyEcusError(error, context);
        return (
          result.message.length > 0 &&
          typeof result.severity === 'string' &&
          typeof result.category === 'string'
        );
      }),
      { numRuns: 100 }
    );
  });

  it('classifies ETIMEOUT + connect context as connection_timeout', () => {
    fc.assert(
      fc.property(contextArb, (context) => {
        const error: RawError = {
          code: 'ETIMEOUT',
          message: 'connect ETIMEDOUT',
        };
        const result = classifyEcusError(error, context);
        return result.category === 'connection_timeout' && result.severity === 'warning';
      }),
      { numRuns: 100 }
    );
  });

  it('classifies ETIMEOUT/EREQUEST + timeout context as query_timeout', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('ETIMEOUT', 'EREQUEST'),
        fc.constantFrom('query timeout', 'request timeout'),
        contextArb,
        (code, message, context) => {
          const error: RawError = { code, message };
          const result = classifyEcusError(error, context);
          return result.category === 'query_timeout' && result.severity === 'warning';
        }
      ),
      { numRuns: 100 }
    );
  });

  it('classifies ELOGIN or SQL 18456 as auth_failure', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.constant({ code: 'ELOGIN', message: 'Login failed' }),
          fc.constant({ number: 18456, message: 'Login failed for user' })
        ),
        contextArb,
        (error, context) => {
          const result = classifyEcusError(error, context);
          return result.category === 'auth_failure' && result.severity === 'error';
        }
      ),
      { numRuns: 100 }
    );
  });

  it('classifies ESOCKET/ENOTFOUND/ENETUNREACH as network_unreachable', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('ESOCKET', 'ENOTFOUND', 'ENETUNREACH'),
        contextArb,
        (code, context) => {
          const error: RawError = { code, message: 'Network error' };
          const result = classifyEcusError(error, context);
          return result.category === 'network_unreachable' && result.severity === 'error';
        }
      ),
      { numRuns: 100 }
    );
  });

  it('classifies unmatched errors as unknown with info severity', () => {
    fc.assert(
      fc.property(
        fc.record({
          code: fc.option(fc.string({ minLength: 5, maxLength: 10 })),
          message: fc.option(fc.string()),
        }),
        contextArb,
        (error, context) => {
          // Filter out known error codes
          if (
            error.code &&
            ['ETIMEOUT', 'EREQUEST', 'ELOGIN', 'ESOCKET', 'ENOTFOUND', 'ENETUNREACH'].includes(
              error.code
            )
          ) {
            return true; // skip known codes
          }
          const result = classifyEcusError(error, context);
          return result.category === 'unknown' && result.severity === 'info';
        }
      ),
      { numRuns: 100 }
    );
  });

  it('interpolates timeout value into message for timeout errors', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 10, max: 600 }),
        (timeout) => {
          const error: RawError = { code: 'ETIMEOUT', message: 'query timeout' };
          const context = { timeout };
          const result = classifyEcusError(error, context);
          return result.message.includes(`${timeout}s`);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('interpolates server name into message for network errors', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 5, maxLength: 20 }),
        (server) => {
          const error: RawError = { code: 'ENOTFOUND', message: 'getaddrinfo ENOTFOUND' };
          const context = { timeout: 120, server };
          const result = classifyEcusError(error, context);
          return result.message.includes(server);
        }
      ),
      { numRuns: 100 }
    );
  });
});
