export default function RuleNumberInput({
  id = undefined,
  value,
  onChange,
  step = "0.1",
  disabled = false,
  ariaLabel = undefined,
  ariaDescribedBy = undefined,
}) {
  const display = value === 0 ? 0 : value ?? "";

  return (
    <input
      id={id}
      type="number"
      step={step}
      value={display}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      onChange={(event) => {
        const raw = event.target.value;
        if (raw === "") {
          onChange("");
          return;
        }
        const parsed = Number(raw);
        onChange(Number.isFinite(parsed) ? parsed : 0);
      }}
      className="w-full rounded-md border border-ds-border-strong bg-ds-surface-card px-2 py-1.5 text-sm text-ds-text-primary"
    />
  );
}