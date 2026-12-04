import React, { useState } from "react";
import { XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatDisplayDate } from "../../../packages/domain/src/format.js";
import { ATTENTION, DIALOGS, fillCopy } from "./teamRosterCopy.js";

// Panel "Cần xử lý" (design 6.4), cùng mẫu drawer với MemberPanel. Mỗi loại một mục, mục trống thì
// ẩn; trống hết thì "Không có gì cần xử lý.". Viewer thấy dòng và link, không thấy nút. Hành động
// ghi do trang thực hiện qua callback; panel chỉ chọn đối tượng.

const SECTION_TITLE = "text-sm font-semibold text-ds-text-primary";
const LINE_CLASS = "text-sm text-ds-text-primary";
const LINK_CLASS = "text-sm font-medium text-ds-accent hover:underline underline-offset-2";

const staffHref = (name) => `?tab=mst-hq&mstTab=mst&staff=${encodeURIComponent(name)}`;

function Section({ title, children }) {
  return (
    <section aria-label={title} className="mb-5">
      <h3 className={SECTION_TITLE}>{title}</h3>
      <ul className="mt-1.5 flex flex-col gap-2">{children}</ul>
    </section>
  );
}

function LineWithActions({ text, children }) {
  return (
    <li className="flex flex-col gap-1">
      <span className={LINE_CLASS}>{text}</span>
      {children ? <span className="flex flex-wrap items-center gap-2">{children}</span> : null}
    </li>
  );
}

export default function AttentionPanel({
  open,
  attention,
  teams = [],
  canEdit = false,
  onClose,
  onAddToTeam,
  onMergeSubmit,
  onChooseLead,
}) {
  const copy = ATTENTION;
  const [mergeTarget, setMergeTarget] = useState(null); // { name, unit, count }
  const [mergeMemberId, setMergeMemberId] = useState("");
  const [mergeError, setMergeError] = useState("");
  const [saving, setSaving] = useState(false);

  const data = attention ?? {};
  const unknownStaff = data.unknownStaff ?? [];
  const departedWithMst = data.departedWithMst ?? [];
  const unknownMstStaff = data.unknownMstStaff ?? [];
  const teamsWithoutLead = data.teamsWithoutLead ?? [];
  const membersWithoutAccount = data.membersWithoutAccount ?? [];
  const empty =
    unknownStaff.length + departedWithMst.length + unknownMstStaff.length + teamsWithoutLead.length + membersWithoutAccount.length === 0;

  const activeMembers = teams
    .flatMap((team) => (team.members ?? []).map((member) => ({ ...member, teamName: team.name })))
    .sort((a, b) => a.name.localeCompare(b.name, "vi"));

  const memberOf = (id) => activeMembers.find((member) => member.id === id) ?? null;

  const openMerge = (name, count, unit) => {
    setMergeTarget({ name, count, unit });
    setMergeMemberId(activeMembers[0]?.id ?? "");
    setMergeError("");
  };

  const submitMerge = async (event) => {
    event.preventDefault();
    if (saving || !mergeTarget) return;
    const member = memberOf(mergeMemberId);
    if (!member) return;
    setSaving(true);
    setMergeError("");
    try {
      await onMergeSubmit?.({ member, name: mergeTarget.name });
      setMergeTarget(null);
    } catch (error) {
      setMergeError(error?.message || String(error || ""));
    } finally {
      setSaving(false);
    }
  };

  const addMergeButtons = (name, count, unit) =>
    canEdit ? (
      <>
        <Button type="button" variant="outline" size="sm" onClick={() => onAddToTeam?.(name)}>
          {copy.addToTeam}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => openMerge(name, count, unit)}>
          {copy.mergeToMember}
        </Button>
      </>
    ) : null;

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose?.(); }}>
      <DialogContent hideClose
        className="fixed inset-y-0 right-0 left-auto flex h-full w-full max-w-[480px] translate-x-0 translate-y-0 flex-col gap-0 overflow-y-auto rounded-none border-l border-ds-border-subtle bg-ds-surface-overlay p-5 text-ds-text-primary shadow-[var(--ds-shadow-lg)] sm:max-w-[480px]"
        aria-label="Cần xử lý"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <DialogTitle className="text-base font-semibold text-ds-text-primary">Cần xử lý</DialogTitle>
          <DialogClose asChild>
            <button
              type="button"
              aria-label="Đóng"
              className="rounded p-1 text-ds-text-secondary hover:bg-ds-surface-muted hover:text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
            >
              <XIcon className="h-4 w-4" />
            </button>
          </DialogClose>
        </div>

        {empty ? <p className={LINE_CLASS}>{copy.empty}</p> : null}

        {unknownStaff.length ? (
          <Section title={copy.secDeclarations}>
            {unknownStaff.map((row) => (
              <LineWithActions
                key={row.name}
                text={fillCopy(copy.declarationLine, { name: row.name, n: row.declarations, date: formatDisplayDate(row.lastDate) })}
              >
                {addMergeButtons(row.name, row.declarations, "tờ khai")}
              </LineWithActions>
            ))}
          </Section>
        ) : null}

        {departedWithMst.length ? (
          <Section title={copy.secDepartedMst}>
            {departedWithMst.map((row) => (
              <LineWithActions key={row.memberId} text={fillCopy(copy.departedMstLine, { name: row.name, n: row.mst })}>
                <a className={LINK_CLASS} href={staffHref(row.name)}>{copy.handoverInMst}</a>
              </LineWithActions>
            ))}
          </Section>
        ) : null}

        {unknownMstStaff.length ? (
          <Section title={copy.secUnassignedMst}>
            {unknownMstStaff.map((row) => (
              <LineWithActions key={row.name} text={fillCopy(copy.unassignedMstLine, { name: row.name, n: row.mst })}>
                {addMergeButtons(row.name, row.mst, "MST")}
              </LineWithActions>
            ))}
          </Section>
        ) : null}

        {teamsWithoutLead.length ? (
          <Section title={copy.secNoLead}>
            {teamsWithoutLead.map((row) => (
              <LineWithActions key={row.teamId} text={row.name}>
                {canEdit ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onChooseLead?.(teams.find((team) => team.id === row.teamId) ?? { id: row.teamId, name: row.name })}
                  >
                    {copy.chooseLead}
                  </Button>
                ) : null}
              </LineWithActions>
            ))}
          </Section>
        ) : null}

        {membersWithoutAccount.length ? (
          <Section title={copy.secNoAccount}>
            {membersWithoutAccount.map((row) => (
              <LineWithActions key={row.memberId} text={row.name}>
                <a className={LINK_CLASS} href="?tab=accounts">{copy.openAccounts}</a>
              </LineWithActions>
            ))}
          </Section>
        ) : null}
      </DialogContent>

      {mergeTarget ? (
        <Dialog open onOpenChange={(nextOpen) => { if (!nextOpen) setMergeTarget(null); }}>
          <DialogContent className="max-w-md bg-ds-surface-overlay text-ds-text-primary" aria-label={`Gộp “${mergeTarget.name}” vào nhân viên`}>
            <DialogHeader>
              <DialogTitle className="text-base font-semibold">{`Gộp “${mergeTarget.name}” vào nhân viên`}</DialogTitle>
            </DialogHeader>
            <form onSubmit={submitMerge} className="flex flex-col gap-3">
              <label className="flex flex-col gap-1 text-sm font-medium text-ds-text-primary" htmlFor="merge-member">
                Nhân viên
                <select
                  id="merge-member"
                  value={mergeMemberId}
                  onChange={(event) => setMergeMemberId(event.target.value)}
                  className="rounded-md border border-ds-border-strong bg-ds-surface-card px-2 py-1.5 text-sm text-ds-text-primary"
                >
                  {activeMembers.map((member) => (
                    <option key={member.id} value={member.id}>{`${member.name} (${member.teamName})`}</option>
                  ))}
                </select>
              </label>
              <p className="text-sm text-ds-text-secondary">
                {`“${mergeTarget.name}” sẽ thành tên gọi khác của người này. ${mergeTarget.count} ${mergeTarget.unit} đang ghi tên đó sẽ được tính cho họ.`}
              </p>
              {mergeError ? (
                <p role="alert" className="rounded-md border border-ds-destructive/30 bg-ds-destructive-soft px-3 py-2 text-sm text-ds-destructive">
                  {mergeError}
                </p>
              ) : null}
              <DialogFooter>
                <Button type="submit" disabled={saving || !mergeMemberId}>
                  {saving ? DIALOGS.saving : copy.mergeToMember}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      ) : null}
    </Dialog>
  );
}
