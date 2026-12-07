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
export default function OperatorBlock({ row, canEdit = false, onAssign }) {
  const [busy, setBusy] = useState(false);
  const operator = row?.operator;
  if (!operator) return null;
  const state = rowOperatorState(row);
  const pc = operator.transmitPc || "";
  const person = operator.actualStaff || "";
  const headline = person && pc ? fillOperatorCopy(copy.personWithMachine, { name: person, pc }) : pc || "—";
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
    <section className="mt-3 border-t border-ds-border-subtle pt-3" aria-label={copy.title} data-testid="operator-block">
      <h3 className="text-sm font-semibold text-ds-text-primary">{copy.title}</h3>
      <p className="mt-1 text-sm text-ds-text-primary">
        {headline}
        {source ? <span className="text-ds-text-secondary"> · {source}</span> : null}
      </p>
      {machines.length ? <p className="mt-0.5 text-xs text-ds-text-secondary tabular-nums">{machines.join(" · ")}</p> : null}
      {operator.isImportXml ? <p className="mt-0.5 text-xs text-ds-text-secondary">{copy.xmlImport}</p> : null}
      {state === "pending_machine" && pc ? (
        <a href={MACHINES_TAB_HREF} className="mt-1 inline-block text-sm text-ds-accent underline-offset-2 hover:underline">
          {fillOperatorCopy(copy.pendingLink, { pc })}
        </a>
      ) : null}
      {state === "unassigned" && person ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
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
