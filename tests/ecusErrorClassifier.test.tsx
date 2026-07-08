// Feature: ecus-sync-redesign
// Tests for: classifyEcusError, errorSeverity
// Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5

import { describe, it, expect } from 'vitest';
import {
  classifyEcusError,
  errorSeverity,
  type RawError,
  type ClassifyErrorContext,
} from '../src/lib/ecusErrorClassifier';

const defaultContext: ClassifyErrorContext = { timeout: 30, server: '192.168.1.100' };

describe('classifyEcusError', () => {
  // ─── Requirement 4.1: Connection Timeout ───────────────────────────────────

  describe('connection_timeout (4.1)', () => {
    it('classifies ETIMEOUT + "connect" in message as connection_timeout', () => {
      const error: RawError = {
        code: 'ETIMEOUT',
        message: 'Failed to connect to server',
      };
      const result = classifyEcusError(error, defaultContext);
      expect(result.category).toBe('connection_timeout');
      expect(result.severity).toBe('warning');
      expect(result.message).toContain('30s');
      expect(result.message).toContain('Hết thời gian kết nối');
    });

    it('classifies ETIMEOUT + "connect" in originalError message', () => {
      const error: RawError = {
        code: 'ETIMEOUT',
        message: 'some generic message',
        originalError: { message: 'Could not connect to SQL Server' },
      };
      const result = classifyEcusError(error, defaultContext);
      expect(result.category).toBe('connection_timeout');
    });

    it('interpolates timeout value into the message', () => {
      const error: RawError = { code: 'ETIMEOUT', message: 'connect failed' };
      const result = classifyEcusError(error, { timeout: 120, server: 'db01' });
      expect(result.message).toBe(
        'Hết thời gian kết nối (120s). Thử tăng thời gian chờ hoặc kiểm tra kết nối mạng đến SQL Server.',
      );
    });
  });

  // ─── Requirement 4.2: Query Timeout ────────────────────────────────────────

  describe('query_timeout (4.2)', () => {
    it('classifies ETIMEOUT without "connect" as query_timeout', () => {
      const error: RawError = {
        code: 'ETIMEOUT',
        message: 'Request timed out',
      };
      const result = classifyEcusError(error, defaultContext);
      expect(result.category).toBe('query_timeout');
      expect(result.severity).toBe('warning');
      expect(result.message).toContain('30s');
    });

    it('classifies EREQUEST + timeout message as query_timeout', () => {
      const error: RawError = {
        code: 'EREQUEST',
        message: 'Timeout: Request failed due to timeout',
      };
      const result = classifyEcusError(error, defaultContext);
      expect(result.category).toBe('query_timeout');
    });

    it('classifies EREQUEST + "timed out" as query_timeout', () => {
      const error: RawError = {
        code: 'EREQUEST',
        message: 'The query has timed out',
      };
      const result = classifyEcusError(error, defaultContext);
      expect(result.category).toBe('query_timeout');
    });

    it('EREQUEST without timeout-related message falls to unknown', () => {
      const error: RawError = {
        code: 'EREQUEST',
        message: 'Invalid column name',
      };
      const result = classifyEcusError(error, defaultContext);
      expect(result.category).toBe('unknown');
    });
  });

  // ─── Requirement 4.3: Auth Failure ─────────────────────────────────────────

  describe('auth_failure (4.3)', () => {
    it('classifies ELOGIN as auth_failure', () => {
      const error: RawError = { code: 'ELOGIN', message: 'Login failed' };
      const result = classifyEcusError(error, defaultContext);
      expect(result.category).toBe('auth_failure');
      expect(result.severity).toBe('error');
      expect(result.message).toBe(
        'Xác thực thất bại. Kiểm tra tài khoản và mật khẩu SQL Server trong cấu hình.',
      );
    });

    it('classifies SQL error 18456 as auth_failure', () => {
      const error: RawError = { number: 18456, message: 'Login failed for user' };
      const result = classifyEcusError(error, defaultContext);
      expect(result.category).toBe('auth_failure');
    });
  });

  // ─── Requirement 4.4: Network Unreachable ──────────────────────────────────

  describe('network_unreachable (4.4)', () => {
    it('classifies ESOCKET as network_unreachable', () => {
      const error: RawError = { code: 'ESOCKET', message: 'Socket error' };
      const result = classifyEcusError(error, { timeout: 30, server: '10.0.0.5' });
      expect(result.category).toBe('network_unreachable');
      expect(result.severity).toBe('error');
      expect(result.message).toContain('10.0.0.5');
    });

    it('classifies ENOTFOUND as network_unreachable', () => {
      const error: RawError = { code: 'ENOTFOUND', message: 'DNS lookup failed' };
      const result = classifyEcusError(error, defaultContext);
      expect(result.category).toBe('network_unreachable');
    });

    it('classifies ENETUNREACH as network_unreachable', () => {
      const error: RawError = { code: 'ENETUNREACH', message: 'Network unreachable' };
      const result = classifyEcusError(error, defaultContext);
      expect(result.category).toBe('network_unreachable');
    });

    it('interpolates server into the message', () => {
      const error: RawError = { code: 'ESOCKET', message: 'Connection refused' };
      const result = classifyEcusError(error, { timeout: 30, server: 'sql-prod.local' });
      expect(result.message).toBe(
        'Không thể kết nối đến máy chủ sql-prod.local. Kiểm tra địa chỉ IP và tường lửa.',
      );
    });
  });

  // ─── Requirement 4.5: Unknown Error ────────────────────────────────────────

  describe('unknown (4.5)', () => {
    it('classifies unrecognized error code as unknown', () => {
      const error: RawError = { code: 'EWEIRD', message: 'Something unexpected' };
      const result = classifyEcusError(error, defaultContext);
      expect(result.category).toBe('unknown');
      expect(result.severity).toBe('info');
      expect(result.message).toContain('EWEIRD');
      expect(result.message).toContain('Something unexpected');
      expect(result.message).toContain('Liên hệ quản trị viên nếu lỗi tiếp tục xảy ra.');
    });

    it('classifies error with no code/message as unknown', () => {
      const error: RawError = {};
      const result = classifyEcusError(error, defaultContext);
      expect(result.category).toBe('unknown');
      expect(result.message).toBe('Liên hệ quản trị viên nếu lỗi tiếp tục xảy ra.');
    });
  });

  // ─── Raw fields preserved ──────────────────────────────────────────────────

  describe('rawCode and rawMessage', () => {
    it('preserves rawCode and rawMessage in the result', () => {
      const error: RawError = { code: 'ELOGIN', message: 'Login failed for user sa' };
      const result = classifyEcusError(error, defaultContext);
      expect(result.rawCode).toBe('ELOGIN');
      expect(result.rawMessage).toBe('Login failed for user sa');
    });

    it('falls back to originalError fields when top-level is absent', () => {
      const error: RawError = {
        originalError: { code: 'ESOCKET', message: 'Socket error' },
      };
      const result = classifyEcusError(error, defaultContext);
      expect(result.rawCode).toBe('ESOCKET');
      expect(result.rawMessage).toBe('Socket error');
    });
  });
});

describe('errorSeverity', () => {
  it('returns warning for connection_timeout', () => {
    expect(errorSeverity('connection_timeout')).toBe('warning');
  });

  it('returns warning for query_timeout', () => {
    expect(errorSeverity('query_timeout')).toBe('warning');
  });

  it('returns error for auth_failure', () => {
    expect(errorSeverity('auth_failure')).toBe('error');
  });

  it('returns error for network_unreachable', () => {
    expect(errorSeverity('network_unreachable')).toBe('error');
  });

  it('returns info for unknown', () => {
    expect(errorSeverity('unknown')).toBe('info');
  });
});
