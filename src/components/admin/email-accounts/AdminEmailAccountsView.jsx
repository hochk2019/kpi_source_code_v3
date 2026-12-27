import React, { useCallback, useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "@/shared/toast.js";
import { adminApi } from "../adminApi.js";
import { EMAIL_ACCOUNTS as copy, FRAME } from "../adminCopy.js";
import EmailAccountFormDialog from "./EmailAccountFormDialog.jsx";

function fallbackText(fallback) {
  if (fallback?.source === "default") {
    return fallback.smtpConfigured ? copy.fallbackDefault : copy.fallbackDefaultUnavailable;
  }
  if (fallback?.source === "environment") return copy.fallbackEnvironment;
  return copy.fallbackNone;
}

/** @param {{ api?: typeof adminApi, currentUser?: unknown }} [props] */
export default function AdminEmailAccountsView({ api = adminApi } = {}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState(null);
  const [saving, setSaving] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const [busyId, setBusyId] = useState("");

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    api
      .listSenderAccounts()
      .then((payload) => {
        setData(payload?.items ? payload : payload?.data ?? payload);
        setLoading(false);
      })
      .catch((apiError) => {
        setError(apiError?.message || copy.loadError);
        setLoading(false);
      });
  }, [api]);

  useEffect(() => {
    load();
  }, [load]);

  const items = Array.isArray(data?.items) ? data.items : [];
  const pending = loading || saving || Boolean(busyId);

  const saveAccount = async (payload) => {
    setSaving(true);
    setDialogError("");
    try {
      if (dialog?.id) {
        await api.updateSenderAccount(dialog.id, payload);
      } else {
        await api.createSenderAccount(payload);
      }
      toast.success?.(copy.saved, { prefix: false });
      setDialog(null);
      load();
    } catch (apiError) {
      setDialogError(apiError?.message || copy.loadError);
    } finally {
      setSaving(false);
    }
  };

  const verifyAccount = async (account) => {
    setBusyId(account.id);
    try {
      await api.verifySenderAccount(account.id);
      toast.success?.(copy.verifyOk, { prefix: false });
    } catch (apiError) {
      toast.error?.(apiError?.message || copy.loadError, { prefix: false });
    } finally {
      setBusyId("");
    }
  };

  const setDefault = async (account) => {
    setBusyId(account.id);
    try {
      const payload = await api.setDefaultSenderAccount(account.id);
      setData(payload?.items ? payload : payload?.data ?? payload);
      toast.success?.(copy.defaultSet, { prefix: false });
    } catch (apiError) {
      toast.error?.(apiError?.message || copy.loadError, { prefix: false });
    } finally {
      setBusyId("");
    }
  };

  return (
    <section aria-label="Tài khoản gửi email" className="flex min-w-0 flex-col gap-3 overflow-x-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {data ? <p className="text-sm text-ds-text-secondary">{fallbackText(data.fallback)}</p> : <span />}
        <Button type="button" disabled={pending} onClick={() => { setDialogError(""); setDialog({}); }}>
          {copy.add}
        </Button>
      </div>
      {loading ? (
        <p role="status" className="text-sm text-ds-text-muted">{FRAME.loading}</p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-ds-destructive">{error}</p>
      ) : null}
      {!loading && !error && items.length === 0 ? (
        <p className="text-sm text-ds-text-muted">{copy.empty}</p>
      ) : null}
      {items.length > 0 ? (
        <div
          role="region"
          aria-label={copy.tableLabel}
          tabIndex={0}
          className="min-w-0 overflow-x-auto focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
        >
          <table className="w-full min-w-[48rem] text-left text-sm">
            <thead>
              <tr className="border-b border-ds-border-subtle text-ds-text-secondary">
                <th className="py-2 pr-3 font-medium">Tên</th>
                <th className="min-w-40 py-2 pr-3 font-medium">Địa chỉ gửi</th>
                <th className="py-2 pr-3 font-medium">Loại</th>
                <th className="py-2 pr-3 font-medium">Trạng thái</th>
                <th className="py-2 font-medium">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {items.map((account) => (
                <tr key={account.id} className="border-b border-ds-border-subtle align-top">
                  <td className="py-2 pr-3 text-ds-text-primary">{account.name}</td>
                  <td className="py-2 pr-3 break-all text-ds-text-primary">{account.from}</td>
                  <td className="py-2 pr-3 text-ds-text-primary">
                    {account.provider === "gmail" ? copy.providers.gmail : copy.providers.company}
                  </td>
                  <td className="py-2 pr-3">
                    {account.isDefault ? <Badge>{copy.defaultBadge}</Badge> : "—"}
                  </td>
                  <td className="py-2">
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" variant="outline" disabled={pending} onClick={() => { setDialogError(""); setDialog(account); }}>
                        {copy.edit}
                      </Button>
                      <Button type="button" variant="outline" disabled={pending} onClick={() => verifyAccount(account)}>
                        {copy.verify}
                      </Button>
                      <Button type="button" variant="outline" disabled={pending || account.isDefault} onClick={() => setDefault(account)}>
                        {copy.setDefault}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {dialog ? (
        <EmailAccountFormDialog
          account={dialog.id ? dialog : null}
          busy={saving}
          error={dialogError}
          onClose={() => (!saving ? setDialog(null) : null)}
          onSave={saveAccount}
        />
      ) : null}
    </section>
  );
}
