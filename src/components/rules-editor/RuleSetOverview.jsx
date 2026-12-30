import React from "react";
import { ChevronDown } from "lucide-react";
import { isoToDisplayDate } from "@/components/ui/date-input.utils";
import { AskAbout } from "../ai-assistant/AskAbout.jsx";

const points = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 6 });
const formatPoints = (value) => value == null ? "—" : points.format(value);

function RuleSection({ title, description, initiallyOpen, children }) {
  return (
    <details open={initiallyOpen} className="group rounded-lg border border-ds-border-subtle bg-ds-surface-card">
      <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-4 py-2 text-sm focus-visible:outline-2 focus-visible:outline-ds-accent-ring [&::-webkit-details-marker]:hidden">
        <span className="mr-auto font-semibold text-ds-text-primary">{title}</span>
        <span className="text-ds-text-secondary">{description}</span>
        <ChevronDown className="size-4 shrink-0 text-ds-text-secondary group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="min-w-0 border-t border-ds-border-subtle px-3 py-2 sm:px-4">{children}</div>
    </details>
  );
}

function RuleTable({ columns, children, label }) {
  return (
    <div className="overflow-x-auto">
      <table aria-label={label} className="w-full border-collapse text-left text-sm [&_td]:px-2 [&_td]:py-2 [&_th]:px-2 [&_th]:py-2">
        <thead className="bg-ds-surface-muted text-xs text-ds-text-secondary">
          <tr>{columns.map((column) => <th key={column} scope="col" className="font-semibold">{column}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-ds-border-subtle align-top">{children}</tbody>
      </table>
    </div>
  );
}

export function RuleSetHeading({ rule, edition, actions, editing }) {
  return (
    <header className="grid gap-3 rounded-lg border border-ds-border-subtle bg-ds-surface-card px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h2 className="break-words text-xl font-semibold text-ds-text-primary">{rule.name || "Bộ quy tắc KPI"}</h2>
          {edition?.status && <span className="rounded-full bg-ds-surface-muted px-2 py-0.5 text-xs font-medium text-ds-text-secondary">{edition.status}</span>}
          {editing && <span className="rounded-full bg-ds-warning-soft px-2 py-0.5 text-xs font-medium text-ds-warning-text">Đang chỉnh sửa</span>}
        </div>
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      </div>
      {rule.description && <p className="break-words text-sm text-ds-text-secondary">{rule.description}</p>}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-ds-border-subtle pt-2">
        <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <div><dt className="text-ds-text-secondary">Phiên bản đã lưu</dt><dd className="font-semibold">Phiên bản {edition?.snapshot.version ?? "—"}</dd></div>
          <div><dt className="text-ds-text-secondary">Hiệu lực từ</dt><dd className="font-semibold">
            {edition?.effectiveFrom ? isoToDisplayDate(edition.effectiveFrom) : edition?.status === "Đang áp dụng" ? "Từ đầu" : "—"}
          </dd></div>
          <div><dt className="text-ds-text-secondary">Bộ mặc định</dt><dd className="font-semibold">{edition?.isDefault ? "Có" : "Không"}</dd></div>
        </dl>
        <AskAbout kind="rule" id={rule.id} />
      </div>
    </header>
  );
}

export default function RuleSetOverview({ groups, license, bonuses }) {
  const groupList = Object.values(groups ?? {});
  const excluded = license.exclude ?? {};
  const agencies = excluded.agencies ?? [];
  const co = bonuses?.co ?? {};
  const channel = bonuses?.channel ?? {};
  const channelEnabled = channel.enabled !== false;
  return (
    <>
      <RuleSection title="Nhóm loại hình" description={`${groupList.length} nhóm · ${groupList.reduce((count, group) => count + (group.codes?.length ?? 0), 0)} mã`} initiallyOpen>
        <RuleTable label="Điểm nhóm loại hình" columns={["Nhóm", "Mã loại hình", "Điểm cơ bản", "Điểm / mục hàng"]}>
          {groupList.map((group) => (
            <tr key={group.key}>
              <td className="font-medium">{group.title || group.key}{group.description && <div className="text-xs text-ds-text-secondary">{group.description}</div>}</td>
              <td className="break-words text-ds-text-secondary">{group.codes?.join(", ") || "Chưa có mã"}</td>
              <td className="text-right tabular-nums">{formatPoints(group.base)}</td>
              <td className="text-right tabular-nums">
                {!group.perItem && group.tiers?.length ? (
                  <details>
                    <summary className="cursor-pointer font-medium text-ds-accent-strong">{group.tiers.length} bậc</summary>
                    <p className="text-xs text-ds-text-secondary">{group.tierMode === "cumulative" ? "Cộng dồn" : "Bậc phù hợp"}</p>
                    <ul>{group.tiers.map((tier, index) => (
                      <li key={index}>{group.tierMode === "cumulative" || !Number.isFinite(tier.to) ? `Từ ${tier.from}` : `${tier.from}–${tier.to}`} · {formatPoints(tier.add)} điểm</li>
                    ))}</ul>
                  </details>
                ) : formatPoints(group.perItem)}
              </td>
            </tr>
          ))}
        </RuleTable>
      </RuleSection>
      <RuleSection title="Giấy phép" description={`${formatPoints(license.defaultPoints)} điểm mặc định · ${agencies.length} đại lý loại trừ`}>
        <RuleTable label="Điểm và loại trừ giấy phép" columns={["Quy tắc", "Mã giấy phép", "Điểm / mã"]}>
          <tr><td>Điểm mặc định</td><td>Mã đủ điều kiện</td><td className="text-right tabular-nums">{formatPoints(license.defaultPoints)}</td></tr>
          {(license.codePoints ?? []).map(({ code, points: value }) => <tr key={code}><td>Điểm riêng</td><td>{code}</td><td className="text-right tabular-nums">{formatPoints(value)}</td></tr>)}
          <tr><td>Loại trừ chung</td><td className="break-words">{excluded.codes?.join(", ") || "—"}</td><td className="text-right">—</td></tr>
          {agencies.map(({ agency, codes }) => <tr key={agency}><td>Loại trừ theo {agency}</td><td className="break-words">{codes.join(", ") || "—"}</td><td className="text-right">—</td></tr>)}
        </RuleTable>
      </RuleSection>
      <RuleSection title="C/O và phân luồng" description={`C/O ${co.enabled ? "bật" : "tắt"} · Phân luồng ${channelEnabled ? "bật" : "tắt"}`}>
        <RuleTable label="Điểm cộng C/O và phân luồng" columns={["Khoản cộng", "Trạng thái", "Điểm"]}>
          {[
            ["Có C/O · mỗi tờ khai", co.enabled, co.points], ["C/O · mỗi dòng", co.enabled, co.perLine],
            ["Luồng xanh", channelEnabled, channel.xanh ?? 0], ["Luồng vàng", channelEnabled, channel.vang ?? 0],
            ["Luồng đỏ", channelEnabled, channel.do ?? 0],
          ].map(([label, enabled, value]) => <tr key={label}>
            <td>{label}</td><td>{enabled ? "Bật" : "Tắt"}</td><td className="text-right tabular-nums">{formatPoints(value)}</td>
          </tr>)}
        </RuleTable>
      </RuleSection>
    </>
  );
}
