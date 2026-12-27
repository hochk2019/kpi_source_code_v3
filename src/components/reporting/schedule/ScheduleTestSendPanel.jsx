import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { scheduleUsesEmailChannel } from "./scheduleUtils.js";

export default function ScheduleTestSendPanel({ schedule, senderAddress, onSend, disabled = false }) {
  const [result, setResult] = useState(null);
  const [sending, setSending] = useState(false);
  const recipients = Array.isArray(schedule.recipients) ? schedule.recipients.filter(Boolean) : [];
  const blocked = !scheduleUsesEmailChannel(schedule) || !recipients.length
    ? "Bật kênh Email và lưu địa chỉ người nhận trước khi gửi thử."
    : !senderAddress
      ? "Cấu hình tài khoản gửi email trước khi gửi thử."
      : "";

  const send = async () => {
    if (blocked || sending || disabled) return;
    setSending(true);
    setResult(null);
    try {
      const response = await onSend(schedule, { senderAddress, recipients });
      setResult(response?.ok === true
        ? { ok: true, message: "Đã gửi báo cáo thử." }
        : { ok: false, message: response?.error || "Gửi thử chưa thành công." });
    } catch (error) {
      setResult({ ok: false, message: error?.message || "Gửi thử chưa thành công." });
    } finally {
      setSending(false);
    }
  };

  return (
    <section aria-label="Gửi thử báo cáo" className="grid min-w-0 gap-3 border-t border-ds-border-subtle pt-3">
      <p className="text-sm text-ds-text-secondary">Gửi một tệp Excel theo thông tin đã lưu của lịch này.</p>
      <dl className="grid min-w-0 gap-2 text-sm sm:grid-cols-2">
        <div className="min-w-0">
          <dt className="text-xs font-medium text-ds-text-secondary">Địa chỉ gửi</dt>
          <dd className="break-words text-ds-text-primary">{senderAddress || "Chưa cấu hình"}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs font-medium text-ds-text-secondary">Người nhận</dt>
          <dd className="break-words text-ds-text-primary">{recipients.join(", ") || "Chưa có người nhận"}</dd>
        </div>
      </dl>
      {blocked ? <p className="text-sm text-ds-text-secondary">{blocked}</p> : null}
      {result ? (
        <p
          role={result.ok ? "status" : "alert"}
          className={result.ok ? "text-sm text-ds-success-text" : "text-sm text-ds-destructive-text"}
        >
          {result.message}
        </p>
      ) : null}
      <Button
        type="button"
        variant="outline"
        className="w-fit"
        disabled={Boolean(blocked) || disabled || sending}
        onClick={send}
      >
        {sending ? "Đang gửi thử…" : "Gửi thử báo cáo"}
      </Button>
    </section>
  );
}
