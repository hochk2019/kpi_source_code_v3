import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ACTIVE_IMPORT_JOB_KEY,
  clearActiveImportJob,
  readActiveImportJob,
  saveActiveImportJob,
  type ActiveImportJob,
} from '@/components/importWorkspace/importWizard/activeImportJobStorage';

const job: ActiveImportJob = { jobId: 'j-1', source: 'ecus', startedAt: 1700000000000, rowCount: 42 };

describe('activeImportJobStorage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
  });

  it('round-trip save/read/clear', () => {
    saveActiveImportJob(job);
    expect(readActiveImportJob()).toEqual(job);
    clearActiveImportJob();
    expect(readActiveImportJob()).toBeNull();
    expect(sessionStorage.getItem(ACTIVE_IMPORT_JOB_KEY)).toBeNull();
  });

  it('JSON hỏng → null và key bị xóa', () => {
    sessionStorage.setItem(ACTIVE_IMPORT_JOB_KEY, '{not json');
    expect(readActiveImportJob()).toBeNull();
    expect(sessionStorage.getItem(ACTIVE_IMPORT_JOB_KEY)).toBeNull();
  });

  it('sai shape → null và key bị xóa', () => {
    sessionStorage.setItem(ACTIVE_IMPORT_JOB_KEY, JSON.stringify({ jobId: 1 }));
    expect(readActiveImportJob()).toBeNull();
    expect(sessionStorage.getItem(ACTIVE_IMPORT_JOB_KEY)).toBeNull();
  });

  it('sessionStorage ném lỗi → không ném ra ngoài', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(() => saveActiveImportJob(job)).not.toThrow();
    expect(readActiveImportJob()).toBeNull();
    expect(() => clearActiveImportJob()).not.toThrow();
  });
});
