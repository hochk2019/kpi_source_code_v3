import React, { useEffect, useRef, useState } from "react";

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { EMAIL_ACCOUNTS as copy } from "../adminCopy.js";

const FIELD_CLASS =
  "h-9 w-full min-w-0 rounded-md border border-ds-border-strong bg-ds-surface-card px-2 text-sm text-ds-text-primary";
const CREDENTIAL_FIELDS = ["provider", "gmailAddress", "host", "port", "tls", "user"];

const EMPTY_FORM = {
  name: "",
  provider: "gmail",
  gmailAddress: "",
  host: "",
  port: "587",
  tls: "starttls",
  from: "",
  user: "",
  password: "",
};

function formFromAccount(account) {
  if (!account) {
    return { ...EMPTY_FORM };
  }
  return {
    name: account.name || "",
    provider: account.provider === "company" ? "company" : "gmail",
    gmailAddress: account.provider === "gmail" ? account.from || "" : "",
    host: account.host || "",
    port: String(account.port || 587),
    tls: account.tls === "implicit" ? "implicit" : "starttls",
    from: account.from || "",
    user: account.user || "",
    password: "",
  };
}

export default function EmailAccountFormDialog({ account = null, busy = false, error = "", onClose, onSave }) {
  const [form, setForm] = useState(() => formFromAccount(account));
  const nameRef = useRef(null);
  const editing = Boolean(account?.id);
  const original = formFromAccount(account);
  const keepPassword = account?.hasPassword && CREDENTIAL_FIELDS.every((key) => form[key] === original[key]);

  useEffect(() => {
    setForm(formFromAccount(account));
    nameRef.current?.focus();
  }, [account]);

  const setField = (key, value) => {
    setForm((current) => ({
      ...current,
      [key]: value,
      ...(CREDENTIAL_FIELDS.includes(key) && value !== current[key] ? { password: "" } : {}),
    }));
  };

  const submit = (event) => {
    event.preventDefault();
    if (busy) return;
    const payload = {
      name: form.name.trim(),
      provider: form.provider,
    };
    if (form.provider === "gmail") {
      payload.gmailAddress = form.gmailAddress.trim();
      payload.from = form.gmailAddress.trim();
      if (form.password) payload.appPassword = form.password;
    } else {
      payload.host = form.host.trim();
      payload.port = Number(form.port);
      payload.tls = form.tls;
      payload.from = form.from.trim();
      payload.user = form.user.trim();
      if (form.password) payload.password = form.password;
    }
    onSave(payload);
  };

  return (
    <Dialog open onOpenChange={(next) => (!next && !busy ? onClose() : null)}>
      <DialogContent className="max-h-[calc(100vh-2rem)] w-[min(100vw-1.5rem,32rem)] max-w-[min(100vw-1.5rem,32rem)] overflow-y-auto overflow-x-hidden" aria-label={editing ? copy.edit : copy.add}>
        <DialogTitle asChild>
          <h2 className="text-base font-semibold text-ds-text-primary">{editing ? copy.edit : copy.add}</h2>
        </DialogTitle>
        <form onSubmit={submit} className="flex min-w-0 flex-col gap-3 pt-1" noValidate aria-label={editing ? copy.edit : copy.add}>
          <div>
            <label htmlFor="sender-account-name" className="block pb-1 text-sm font-medium text-ds-text-primary">
              {copy.name}
            </label>
            <input
              id="sender-account-name"
              ref={nameRef}
              value={form.name}
              onChange={(event) => setField("name", event.target.value)}
              autoComplete="off"
              className={FIELD_CLASS}
            />
          </div>
          <fieldset className="min-w-0">
            <legend className="pb-1 text-sm font-medium text-ds-text-primary">Loại kết nối</legend>
            <div className="flex flex-wrap gap-3">
              <label className="inline-flex items-center gap-2 text-sm text-ds-text-primary">
                <input
                  type="radio"
                  name="sender-provider"
                  checked={form.provider === "gmail"}
                  onChange={() => setField("provider", "gmail")}
                />
                {copy.providers.gmail}
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-ds-text-primary">
                <input
                  type="radio"
                  name="sender-provider"
                  checked={form.provider === "company"}
                  onChange={() => setField("provider", "company")}
                />
                {copy.providers.company}
              </label>
            </div>
          </fieldset>
          {form.provider === "gmail" ? (
            <>
              <div>
                <label htmlFor="sender-gmail-address" className="block pb-1 text-sm font-medium text-ds-text-primary">
                  {copy.gmailAddress}
                </label>
                <input
                  id="sender-gmail-address"
                  type="email"
                  value={form.gmailAddress}
                  onChange={(event) => setField("gmailAddress", event.target.value)}
                  autoComplete="off"
                  className={FIELD_CLASS}
                />
              </div>
              <p className="text-xs text-ds-text-muted">{copy.appPasswordHint}</p>
            </>
          ) : (
            <>
              <div>
                <label htmlFor="sender-host" className="block pb-1 text-sm font-medium text-ds-text-primary">
                  {copy.host}
                </label>
                <input
                  id="sender-host"
                  value={form.host}
                  onChange={(event) => setField("host", event.target.value)}
                  autoComplete="off"
                  className={FIELD_CLASS}
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="sender-port" className="block pb-1 text-sm font-medium text-ds-text-primary">
                    {copy.port}
                  </label>
                  <input
                    id="sender-port"
                    inputMode="numeric"
                    value={form.port}
                    onChange={(event) => setField("port", event.target.value)}
                    className={FIELD_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="sender-tls" className="block pb-1 text-sm font-medium text-ds-text-primary">
                    {copy.tls}
                  </label>
                  <select
                    id="sender-tls"
                    value={form.tls}
                    onChange={(event) => setField("tls", event.target.value)}
                    className={FIELD_CLASS}
                  >
                    <option value="implicit">{copy.tlsImplicit}</option>
                    <option value="starttls">{copy.tlsStarttls}</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="sender-from" className="block pb-1 text-sm font-medium text-ds-text-primary">
                  {copy.from}
                </label>
                <input
                  id="sender-from"
                  type="email"
                  value={form.from}
                  onChange={(event) => setField("from", event.target.value)}
                  autoComplete="off"
                  className={FIELD_CLASS}
                />
              </div>
              <div>
                <label htmlFor="sender-user" className="block pb-1 text-sm font-medium text-ds-text-primary">
                  {copy.user}
                </label>
                <input
                  id="sender-user"
                  value={form.user}
                  onChange={(event) => setField("user", event.target.value)}
                  autoComplete="off"
                  className={FIELD_CLASS}
                />
              </div>
            </>
          )}
          <div>
            <label htmlFor="sender-password" className="block pb-1 text-sm font-medium text-ds-text-primary">
              {form.provider === "gmail" ? copy.appPassword : copy.password}
            </label>
            <input
              id="sender-password"
              type="password"
              value={form.password}
              onChange={(event) => setField("password", event.target.value)}
              autoComplete="new-password"
              className={FIELD_CLASS}
            />
            {editing && keepPassword ? (
              <p className="pt-1 text-xs text-ds-text-muted">{copy.keepPasswordHint}</p>
            ) : null}
          </div>
          {error ? (
            <p role="alert" className="text-sm text-ds-destructive">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
              {copy.close}
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? copy.loading : copy.save}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
