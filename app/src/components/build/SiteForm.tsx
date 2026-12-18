import { keptPct, money, type SiteConfig } from "../../bridge/index.ts";
import { Choice, Group, NumberField, Remove, Toggle } from "./fields.tsx";

export function SiteForm({ value: c, onChange }: { value: SiteConfig; onChange: (c: SiteConfig) => void }) {
  const set = <K extends keyof SiteConfig>(key: K, v: SiteConfig[K]) => onChange({ ...c, [key]: v });
  const total = c.stages.reduce((t, a) => t + a, 0);
  const of = (pct: number) => money((total * pct) / 100);

  return (
    <>
      <Group step={1} title="Who">
        <Toggle label="A site manager judges the work" hint={c.foreman ? "He approves or refuses, and never touches the money." : "The owner approves and pays himself."} value={c.foreman} onChange={(v) => set("foreman", v)} />
        {c.suppliers.map((s, i) => (
          <div key={i} className="row field">
            <input className="text" maxLength={32} aria-label={`Supplier ${i + 1} name`} value={s.name} onChange={(e) => set("suppliers", c.suppliers.map((x, n) => (n === i ? { ...x, name: e.target.value } : x)))} />
            <span className="input"><input type="number" aria-label={`Supplier ${i + 1} share`} value={s.pct} min={1} max={100} onChange={(e) => set("suppliers", c.suppliers.map((x, n) => (n === i ? { ...x, pct: Number(e.target.value) } : x)))} /><em>%</em></span>
            <Remove label={`Remove supplier ${i + 1}`} onClick={() => set("suppliers", c.suppliers.filter((_, n) => n !== i))} />
          </div>
        ))}
        <button type="button" className="row add" disabled={c.suppliers.length >= 4} onClick={() => set("suppliers", [...c.suppliers, { name: `Supplier ${c.suppliers.length + 1}`, pct: 20 }])}>
          Add a supplier paid directly from the price
        </button>
      </Group>

      <Group step={2} title="How much">
        {c.stages.map((a, i) => (
          <div key={i} className="row field">
            <span className="row-main"><b>{c.stages.length > 1 ? `Stage ${i + 1}` : "Price"}</b></span>
            <span className="input"><input type="number" aria-label={`Price of stage ${i + 1}`} value={a} min={1} onChange={(e) => set("stages", c.stages.map((x, n) => (n === i ? Number(e.target.value) : x)))} /></span>
            {c.stages.length > 1 && <Remove label={`Remove stage ${i + 1}`} onClick={() => set("stages", c.stages.filter((_, n) => n !== i))} />}
          </div>
        ))}
        <button type="button" className="row add" disabled={c.stages.length >= 16} onClick={() => set("stages", [...c.stages, c.stages[c.stages.length - 1] ?? 1_000])}>Add a stage</button>
        <NumberField label="Builder's bond" hint={`The builder puts ${of(c.bondPct)} down and loses it if he lets the owner down.`} value={c.bondPct} unit="%" onChange={(v) => set("bondPct", v)} />
        <NumberField label="Advance at signature" hint={`${of(c.advancePct)} leaves for the builder as soon as the owner signs.`} value={c.advancePct} unit="%" onChange={(v) => set("advancePct", v)} />
        <NumberField label="Kept for the warranty" hint={`${of(keptPct(c))} is held back after approval${keptPct(c) < c.retentionPct ? ": all that is left after the advance" : ""}.`} value={c.retentionPct} unit="%" onChange={(v) => set("retentionPct", v)} />
        <Toggle label="On credit" hint={c.credit ? "Nothing is set aside. Approval creates a debt that joins the cancel-out round." : `${money(total)} is held safely at signature.`} value={c.credit} onChange={(v) => set("credit", v)} />
      </Group>

      <Group step={3} title="When">
        <NumberField label="Deadline" hint="Time to declare the work done." value={c.deadlineMin} unit="min" min={2} max={60} onChange={(v) => set("deadlineMin", v)} />
        <NumberField label="Contest delay" hint={c.contestMin ? "The owner may contest an approval during this time." : "An approval pays at once."} value={c.contestMin} unit="min" max={30} onChange={(v) => set("contestMin", v)} />
        <NumberField label="Waiting period when blocked" hint="After it, the site manager's last word applies." value={c.blockMin} unit="min" min={1} max={30} onChange={(v) => set("blockMin", v)} />
        {c.retentionPct > 0 && <NumberField label="Warranty length" value={c.retentionMin} unit="min" min={1} onChange={(v) => set("retentionMin", v)} />}
      </Group>

      <Group step={4} title="In case of trouble">
        <NumberField label="Penalty per late period" hint={`${of(c.latePct)} less for each period of delay.`} value={c.latePct} unit="%" onChange={(v) => set("latePct", v)} />
        <NumberField label="Penalty ceiling" hint={`Never more than ${of(c.lateCapPct)}.`} value={c.lateCapPct} unit="%" max={99} onChange={(v) => set("lateCapPct", v)} />
        <NumberField label="Length of a period" value={c.latePeriodMin} unit="min" min={1} max={10} onChange={(v) => set("latePeriodMin", v)} />
        <Choice label="What the builder does" value={c.delivery} onChange={(v) => set("delivery", v)} options={[
          { key: "ontime", label: "Finishes on time" }, { key: "late1", label: "One period late" },
          { key: "late2", label: "Two periods late" }, { key: "never", label: "Never delivers" }]} />
        {c.delivery !== "never" && (
          <Choice label="What happens then" value={c.verdict} onChange={(v) => set("verdict", v)} options={[
            { key: "approve", label: "Work approved" }, { key: "partial", label: "Approved with reservations" },
            { key: "refuse", label: "Work refused" }, { key: "silent", label: "Nobody answers" }, { key: "contest", label: "Approved, then contested" }]} />
        )}
        {c.verdict === "partial" && <NumberField label="Share approved" value={c.partialPct} unit="%" min={1} max={99} onChange={(v) => set("partialPct", v)} />}
      </Group>
    </>
  );
}
