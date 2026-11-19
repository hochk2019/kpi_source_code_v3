import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { CircleX, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ImportErrorSummaryItem {
  message: string;
  href?: string;
}

export interface ImportErrorSummaryProps {
  tone: 'destructive' | 'warning';
  title: string;
  items: ImportErrorSummaryItem[];
  autoFocus?: boolean;
  actions?: ReactNode;
}

const TONE_CLASSES = {
  destructive: 'bg-ds-destructive-soft text-ds-destructive border-ds-destructive/30',
  warning: 'bg-ds-warning-soft text-ds-warning-text border-ds-warning/40',
} as const;

export function ImportErrorSummary({ tone, title, items, autoFocus, actions }: ImportErrorSummaryProps) {
  const ref = useRef<HTMLDivElement>(null);
  const Icon = tone === 'destructive' ? CircleX : TriangleAlert;

  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);

  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className={cn('rounded-md border p-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2', TONE_CLASSES[tone])}
    >
      <p className="flex items-center gap-2 font-medium">
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        <span>{title}</span>
      </p>
      {items.length > 0 ? (
        <ul className="mt-2 list-disc space-y-1 pl-6">
          {items.map((item, index) => (
            <li key={`${index}-${item.message}`}>
              {item.href ? (
                <a href={item.href} className="underline underline-offset-2">
                  {item.message}
                </a>
              ) : (
                item.message
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {actions ? <div className="mt-3 flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}
