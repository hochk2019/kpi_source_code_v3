import { useState } from "react";
import { AlertTriangle } from "lucide-react";

import { UNKNOWN_TYPE_CODES as COPY } from "./rulesEditorCopy.js";

// UnknownTypeCodesPanel — khối cảnh báo mã loại hình chưa có trong quy tắc KPI (spec
// unknown-type-codes R4.3). Nằm trên các nhóm trong trang Quy tắc KPI; ẩn khi danh sách rỗng.
// Quản trị viên chọn nhóm rồi bấm "Thêm vào nhóm" để đưa mã vào bản nháp — điểm chỉ áp dụng
// sau khi bấm Lưu, nên dòng đã thêm đổi thành nhắc "bấm Lưu để áp dụng" thay vì biến mất.
// Tài khoản chỉ đọc thấy danh sách nhưng không có select/nút.

function formatDate(ymd) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ""));
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "";
}

function lineText(item) {
  const first = formatDate(item.firstDate);
  const last = formatDate(item.lastDate);
  const count = Number(item.count) || 0;
  if (first && last && first !== last) {
    return `${item.code}: ${count} tờ khai, từ ${first} đến ${last}`;
  }
  if (first) {
    return `${item.code}: ${count} tờ khai, ngày ${first}`;
  }
  return `${item.code}: ${count} tờ khai`;
}

function UnknownCodeRow({ item, groups, canEdit, onAddToGroup }) {
  const [chosen, setChosen] = useState("");
  const [addedTitle, setAddedTitle] = useState("");

  if (addedTitle) {
    return (
      <li className="text-sm text-ds-warning-text">{COPY.addedLine(item.code, addedTitle)}</li>
    );
  }

  const groupList = Object.values(groups || {});
  return (
    <li className="flex flex-wrap items-center gap-2 text-sm text-ds-warning-text">
      <span>{lineText(item)}</span>
      {canEdit ? (
        <>
          <select
            aria-label={`${COPY.chooseGroup} cho ${item.code}`}
            className="h-9 rounded-md border border-ds-border-subtle bg-ds-surface-card px-2 text-sm text-ds-text-primary"
            value={chosen}
            onChange={(event) => setChosen(event.target.value)}
          >
            <option value="">{COPY.chooseGroup}</option>
            {groupList.map((group) => (
              <option key={group.key} value={group.key}>
                {group.title || group.key}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="h-9 rounded-md border border-ds-border-subtle px-3 text-sm text-ds-text-primary disabled:opacity-50"
            disabled={!chosen}
            onClick={() => {
              if (!chosen) return;
              const group = groups?.[chosen];
              onAddToGroup(item.code, chosen);
              setAddedTitle(group?.title || chosen);
            }}
          >
            {COPY.addToGroup}
          </button>
        </>
      ) : null}
    </li>
  );
}

export function UnknownTypeCodesPanel({ items = [], groups = {}, canEdit = false, onAddToGroup }) {
  const list = Array.isArray(items) ? items.filter((item) => item && item.code) : [];
  if (!list.length) return null;

  return (
    <section
      aria-label={COPY.title}
      className="space-y-2 rounded-md border border-ds-warning-soft bg-ds-warning-soft p-3"
    >
      <h2 className="flex items-center gap-2 text-sm font-medium text-ds-warning-text">
        <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
        {COPY.title}
      </h2>
      <ul className="space-y-2">
        {list.map((item) => (
          <UnknownCodeRow key={item.code} item={item} groups={groups} canEdit={canEdit} onAddToGroup={onAddToGroup} />
        ))}
      </ul>
    </section>
  );
}

export default UnknownTypeCodesPanel;
