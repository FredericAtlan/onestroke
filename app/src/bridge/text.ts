// Everyday words and number formats. Engine texts are rewritten here, never in components.

const ROLE_NAMES: Record<string, string> = {
  manager: "Circle manager",
  issuer: "Test money issuer",
  owner: "Owner",
  artisan: "Builder",
  foreman: "Site manager",
  foreman2: "New site manager",
  second: "Second company",
  stranger: "Stranger",
  bot: "Automatic timer",
  broke: "Empty-pocket timer",
  solver: "Matching program",
  solver2: "Second matcher",
  joinery: "Joinery",
  trader: "Timber trader",
  haulier: "Haulier",
  workshop: "Workshop",
  wholesaler: "Wholesaler",
  financier: "Financier",
  sawmill: "Sawmill",
  a: "Business A",
  b: "Business B",
  c: "Business C",
  robots: "Third parties",
};

export function roleName(key: string, label?: string): string {
  if (key === "second" && label) return /supplier/i.test(label) ? "Supplier" : "Second builder";
  if (/^robot\d$/.test(key)) return `Third party ${key.slice(5)}`;
  return ROLE_NAMES[key] ?? label ?? key;
}

const num = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
export const money = (n: number) => num.format(n);
export const signed = (n: number) => (n > 0 ? `+${num.format(n)}` : num.format(n).replace("-", "−"));

export const UNIT_NOTE = "Amounts in EURT, practice money with no real value.";
export const DISCLAIMER = "Testnet. Test accounts and test money. Not audited. Example figures.";

const WORDS: [RegExp, string][] = [
  [/\bthe keeper bot calls execute\b/g, "the automatic timer releases the money"],
  [/\bKeeper bot calls execute\b/g, "The automatic timer releases the money"],
  [/\bsite foreman\b/g, "site manager"],
  [/\bSite foreman\b/g, "Site manager"],
  [/\bcalls execute himself\b/gi, "releases the money himself"],
  [/\bcalls execute\b/gi, "triggers the release"],
  [/\bcall execute\b/gi, "trigger the release"],
  [/\bexecute is open\b/gi, "The release is open"],
  [/^Execute\b/g, "Release attempt"],
  [/\bcaller executes\b/gi, "caller triggers the release"],
  [/\bexecute\b/gi, "release"],
  [/\bheld safely money\b/g, "money held safely"],
  [/\bThe order is ordered\b/g, "The order is still waiting for the work"],
  [/\bThe order is declared\b/g, "The order is still waiting for approval"],
  [/\bManager (?=(closes|approves|excludes))/g, "The circle manager "],
  [/\bkeeper bot\b/gi, "automatic timer"],
  [/\bbot\b/g, "timer"],
  [/\bBot\b/g, "Timer"],
  [/\bsolvers\b/g, "matching programs"],
  [/\bSolver proposes\b/g, "The matching program proposes"],
  [/\bsolver\b/g, "matching program"],
  [/\bSolver\b/g, "Matching program"],
  [/\bNetting round\b/g, "Cancel-out round"],
  [/\bnetting round\b/g, "cancel-out round"],
  [/\bnets with\b/g, "cancels out against"],
  [/, not an escrow/g, "; nothing was set aside"],
  [/\bnothing locked\b/g, "nothing set aside"],
  [/\b1 debt\(s\)/g, "1 debt"],
  [/\bdebt\(s\)/g, "debts"],
  [/\bSecond artisan\b/g, "Second builder"],
  [/\blocked money\b/g, "money held safely"],
  [/\blocks\b/g, "sets aside"],
  [/\blocked\b/g, "held safely"],
  [/\bforeman\b/g, "site manager"],
  [/\bForeman\b/g, "Site manager"],
  [/\bartisan\b/g, "builder"],
  [/\bArtisan\b/g, "Builder"],
];

export function plain(text: string): string {
  let out = text;
  for (const [from, to] of WORDS) out = out.replace(from, to);
  out = out.replace(/(?<![\w.,])(\d{4,})(?![\w])/g, (n) => num.format(Number(n)));
  return out.charAt(0).toUpperCase() + out.slice(1);
}

/** Step labels name roles by their key ("a records a debt of 500 to b"). */
export function stepLabel(label: string, roleKeys: string[]): string {
  let out = label;
  for (const key of roleKeys) {
    out = out
      .replace(new RegExp(`^${key}(?= (records|deposits|contributes|accepts)\\b)`), roleName(key))
      .replace(new RegExp(`(?<= to )${key}(?=$)`), roleName(key));
  }
  if (/^balances:/.test(out)) {
    for (const key of roleKeys) out = out.replace(new RegExp(`(?<=[:,] )${key}(?= )`), roleName(key));
  }
  // "Order:" adds nothing when there is only one order; "Order A:" or "Stage 2:" keep their mark.
  return plain(out.replace(/^Order: /, ""));
}

export const duration = (seconds: number) => {
  const s = Math.max(0, Math.round(seconds));
  return s < 90 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s`;
};
export const countdown = (seconds: number) =>
  `${Math.floor(Math.max(0, seconds) / 60)}:${String(Math.max(0, Math.floor(seconds)) % 60).padStart(2, "0")}`;
export const roughly = (seconds: number) =>
  Math.round(seconds / 60) <= 1 ? "About 1 minute live" : `About ${Math.round(seconds / 60)} minutes live`;
export const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const clock = (iso: string) =>
  `${new Date(iso).toLocaleTimeString("en-GB", { timeZone: "UTC" })} UTC`;
export const short = (id: string) => `${id.slice(0, 5)}…${id.slice(-5)}`;

export const txUrl = (hash: string) => `https://stellar.expert/explorer/testnet/tx/${hash}`;
