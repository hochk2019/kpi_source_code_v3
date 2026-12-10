import { IMPORT_COPY } from '../importWorkspaceCopy';
import type { CoDiscrepancyConfig } from '../importWorkspaceTypes';

const COPY = IMPORT_COPY.settings;

function inRange(v: number, min: number, max: number): boolean {
  return Number.isInteger(v) && v >= min && v <= max;
}

export function validateCoMonitor(c: CoDiscrepancyConfig): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!c.cron.trim()) errors.cron = `${COPY.coMonitor.cron}: không được để trống.`;
  if (!inRange(c.rangeDays, 1, 31)) errors.rangeDays = `${COPY.coMonitor.rangeDays} phải từ 1 đến 31.`;
  if (!Number.isFinite(c.threshold) || c.threshold < 0) errors.threshold = `${COPY.coMonitor.threshold} phải từ 0 trở lên.`;
  if (!inRange(c.sampleLimit, 1, 200)) errors.sampleLimit = `${COPY.coMonitor.sampleLimit} phải từ 1 đến 200.`;
  return errors;
}
