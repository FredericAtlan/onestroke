import type { CircleConfig } from "../../bridge/index.ts";
import { Group, Remove } from "./fields.tsx";

export function CircleForm({ value: c, onChange }: { value: CircleConfig; onChange: (c: CircleConfig) => void }) {
  const company = (i: number, patch: Partial<CircleConfig["companies"][number]>) =>
    onChange({ ...c, companies: c.companies.map((x, n) => (n === i ? { ...x, ...patch } : x)) });
  const debt = (i: number, patch: Partial<CircleConfig["debts"][number]>) =>
    onChange({ ...c, debts: c.debts.map((x, n) => (n === i ? { ...x, ...patch } : x)) });
  const remove = (i: number) => {
    const shift = (n: number) => (n > i ? n - 1 : n);
    onChange({
      ...c,
      companies: c.companies.filter((_, n) => n !== i),
      debts: c.debts.filter((d) => d.from !== i && d.to !== i).map((d) => ({ ...d, from: shift(d.from), to: shift(d.to) })),
    });
  };
  const options = c.companies.map((x, i) => <option key={i} value={i}>{x.name || `Company ${i + 1}`}</option>);

  return (
    <>
      <Group step={1} title="Who, and the cash each brings">
        {c.companies.map((x, i) => (
          <div key={i} className="row field">
            <input className="text" maxLength={32} aria-label={`Name of company ${i + 1}`} value={x.name} onChange={(e) => company(i, { name: e.target.value })} />
            <span className="input"><input type="number" min={0} aria-label={`Cash of ${x.name}`} value={x.cash} onChange={(e) => company(i, { cash: Number(e.target.value) })} /><em>cash</em></span>
            <Remove label={`Remove ${x.name}`} disabled={c.companies.length <= 2} onClick={() => remove(i)} />
          </div>
        ))}
        <button type="button" className="row add" disabled={c.companies.length >= 6}
          onClick={() => onChange({ ...c, companies: [...c.companies, { name: `Company ${c.companies.length + 1}`, cash: 0 }] })}>Add a company</button>
      </Group>

      <Group step={2} title="Who owes whom">
        {c.debts.map((d, i) => (
          <div key={i} className="row field debt-row">
            <select aria-label={`Invoice ${i + 1}: debtor`} value={d.from} onChange={(e) => debt(i, { from: Number(e.target.value) })}>{options}</select>
            <em>owes</em>
            <select aria-label={`Invoice ${i + 1}: creditor`} value={d.to} onChange={(e) => debt(i, { to: Number(e.target.value) })}>{options}</select>
            <span className="input"><input type="number" min={1} aria-label={`Invoice ${i + 1}: amount`} value={d.amount} onChange={(e) => debt(i, { amount: Number(e.target.value) })} /></span>
            <Remove label={`Remove invoice ${i + 1}`} onClick={() => onChange({ ...c, debts: c.debts.filter((_, n) => n !== i) })} />
          </div>
        ))}
        <button type="button" className="row add" disabled={c.debts.length >= 16}
          onClick={() => onChange({ ...c, debts: [...c.debts, { from: c.debts.length % c.companies.length, to: (c.debts.length + 1) % c.companies.length, amount: 1_000 }] })}>Add an invoice</button>
      </Group>
    </>
  );
}
