import { ERRORS_COPY } from './importWorkspaceCopy.errors';
import { HISTORY_COPY } from './importWorkspaceCopy.history';
import { PAGE_COPY } from './importWorkspaceCopy.page';
import { REVIEW_COPY } from './importWorkspaceCopy.review';
import { SETTINGS_COPY } from './importWorkspaceCopy.settings';
import { UPDATES_COPY } from './importWorkspaceCopy.updates';
import { WIZARD_COPY } from './importWorkspaceCopy.wizard';

/** Copy deck duy nhất của khu vực Nhập liệu tờ khai. Mọi chuỗi hiển thị phải lấy từ đây. */
export const IMPORT_COPY = {
  ...PAGE_COPY,
  ...WIZARD_COPY,
  ...REVIEW_COPY,
  ...HISTORY_COPY,
  ...UPDATES_COPY,
  ...SETTINGS_COPY,
  ...ERRORS_COPY,
} as const;
