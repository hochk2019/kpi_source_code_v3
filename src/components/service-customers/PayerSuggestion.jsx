import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { classifyMst, isAssignableMstKind } from "@/lib/mstValidation.js";
import { requestV4Json } from "@/lib/v4WriteRequest.js";
import { customerButton, customerInput } from "./customers.js";

export default function PayerSuggestion({ initialMst = "", initialDay, minDay, maxDay, onApply, onApplyBeneficiary, onManual, onClose }) {
  const dateId = useId();
  const [mst, setMst] = useState(initialMst);
  const [day, setDay] = useState(initialDay);
  const [validDay, setValidDay] = useState(true);
  const [result, setResult] = useState(null);
  const requestId = useRef(0);
  useEffect(() => () => { requestId.current += 1; }, []);

  const clearResult = useCallback(() => {
    requestId.current += 1;
    setResult(null);
  }, []);
  const updateDateValidity = useCallback((valid) => {
    setValidDay(valid);
    if (!valid) clearResult();
  }, [clearResult]);

  async function lookup() {
    const tax = classifyMst(mst);
    if (!isAssignableMstKind(tax.kind) || tax.leadingZeroLost) {
      setResult({ error: "Nhập MST hợp lệ và giữ đủ số 0 ở đầu." });
      return;
    }
    if (!validDay || !day || day < minDay || day > maxDay) {
      setResult({ error: "Chọn ngày làm dịch vụ trong kỳ tính điểm." });
      return;
    }
    const id = ++requestId.current;
    setResult({ busy: true });
    try {
      const response = await requestV4Json(
        "GET", "/api/v4/mst-roles/" + tax.normalized + "/payer?date=" + encodeURIComponent(day),
      );
      if (id !== requestId.current) return;
      if (response?.payer !== null && (!response?.payer?.id || !response.payer.name)) {
        throw new Error("Không đọc được gợi ý bên thuê. Hãy thử lại.");
      }
      const beneficiary = response.beneficiary?.taxCode === tax.normalized ? response.beneficiary : undefined;
      setResult({ payer: response.payer, alternatives: response.alternativePayers, beneficiary, day });
    } catch (err) {
      if (id === requestId.current) setResult({
        error: err?.status === 501 ? "Kho dữ liệu hiện tại chưa hỗ trợ gợi ý bên thuê." : err?.message || "Không tra được bên thuê.",
      });
    }
  }

  return (
    <div className="grid gap-2" onKeyDown={(event) => {
      if (event.key === "Enter" && event.target.tagName === "INPUT") event.preventDefault();
    }}>
      <label className="grid gap-1">
        MST doanh nghiệp được phục vụ
        <input type="text" inputMode="numeric" autoComplete="off" className={customerInput} value={mst}
          onChange={(event) => { setMst(event.target.value); clearResult(); }} />
      </label>
      <div className="grid gap-1">
        <label htmlFor={dateId}>Ngày làm dịch vụ để tra cứu</label>
        <DateInput id={dateId} value={day} min={minDay} max={maxDay}
          onValueChange={(value) => { setDay(value); clearResult(); }}
          onValidityChange={updateDateValidity} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className={customerButton} disabled={result?.busy} onClick={lookup}>
          {result?.busy ? "Đang tra bên thuê…" : "Tra bên thuê"}
        </Button>
        <Button type="button" variant="ghost" className={customerButton} onClick={onManual}>Chọn bên thuê thủ công</Button>
        <Button type="button" variant="ghost" className={customerButton} onClick={onClose}>Đóng tra cứu</Button>
      </div>
      {result?.error && <p role="alert" className="text-ds-destructive-text">{result.error}</p>}
      {result?.payer === null && (
        <div className="grid gap-2">
          <p role="status">Chưa có gợi ý bên thuê cho MST vào ngày đã chọn.</p>
          {result.beneficiary && (
            <Button type="button" variant="outline" className={customerButton}
              onClick={() => onApplyBeneficiary?.(result.beneficiary, result.day)}>
              Dùng doanh nghiệp này và chọn bên thuê
            </Button>
          )}
        </div>
      )}
      {result?.payer && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-ds-surface-muted p-2.5">
          <p role="status" className="min-w-0 break-words">
            Bên thuê được gợi ý <strong>{result.payer.name}</strong> ({result.payer.taxCode})
          </p>
          <Button type="button" className={customerButton} onClick={() => onApply(result.payer, result.day, result.beneficiary)}>Dùng gợi ý</Button>
          {result.alternatives?.map(item => (
            <Button key={item.id} type="button" variant="outline" className={customerButton}
              onClick={() => onApply(item, result.day, result.beneficiary)}>
              {item.taxCode === result.beneficiary?.taxCode ? "Trực tiếp" : item.name} ({item.taxCode})
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
