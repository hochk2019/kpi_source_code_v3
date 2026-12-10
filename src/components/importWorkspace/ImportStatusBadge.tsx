import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { IMPORT_BADGE_TONE_CLASSES } from './importBadgeTones';
import type { ImportBadgeTone } from './importBadgeTones';

export type { ImportBadgeTone } from './importBadgeTones';

export interface ImportStatusBadgeProps {
  tone: ImportBadgeTone;
  icon: LucideIcon;
  label: string;
}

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
