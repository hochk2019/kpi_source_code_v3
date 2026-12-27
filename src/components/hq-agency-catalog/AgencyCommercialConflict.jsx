import React from "react";

export default function AgencyCommercialConflict({ error }) {
  if (!error) return null;
  const clients = error.code === "hq_agency_commercial_clients" ? error.details?.clients : null;
  return (
    <div role="alert" className="min-w-0 text-sm text-ds-destructive-text">
      <p>{error.message}</p>
      {Array.isArray(clients) && clients.length > 0 && (
        <ul aria-label="Khách còn liên kết" className="mt-2 max-h-40 list-disc space-y-1 overflow-y-auto pl-5 text-ds-text-secondary">
          {clients.map(({ taxCode, name }) => <li key={taxCode} className="break-words">{name} ({taxCode})</li>)}
        </ul>
      )}
    </div>
  );
}
