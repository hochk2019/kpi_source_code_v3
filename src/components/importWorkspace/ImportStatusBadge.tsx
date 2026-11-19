import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ImportBadgeTone = 'success' | 'warning' | 'destructive' | 'info' | 'neutral';

export interface ImportStatusBadgeProps {
  tone: ImportBadgeTone;
  icon: LucideIcon;
  label: string;
}

export const IMPORT_BADGE_TONE_CLASSES: Record<ImportBadgeTone, string> = {
  success: 'bg-ds-success-soft text-ds-success-text border-ds-success/30',
  warning: 'bg-ds-warning-soft text-ds-warning-text border-ds-warning/40',
  destructive: 'bg-ds-destructive-soft text-ds-destructive border-ds-destructive/30',
  info: 'bg-ds-info-soft text-ds-info border-ds-info/30',
  neutral: 'bg-ds-surface-muted text-ds-text-secondary border-ds-border-subtle',
};

export function ImportStatusBadge({ tone, icon: Icon, label }: ImportStatusBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium',
        IMPORT_BADGE_TONE_CLASSES[tone],
      )}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
