export type ImportBadgeTone = 'success' | 'warning' | 'destructive' | 'info' | 'neutral';

export const IMPORT_BADGE_TONE_CLASSES: Record<ImportBadgeTone, string> = {
  success: 'bg-ds-success-soft text-ds-success-text border-ds-success/30',
  warning: 'bg-ds-warning-soft text-ds-warning-text border-ds-warning/40',
  destructive: 'bg-ds-destructive-soft text-ds-destructive border-ds-destructive/30',
  info: 'bg-ds-info-soft text-ds-info border-ds-info/30',
  neutral: 'bg-ds-surface-muted text-ds-text-secondary border-ds-border-subtle',
};
