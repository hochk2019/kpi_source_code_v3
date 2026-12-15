import React from "react";

import { ACCOUNT_PERMISSION_KEYS } from "../../../../packages/domain/src/accountRoles.js";
import { PERMISSION_DETAILS, PERMISSION_GROUPS } from "../adminPermissions.js";
import { ACCOUNTS as copy } from "../adminCopy.js";

// admin-area-upgrade D3 (design 10.4, 3.1): bang tick quyen trong panel tai khoan — nhom theo
// 5 nhom nguyen van design 3.1, moi quyen mot checkbox kem mo ta. Quyen lech mau vai tro hien
// badge "Them/Bot so voi vai tro". Component thuan: state quyen do panel giu, tick goi onToggle.

function keysOfGroup(group) {
  return ACCOUNT_PERMISSION_KEYS.filter((key) => PERMISSION_DETAILS[key]?.category === group);
}

export default function PermissionTable({ permissions, template, disabled = false, onToggle }) {
  return (
    <div className="flex flex-col" data-testid="permission-table">
      {PERMISSION_GROUPS.map((group) => (
        <section key={group} aria-label={group} className="pt-2 first:pt-0">
          <h4 className="text-xs font-medium uppercase tracking-wide text-ds-text-muted">{group}</h4>
          <div className="flex flex-col">
            {keysOfGroup(group).map((key) => {
              const detail = PERMISSION_DETAILS[key];
              const on = permissions?.[key] === true;
              const base = template?.[key] === true;
              return (
                <label
                  key={key}
                  className="flex items-start gap-2 border-b border-ds-border-subtle py-1.5 last:border-b-0"
                >
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 shrink-0 accent-ds-accent"
                    checked={on}
                    disabled={disabled}
                    onChange={(event) => onToggle(key, event.target.checked)}
                  />
                  <span className="min-w-0 flex-1 text-sm text-ds-text-primary">
                    {detail.label}
                    <small className="block text-xs font-normal text-ds-text-muted">{detail.description}</small>
                  </span>
                  {on !== base ? (
                    <span className="shrink-0 rounded-full bg-ds-info-soft px-1.5 py-0.5 text-[11px] leading-4 text-ds-info">
                      {on ? copy.panel.badgeExtra : copy.panel.badgeMissing}
                    </span>
                  ) : null}
                </label>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
