import React from 'react';

import { t } from '@/lib/i18n.js';

// admin-area-upgrade E3 (copy 10.7): footer mot cau duy nhat.
export default function CommandCenterFooter() {
  return (
    <div className="border-t border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-muted)] px-5 py-3 text-xs text-[color:var(--ds-text-muted)]">
      {t('command.footer')}
    </div>
  );
}
