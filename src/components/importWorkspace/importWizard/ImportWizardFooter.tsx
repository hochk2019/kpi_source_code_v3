import { LoaderCircle } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface ImportWizardFooterProps {
  backLabel?: string;
  onBack?: () => void;
  backDisabled?: boolean;
  primaryLabel?: string;
  primaryIcon?: LucideIcon;
  onPrimary?: () => void;
  primaryDisabled?: boolean;
  primaryBusy?: boolean;
  primaryDescribedBy?: string;
}

/** Chân wizard: sticky ở mobile, tĩnh từ `sm`. Nút chính cao 44px ở mobile (touch target). */
export function ImportWizardFooter({
  backLabel,
  onBack,
  backDisabled,
  primaryLabel,
  primaryIcon: PrimaryIcon,
  onPrimary,
  primaryDisabled,
  primaryBusy,
  primaryDescribedBy,
}: ImportWizardFooterProps) {
  return (
    <div className="sticky bottom-0 z-10 -mx-4 flex flex-col-reverse gap-2 border-t border-ds-border-subtle bg-ds-surface-card px-4 py-3 sm:static sm:mx-0 sm:flex-row sm:justify-between sm:border-0 sm:bg-transparent sm:px-0">
      {backLabel ? (
        <Button
          type="button"
          variant="outline"
          className="h-11 sm:h-9"
          onClick={onBack}
          disabled={backDisabled}
        >
          {backLabel}
        </Button>
      ) : (
        <span aria-hidden="true" />
      )}
      {primaryLabel ? (
        <Button
          type="button"
          className="h-11 sm:h-9"
          onClick={onPrimary}
          disabled={primaryDisabled || primaryBusy}
          aria-busy={primaryBusy ? 'true' : undefined}
          aria-describedby={primaryDescribedBy}
        >
          {primaryBusy ? (
            <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />
          ) : PrimaryIcon ? (
            <PrimaryIcon className="size-4" aria-hidden="true" />
          ) : null}
          {primaryLabel}
        </Button>
      ) : null}
    </div>
  );
}
