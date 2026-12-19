import { useEffect, useState } from "react";
import {
  ARC_GAS, MAX, MIN, approveWork, connect, forgetHash, links, look, refreshPocket, resume, setAmount, setChain, start, startOver, resumeFrom, useDeposit, type DepositState,
} from "../../bridge/depositStore.ts";
import { CHAINS, FAUCET, show6, usdc6 } from "../../bridge/depositEvm.ts";
import { STEPS, type Run, type StepKey } from "../../bridge/depositFlow.ts";
import { short } from "../../bridge/text.ts";
import { Icon } from "../icons.tsx";
import { Segmented } from "../ui.tsx";
import "./deposit.css";

const Out = ({ href, children }: { href: string; children: string }) => <a href={href} target="_blank" rel="noreferrer">{children}</a>;

export default function Deposit() {
  const s = useDeposit();
  const [looked, setLooked] = useState(false);
  useEffect(() => {
    void look().finally(() => setLooked(true));
  }, []);

  const run = s.run;
  const finished = !!run?.done.withdraw;
  const started = !!run?.burnTx || (!!s.busy && s.busy !== "connecting");
  const waiting = !!run?.done.declare && !run.approved;

  return (
    <div className="page deposit">
      <p className="eyebrow">Test with your wallet · testnets only</p>
      <h1 className="large-title">Deposit from another chain</h1>
      <p className="lead">
        Your wallet burns test USDC on Arc or Base. Circle mints it on Stellar, where it funds a building job and
        settles the two invoices waiting behind it.
      </p>

      {s.error && <div className="band band-bad" role="alert"><b>Not done</b><span>{s.error}</span></div>}

      {!s.address ? <Connect s={s} looked={looked} /> : (
        <>
          <p className="deposit-who">
            <Icon name="shield" size={15} /> {s.wallet}: <code>{short(s.address)}</code>
            {s.owner && <> · your guest account on Stellar: <Out href={links.account(s.owner)}>{short(s.owner)}</Out></>}
          </p>
          {!started && <Form s={s} />}
          {finished && run && <Result run={run} />}
          {waiting && (
            <section className="deposit-card deposit-approve">
              <h2>The work is declared done</h2>
              <p>You are the site foreman. Your approval credits the builder; one stroke then pays both invoices waiting behind them.</p>
              <button type="button" className="button button-primary" onClick={approveWork} disabled={!!s.busy}>
                <Icon name="check" size={18} />Approve the work
              </button>
            </section>
          )}
          {started && !finished && !waiting && !s.busy && (
            <div className="deposit-actions">
              <button type="button" className="button button-primary" onClick={() => void resume()}><Icon name="restart" size={18} />Resume</button>
              {/already (been )?used/.test(s.error ?? "") && <button type="button" className="button button-tinted" onClick={startOver}>New deposit</button>}
            </div>
          )}
          {started && run && <Steps run={run} current={s.busy === "connecting" ? undefined : s.busy} />}
          {!!s.busy && !run?.done.mint && run?.burnTx && (
            <p className="footnote" role="status">
              The burn is on record on this device. You may close the page: come back, and the mint resumes. Expected wait: {CHAINS[run.chain].wait}.
            </p>
          )}
          {run?.burnTx && !run.done.attest && (
            <div className="deposit-forget">
              <button type="button" className="button button-tinted button-small" onClick={forgetHash}>Forget this hash</button>
              <p className="footnote">A real burn stays claimable: paste its hash again.</p>
            </div>
          )}
          {!run?.done.mint && <Recover asked={!!run?.asked && !run.burnTx} />}
          {finished && <button type="button" className="button button-tinted" onClick={startOver}><Icon name="restart" size={18} />New deposit</button>}
        </>
      )}

      <section className="block">
        <h2 className="section-title">How it works</h2>
        <ul className="list deposit-notes">
          <li className="row"><span className="row-main"><b>Circle CCTP, not a bridge of ours</b><small>USDC is destroyed on the source chain and created on Stellar once Circle attests it. The burn names your guest account: nobody can redirect it.</small></span></li>
          <li className="row"><span className="row-main"><b>Your wallet signs two kinds of things</b><small>One message, once, which derives your guest accounts on the Stellar testnet; then the approval and the burn. This page never asks for a private key or a recovery phrase.</small></span></li>
          <li className="row"><span className="row-main"><b>A separate deployment</b><small>Same contract code as the rest of the app, on a private circle whose money is Circle's testnet USDC. The recorded scenarios in EURT are not touched.</small></span></li>
          <li className="row"><span className="row-main"><b>Test only</b><small>The other parties are guest accounts run by this page. The USDC ends in the haulier's guest account, on a test network with no real value. Contracts not audited.</small></span></li>
        </ul>
      </section>
    </div>
  );
}

function Connect({ s, looked }: { s: DepositState; looked: boolean }) {
  return (
    <section className="deposit-card">
      {s.remembered && <p className="callout">A deposit is waiting on this device for wallet <code>{short(s.remembered)}</code>. Connect it to carry on.</p>}
      <h2>Connect your wallet</h2>
      {s.wallets?.map((w) => (
        <button key={w.name} type="button" className="button button-primary" onClick={() => void connect(w)} disabled={!!s.busy}>
          {w.icon ? <img src={w.icon} alt="" width={22} height={22} /> : <Icon name="shield" size={18} />}{w.name}
        </button>
      ))}
      {s.busy === "connecting" && <p className="footnote" role="status">Confirm in your wallet. The message is not a transaction and costs nothing.</p>}
      {looked && !s.wallets?.length && (
        <p className="callout">No wallet found in this browser. Install an EVM wallet such as MetaMask, or on a phone open this page inside your wallet's browser. <a href="#/">Everything else here needs no wallet.</a></p>
      )}
      <Needs chain={s.chain} />
    </section>
  );
}

function Needs({ chain }: { chain: DepositState["chain"] }) {
  return (
    <p className="footnote">
      To bring: test USDC on {CHAINS[chain].name} from <Out href={FAUCET}>faucet.circle.com</Out> (a captcha, no account)
      {chain === "arc" ? ". Gas on Arc is paid in USDC, so that is all." : ", and a little Base Sepolia ETH for gas from a faucet of your choice."} No Stellar wallet, no XLM.
    </p>
  );
}

function Form({ s }: { s: DepositState }) {
  const source = CHAINS[s.chain];
  const amount = usdc6(s.amount);
  const valid = amount !== undefined && amount >= MIN && amount <= MAX;
  const enough = !!s.pocket && amount !== undefined && s.pocket.usdc >= amount + (s.chain === "arc" ? ARC_GAS : 0n);
  const gas = !!s.pocket && s.pocket.gas > 0n;
  return (
    <section className="deposit-card">
      <Segmented label="Source chain" value={s.chain} onChange={setChain} options={[{ key: "arc", label: "Arc" }, { key: "base", label: "Base Sepolia" }]} />
      <label className="deposit-amount">
        <span>Price of the job</span>
        <input inputMode="decimal" value={s.amount} onChange={(e) => setAmount(e.target.value)} aria-label="Amount in USDC" />
        <em>USDC</em>
      </label>
      <ul className="deposit-pocket" aria-label="In your wallet">
        <li>
          <span className={`pill ${enough ? "pill-ok" : "pill-wait"}`}>{enough ? "Ready" : "Needed"}</span>
          {s.pocket ? `${show6(s.pocket.usdc)} USDC on ${source.name}` : "Reading your balance…"}
        </li>
        <li>
          <span className={`pill ${gas ? "pill-ok" : "pill-wait"}`}>{gas ? "Ready" : "Needed"}</span>
          {source.native.symbol === "USDC" ? "Gas, paid in USDC" : "Base Sepolia ETH for gas"}
        </li>
      </ul>
      <button type="button" className="button button-primary" onClick={() => void start()} disabled={!!s.busy || !valid || !enough || !gas}>
        <Icon name="bolt" size={18} />Burn {s.amount || "0"} USDC and start
      </button>
      {!valid && <p className="callout" role="status">Choose a price between {show6(MIN)} and {show6(MAX)} USDC.</p>}
      {!s.busy && valid && !!s.pocket && (!enough || !gas) && (
        <p className="callout" role="status">
          To start, your wallet needs{!enough && ` ${show6((amount ?? 0n) + (s.chain === "arc" ? ARC_GAS : 0n))} USDC`}
          {!enough && !gas && s.chain !== "arc" && " and"}{!gas && !(s.chain === "arc" && !enough) && ` some ${source.native.symbol === "USDC" ? "USDC" : "ETH"} for gas`} on {source.name}. Then press Refresh balance.
        </p>
      )}
      <button type="button" className="button button-plain" onClick={() => void refreshPocket()}>Refresh balance</button>
      <Needs chain={s.chain} />
      {s.chain === "base" && <p className="footnote">Base uses Circle's fast transfer, for a fee of about 0.01%.</p>}
    </section>
  );
}

const isDone = (run: Run, key: StepKey) =>
  key === "burn" ? !!run.burnTx && !!run.done.attest : key === "members" ? !!run.done["join:haulier"] : !!run.done[key];
const txOf = (run: Run, key: StepKey) =>
  key === "burn" ? run.burnTx && links.source(run.chain, run.burnTx) : (run.done[key === "members" ? "join:haulier" : key]?.tx ?? undefined) && links.stellar(run.done[key === "members" ? "join:haulier" : key]!.tx!);

function Steps({ run, current }: { run: Run; current?: StepKey }) {
  const done = STEPS.filter((step) => isDone(run, step.key)).length;
  return (
    <section className="block">
      <h2 className="section-title">Proofs, both chains<small>{done} of {STEPS.length}</small></h2>
      <div className="deposit-bar" role="progressbar" aria-valuemin={0} aria-valuemax={STEPS.length} aria-valuenow={done}><i style={{ width: `${(100 * done) / STEPS.length}%` }} /></div>
      <ol className="list deposit-steps">
        {STEPS.map((step, i) => {
          const ok = isDone(run, step.key);
          const url = txOf(run, step.key);
          const now = !ok && current === step.key;
          const line = (
            <>
              <span className={`num ${ok ? "on" : ""}`}>{ok ? <Icon name="check" size={13} /> : now ? <span className="spinner" aria-hidden="true" /> : i + 1}</span>
              <span className="row-main">
                <b>{step.key === "burn" ? `USDC burned on ${CHAINS[run.chain].name}` : step.title}</b>
                {now && <small>{step.on === "circle" ? "Waiting for finality on the source chain" : step.on === "evm" ? "Confirm in your wallet" : "On the Stellar testnet…"}</small>}
              </span>
              {url && <Icon name="link" size={15} />}
            </>
          );
          return (
            <li key={step.key} data-state={ok ? "done" : now ? "now" : "later"}>
              {url ? <a className="row" href={url} target="_blank" rel="noreferrer">{line}</a> : <div className="row">{line}</div>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Result({ run }: { run: Run }) {
  const amount = BigInt(run.minted!) / 10n;
  return (
    <section className="deposit-card deposit-result" role="status">
      <p className="eyebrow">Settled on Stellar</p>
      <h2>{show6(amount)} USDC from {CHAINS[run.chain].name} settled {show6(3n * amount)} of work and invoices</h2>
      <dl>
        <div><dt>Job approved</dt><dd>{show6(amount)}</dd></div>
        <div><dt>Builder → merchant</dt><dd>{show6(amount)}</dd></div>
        <div><dt>Merchant → haulier</dt><dd>{show6(amount)}</dd></div>
      </dl>
      <p className="footnote">
        The haulier holds the {show6(amount)} USDC. {run.done.core?.value && <>The circle: <Out href={links.contract(run.done.core.value)}>{short(run.done.core.value)}</Out>.</>}
      </p>
    </section>
  );
}

function Recover({ asked }: { asked: boolean }) {
  const [hash, setHash] = useState("");
  return (
    <details className="deposit-recover" open={asked || undefined}>
      <summary>Already burned? Resume from the transaction hash</summary>
      <p className="footnote">
        {asked ? "Your wallet was asked to burn but the page did not receive the hash. If the wallet shows the transaction, paste its hash here." : "Pick the source chain above, connect the same wallet and paste the hash of the burn."} A burn stays claimable: nothing is lost.
      </p>
      <form onSubmit={(e) => { e.preventDefault(); resumeFrom(hash); }}>
        <input className="text" value={hash} onChange={(e) => setHash(e.target.value)} placeholder="0x…" aria-label="Burn transaction hash" />
        <button type="submit" className="button button-small button-tinted">Resume</button>
      </form>
    </details>
  );
}
