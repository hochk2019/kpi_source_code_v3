import { IMPORT_COPY } from '../importWorkspaceCopy';
import type { DeclarationAlertConfig } from '../importWorkspaceTypes';

const COPY = IMPORT_COPY.settings;

export function validateAlertConfig(c: DeclarationAlertConfig): Record<string, string> {
  const ok = Number.isInteger(c.thresholdDays) && c.thresholdDays >= 1 && c.thresholdDays <= 90;
  return ok ? {} : { thresholdDays: `${COPY.alerts.thresholdDays} phải từ 1 đến 90.` };
}
