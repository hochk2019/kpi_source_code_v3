import React, { useState } from "react";

import { Button } from "@/components/ui/button";
import { OPERATOR_COPY, fillOperatorCopy } from "./operatorCopy.js";
import { rowOperatorState, splitTransmitTime } from "./operatorState.js";

const copy = OPERATOR_COPY.block;
const MACHINES_TAB_HREF = "?tab=mst-hq&mstTab=machines";

function atText(value, sameDateAs = "") {
  const { date, time } = splitTransmitTime(value);
  if (!date) return "";
  if (sameDateAs && sameDateAs === date && time) return time;
  return time ? `${date} ${time}` : date;
}

/**
 * Khối "Người truyền" trong tab Thông tin (design 6.2): người/máy đã quy về, nguồn bằng chữ,
 * ba máy kèm giờ, "Tờ nhập từ XML"; tờ chưa gán người có gợi ý và nút "Gán cho <người>".
 * `row.operator` null (chưa có thông tin máy) thì không hiện gì.
 */
export default function OperatorBlock({ row, canEdit = false, onAssign, onReview }) {
  const [busy, setBusy] = useState(false);
  const operator = row?.operator;
  if (!operator) return null;
  const state = rowOperatorState(row);
  const pc = operator.transmitPc || "";
  const person = operator.actualStaff || "";
  const headline = person && pc ? fillOperatorCopy(copy.personWithMachine, { name: person, pc }) : person || pc || "—";
  const source = copy.sources[operator.transmitSource] ?? "";

  const officialDate = splitTransmitTime(operator.officialAt).date;
  const machines = [
    operator.officialPc ? fillOperatorCopy(copy.machineOfficial, { pc: operator.officialPc, at: atText(operator.officialAt) }).trim() : "",
    operator.provisionalPc
      ? fillOperatorCopy(copy.machineProvisional, { pc: operator.provisionalPc, at: atText(operator.provisionalAt, officialDate) }).trim()
      : "",
    operator.draftPc ? fillOperatorCopy(copy.machineDraft, { pc: operator.draftPc, n: Number(operator.draftFields) || 0 }) : "",
  ].filter(Boolean);

  const assign = async () => {
    setBusy(true);
    try {
      await onAssign?.(person);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="grid gap-1.5 border-t border-ds-border-subtle pt-3" aria-label={copy.title} data-testid="operator-block">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-ds-text-primary">{copy.title}</h3>
          <p className="mt-0.5 break-words text-sm text-ds-text-primary">{headline}</p>
          {source && <p className="text-xs text-ds-text-secondary">Nguồn {source}</p>}
        </div>
        {onReview && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onReview}>Xem xử lý lệch ECUS</Button>}
      </div>
      {machines.length > 0 && (
        <details className="text-xs text-ds-text-secondary">
          <summary className="w-fit cursor-pointer rounded py-1 font-medium focus-visible:outline-2 focus-visible:outline-ds-accent-ring pointer-coarse:min-h-11">
            Các bước khai trên ECUS
          </summary>
          <ul className="mt-1 grid gap-1 border-l border-ds-border-subtle pl-3 tabular-nums">
            {machines.map((machine) => <li key={machine}>{machine}</li>)}
          </ul>
        </details>
      )}
      {operator.isImportXml && <p className="text-xs text-ds-text-secondary">{copy.xmlImport}</p>}
      {state === "pending_machine" && pc ? (
        <a href={MACHINES_TAB_HREF} className="mt-1 inline-block text-sm text-ds-accent underline-offset-2 hover:underline">
          {fillOperatorCopy(copy.pendingLink, { pc })}
        </a>
      ) : null}
      {state === "unassigned" && person ? (
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <span className="text-sm text-ds-text-secondary">{fillOperatorCopy(copy.suggestion, { name: person, pc })}</span>
          {canEdit ? (
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void assign()}>
              {busy ? copy.assigning : fillOperatorCopy(copy.assign, { name: person })}
            </Button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
