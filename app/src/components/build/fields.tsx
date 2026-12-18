import type { ReactNode } from "react";
import { Icon } from "../icons.tsx";

export function Group({ step, title, children }: { step: number; title: string; children: ReactNode }) {
  return (
    <fieldset className="group">
      <legend><span>{step}</span>{title}</legend>
      <div className="list">{children}</div>
    </fieldset>
  );
}

export function NumberField({ label, hint, value, onChange, unit, min = 0, max = 100_000, step = 1 }: {
  label: string;
  hint?: string;
  value: number;
  onChange: (n: number) => void;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <label className="row field">
      <span className="row-main"><b>{label}</b>{hint && <small>{hint}</small>}</span>
      <span className="input">
        <input type="number" inputMode="decimal" value={Number.isNaN(value) ? "" : value} min={min} max={max} step={step}
          onChange={(e) => onChange(e.target.value === "" ? 0 : Number(e.target.value))} />
        {unit && <em>{unit}</em>}
      </span>
    </label>
  );
}

export function Toggle({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="row field">
      <span className="row-main"><b>{label}</b>{hint && <small>{hint}</small>}</span>
      <input type="checkbox" className="switch" role="switch" checked={value} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export function Choice<T extends string>({ label, hint, value, options, onChange }: {
  label: string;
  hint?: string;
  value: T;
  options: { key: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <label className="row field">
      <span className="row-main"><b>{label}</b>{hint && <small>{hint}</small>}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
      </select>
    </label>
  );
}

export function Remove({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="round-button" aria-label={label} onClick={onClick} disabled={disabled}>
      <Icon name="cross" size={14} />
    </button>
  );
}
