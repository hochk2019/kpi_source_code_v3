import React, { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import MstRoleSection from "./MstRoleSection.jsx";

export function MstRoleProfileContent({ profile, onBack, onRoleSaved }) {
  const [trail, setTrail] = useState([profile]);
  const heading = useRef(null);
  const current = trail.at(-1);

  useEffect(() => {
    heading.current?.focus();
  }, [current.taxCode]);

  function openProfile(related) {
    setTrail((stack) => {
      const index = stack.findIndex((entry) => entry.taxCode === related.taxCode);
      return index < 0 ? [...stack, related] : stack.slice(0, index + 1);
    });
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
