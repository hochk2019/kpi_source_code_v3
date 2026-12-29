import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import MstRoleSection from "./MstRoleSection.jsx";

function followProfile(stack, related) {
  const index = stack.findIndex(entry => entry.taxCode === related.taxCode);
  return index < 0 ? [...stack, related] : stack.slice(0, index + 1);
}

export function PartnerProfileDialog({ profile, rows, onSelect, onClose, onRoleSaved }) {
  const [related, setRelated] = useState([]);
  const [versions, setVersions] = useState([]);
  const [editing, setEditing] = useState(false);
  const stack = [profile, ...related];
  const current = stack.at(-1);
  const partners = rows.filter(row => row.taxCode && row.kind !== "unlisted");
  const index = partners.findIndex(row => row.taxCode === profile.taxCode);
  const canStep = !editing && !related.length && index >= 0 && partners.length > 1;
  const step = delta => onSelect(partners[(index + delta + partners.length) % partners.length]);
  function afterSave() {
    // Quay lại sau khi chỉ xem vẫn giữ tìm kiếm. Sau khi lưu, hồ sơ cha cần lấy lại liên kết.
    if (related.length) setVersions(prev => stack.map((_, depth) =>
      (prev[depth] ?? 0) + (depth < related.length ? 1 : 0)));
    onRoleSaved?.();
  }
  const title = useRef(null);
  const iconClass = "inline-flex size-9 items-center justify-center rounded-md text-ds-text-secondary hover:bg-ds-surface-muted hover:text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring";

  useEffect(() => {
    if (!title.current?.parentElement?.contains(document.activeElement)) title.current?.focus();
  }, [current.taxCode]);

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className="top-[3dvh] max-h-[94dvh] min-w-0 translate-y-0 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden border-ds-border-subtle bg-ds-surface-card p-0 text-ds-text-primary sm:top-[max(3dvh,calc(50dvh-310px))] sm:max-h-[min(94dvh,calc(50dvh+280px))] sm:max-w-[min(860px,94vw)]">
        <div className="flex min-h-13 min-w-0 items-center gap-1 border-b border-ds-border-subtle py-2 pr-14 pl-3 sm:pl-6">
          <DialogTitle tabIndex={-1} ref={title} className="mr-auto text-base font-semibold outline-none">Hồ sơ đối tác</DialogTitle>
          <DialogDescription className="sr-only">Thông tin doanh nghiệp, quan hệ với Golden và lịch sử.</DialogDescription>
          {canStep && <div role="group" aria-label="Chuyển hồ sơ đối tác" className="mr-1 flex items-center">
            <button type="button" className={iconClass} onClick={() => step(-1)} aria-label="Đối tác trước" title="Đối tác trước"><ChevronLeft size={17} /></button>
            <span aria-live="polite" className="min-w-12 text-center whitespace-nowrap text-sm tabular-nums text-ds-text-secondary">{index + 1} / {partners.length}</span>
            <button type="button" className={iconClass} onClick={() => step(1)} aria-label="Đối tác tiếp theo" title="Đối tác tiếp theo"><ChevronRight size={17} /></button>
          </div>}
        </div>
        {stack.map((item, depth) => (
          <div key={item.taxCode} hidden={item !== current} className="min-w-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
            {depth > 0 && !editing && <Button type="button" variant="link" size="sm" className="mb-2 px-0"
              onClick={() => setRelated(prev => prev.slice(0, -1))}><ArrowLeft /> Về hồ sơ trước</Button>}
            <MstRoleSection key={versions[depth] ?? 0} mst={item.taxCode} company={item.fullName || item.name}
              opensDeclarations={item.opensDeclarations} handlesServices={item.handlesServices}
              onProfileEdit={setEditing} onRoleSaved={afterSave}
              onOpenProfile={next => setRelated(followProfile(stack, next).slice(1))} />
          </div>
        ))}
      </DialogContent>
    </Dialog>
  );
}

export function MstRoleProfileContent({ profile, onBack, onRoleSaved }) {
  const [trail, setTrail] = useState([profile]);
  const heading = useRef(null);
  const current = trail.at(-1);

  useEffect(() => {
    heading.current?.focus();
  }, [current.taxCode]);

  function openProfile(related) {
    setTrail(stack => followProfile(stack, related));
  }

  return (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 ref={heading} tabIndex={-1} className="min-w-0 break-words font-medium text-ds-text-primary">
          {current.name} <span className="font-normal text-ds-text-secondary">({current.taxCode})</span>
        </h3>
        {trail.length > 1 || onBack ? (
          <Button type="button" variant="outline" size="sm"
            onClick={() => { if (trail.length > 1) setTrail((stack) => stack.slice(0, -1)); else onBack?.(); }}>
            Về hồ sơ trước
          </Button>
        ) : null}
      </div>
      <MstRoleSection key={current.taxCode} mst={current.taxCode} company={current.name}
        opensDeclarations={current.opensDeclarations} handlesServices={current.handlesServices}
        onOpenProfile={openProfile} onRoleSaved={updated => {
          if (updated) setTrail(stack => stack.map(item => item.taxCode === updated.taxCode ? { ...item, name: updated.fullName } : item));
          onRoleSaved?.();
        }} />
    </div>
  );
}

export default function MstRoleProfileDialog({ profile, onClose, onRoleSaved }) {
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[90dvh] min-w-0 grid-cols-[minmax(0,1fr)] overflow-y-auto overscroll-contain">
        <DialogTitle>Vai trò MST</DialogTitle>
        <DialogDescription className="sr-only">Quan hệ với Golden, đại lý HQ và lịch sử vai trò.</DialogDescription>
        <MstRoleProfileContent key={profile.taxCode} profile={profile} onRoleSaved={onRoleSaved} />
      </DialogContent>
    </Dialog>
  );
}
