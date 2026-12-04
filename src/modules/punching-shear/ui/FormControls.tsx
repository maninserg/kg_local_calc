import { useId, useState, type ReactNode } from "react";
import { cn } from "./utils";

interface NumberFieldProps {
  label: string;
  value: number;
  unit?: string;
  onChange: (value: number) => void;
  hint?: string;
  decimals?: number;
}

function formatInputValue(value: number, decimals?: number) {
  if (!Number.isFinite(value)) return "";
  const rounded = decimals === undefined ? value : Number(value.toFixed(decimals));
  return String(rounded).replace(".", ",");
}

export function NumberField({ label, value, unit, onChange, hint, decimals }: NumberFieldProps) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(formatInputValue(value, decimals));

  const displayedValue = focused ? draft : formatInputValue(value, decimals);

  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium leading-5 text-foreground">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={displayedValue}
          onFocus={() => {
            setDraft(formatInputValue(value, decimals));
            setFocused(true);
          }}
          onBlur={() => setFocused(false)}
          onChange={(event) => {
            const next = event.target.value;
            setDraft(next);
            const normalized = next.replace(/\s/g, "").replace(",", ".");
            onChange(normalized === "" || normalized === "-" ? 0 : Number(normalized));
          }}
          className={cn(
            "h-11 w-full border border-input bg-card px-3 py-2 font-mono text-[15px] text-foreground outline-none transition-colors",
            "hover:border-foreground/40 focus:border-primary focus:ring-2 focus:ring-primary/20",
            unit && (unit.length > 4 ? "pr-20" : "pr-14"),
          )}
        />
        {unit ? (
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center whitespace-nowrap text-xs text-muted-foreground">
            {unit}
          </span>
        ) : null}
      </div>
      {hint ? <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

interface SelectFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  hint?: string;
}

export function SelectField({ label, value, onChange, children, hint }: SelectFieldProps) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium leading-5 text-foreground">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 w-full cursor-pointer border border-input bg-card px-3 py-2 text-sm text-foreground outline-none transition-colors hover:border-foreground/40 focus:border-primary focus:ring-2 focus:ring-primary/20"
      >
        {children}
      </select>
      {hint ? <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function FormSection({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="border-t border-border pt-5 first:border-t-0 first:pt-0">
      <div className="mb-4">
        <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-foreground">{title}</h2>
        {description ? <p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}
