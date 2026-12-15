// admin-area-upgrade E3 (design 11.2): format danh sach ket qua Ctrl K.
// Ket qua server (4 nhom du lieu) hien tren, command cuc bo (Di toi/Thao tac) hien duoi.
// Khong con pin/recent/usage — palette la cong cu tim kiem, khong phai trang khoi dong.

import { staffReportHref } from '@/components/reporting/shared/reportLinks.js';

const SERVER_GROUP_ORDER = ['declaration', 'company', 'staff', 'account'];

function createHeader(groupKey, title) {
  return {
    type: 'header',
    id: `header:${groupKey}`,
    title,
  };
}

function matchesQuery(command, normalizedQuery) {
  if (!normalizedQuery) {
    return true;
  }
  const haystack = [command.label, command.description, ...(command.keywords || [])]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return haystack.includes(normalizedQuery);
}

function toServerEntry(kind, item, index) {
  // design 11.2: href cua nhan vien do client xay qua staffReportHref (trang Bao cao doc
  // param staff) — cac nhom khac dung href may chu tra ve.
  const href = kind === 'staff' ? staffReportHref({ staff: item.title }) : item.href;
  return {
    type: 'server-item',
    id: `server:${kind}:${index}:${item.title}`,
    kind,
    title: item.title,
    subtitle: item.subtitle || '',
    href,
  };
}

/**
 * @param {Array} commands command cuc bo tu buildCommandCenterCommands
 * @param {Array} serverGroups nhom ket qua tu GET /api/v4/admin/search [{ kind, items }]
 * @param {string} query truy van hien tai (da nhap vao o)
 * @param {function} groupTitle ham tra tieu de nhom theo key (i18n)
 */
export function formatCommandEntries({ commands, serverGroups = [], query = '', groupTitle }) {
  const normalizedQuery = query.trim().toLowerCase();
  const entries = [];

  const sortedServerGroups = [...serverGroups].sort(
    (left, right) =>
      SERVER_GROUP_ORDER.indexOf(left.kind) - SERVER_GROUP_ORDER.indexOf(right.kind),
  );
  for (const group of sortedServerGroups) {
    if (!group?.items?.length) {
      continue;
    }
    entries.push(createHeader(`server:${group.kind}`, groupTitle(group.kind)));
    group.items.forEach((item, index) => {
      entries.push(toServerEntry(group.kind, item, index));
    });
  }

  const visibleCommands = commands.filter((command) => matchesQuery(command, normalizedQuery));
  const navigation = visibleCommands.filter((command) => command.group === 'navigation');
  const actions = visibleCommands.filter((command) => command.group !== 'navigation');

  if (navigation.length) {
    entries.push(createHeader('navigation', groupTitle('navigation')));
    for (const command of navigation) {
      entries.push({ type: 'command', command });
    }
  }
  if (actions.length) {
    entries.push(createHeader('actions', groupTitle('actions')));
    for (const command of actions) {
      entries.push({ type: 'command', command });
    }
  }

  return entries;
}

/** Danh sach phang cac muc chon duoc (bo header) — de dieu huong mui ten/Enter. */
export function listSelectableEntries(entries) {
  return entries.filter((entry) => entry.type === 'server-item' || entry.type === 'command');
}
