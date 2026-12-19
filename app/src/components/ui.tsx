import { useEffect, useRef, useState, type ReactNode } from "react";
import { DISCLAIMER, UNIT_NOTE, money } from "../bridge/index.ts";
import { Icon } from "./icons.tsx";

export function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: { key: T; label: string }[];
  onChange: (key: T) => void;
}) {
  const index = options.findIndex((o) => o.key === value);
  return (
    <div className="segmented" role="group" aria-label={label} style={{ "--n": options.length, "--i": index } as React.CSSProperties}>
      <span className="segmented-thumb" aria-hidden="true" />
      {options.map((o) => (
        <button key={o.key} type="button" aria-pressed={o.key === value} onClick={() => onChange(o.key)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Disclaimer() {
  return (
    <p className="disclaimer" role="note">
      <Icon name="shield" size={15} />
      <span>{DISCLAIMER}</span>
    </p>
  );
}

export function SourceLink({ look = "button-tinted" }: { look?: string }) {
  return (
    <a className={`button ${look} source-link`} href="https://github.com/FredericAtlan/onestroke" target="_blank" rel="noreferrer">
      Source code on GitHub <Icon name="link" size={14} />
    </a>
  );
}

export const UnitNote = () => <p className="footnote">{UNIT_NOTE}</p>;

export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A figure that rolls to its new value. */
export function Counter({ value, format = money }: { value: number; format?: (n: number) => string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    if (reducedMotion() || document.hidden) {
      from.current = value;
      setShown(value);
      return;
    }
    const began = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - began) / 1100);
      const next = start + (value - start) * (1 - (1 - t) ** 3);
      from.current = next;
      setShown(t === 1 ? value : Math.round(next));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    // A screen that stops drawing still ends on the right figure.
    const last = setTimeout(() => {
      from.current = value;
      setShown(value);
    }, 1400);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(last);
    };
  }, [value]);
  return <>{format(shown)}</>;
}

/** Seconds left until a date (unix seconds), ticking. */
export function useSecondsLeft(until?: number) {
  const [now, setNow] = useState(() => Date.now() / 1000);
  useEffect(() => {
    if (!until) return;
    setNow(Date.now() / 1000);
    const timer = setInterval(() => setNow(Date.now() / 1000), 500);
    return () => clearInterval(timer);
  }, [until]);
  return until ? Math.max(0, Math.round(until - now)) : 0;
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  // The parent is told at once: some browsers hold the dialog's own event back in a hidden tab.
  const close = () => {
    ref.current?.close();
    onClose();
  };
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onClose={onClose} onClick={(e) => e.target === ref.current && close()}>
      <div className="sheet-body">
        <span className="sheet-grip" aria-hidden="true" />
        <header>
          <h2>{title}</h2>
          <button type="button" className="round-button" aria-label="Close" onClick={close}>
            <Icon name="cross" size={16} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
