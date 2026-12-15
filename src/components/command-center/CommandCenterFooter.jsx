import React from 'react';

import { t } from '@/lib/i18n.js';

// admin-area-upgrade E3 (copy 10.7): footer mot cau duy nhat.
export default function CommandCenterFooter() {
  return (
    <div className="border-t border-gray-200 bg-gray-50 px-5 py-3 text-xs text-gray-500 dark:border-slate-700 dark:bg-slate-900/80 dark:text-gray-400">
      {t('command.footer')}
    </div>
  );
}
