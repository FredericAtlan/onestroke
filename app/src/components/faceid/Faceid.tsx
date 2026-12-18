import { useEffect, useState } from "react";
import { PRICE, approve, cancelPrompt, createKey, facts, hasSensor, resume, revoke, forgetHere, startOver, supported, useFaceid } from "../../bridge/passkey.ts";
import { money, short } from "../../bridge/text.ts";
import { Icon } from "../icons.tsx";
import { Counter, Disclaimer, UnitNote } from "../ui.tsx";

export default function Faceid() {
  const s = useFaceid();
  const busy = ["creating", "preparing", "signing", "sending", "revoking"].includes(s.phase);
  useEffect(() => void resume(), []);
  const [sensor, setSensor] = useState(true);
  useEffect(() => {
    if (supported()) void hasSensor().then(setSensor);
  }, []);
  const starting = ["start", "creating", "preparing", "revoked"].includes(s.phase);
  const step = starting ? 1 : s.phase === "done" ? 3 : 2;

  return (
    <div className="page faceid">
      <p className="eyebrow">No wallet, no seed phrase</p>
      <h1 className="large-title">Sign with Face ID</h1>
      <p className="lead">
        You are the site manager. A builder has finished a job worth {money(PRICE)}; the money is already set aside.
        Approve it with your face or your fingerprint, and the Stellar testnet pays.
      </p>

      {!supported() && <p className="callout" role="alert">This browser cannot create passkeys here. Open the site over https in Safari, Chrome or Edge.</p>}

      {supported() && !sensor && !s.saved && (
        <p className="callout" role="status">No Face ID, Touch ID or screen lock was found on this device. You can still try with a phone or a security key, or continue without signing.</p>
      )}

      <ol className="list faceid-steps">
        {["Create your key on this device", "Approve the work with it", "Read the proof on the chain"].map((text, i) => (
          <li key={text} className="row" aria-current={step === i + 1 ? "step" : undefined}>
            <span className={`num ${i + 1 < step || s.phase === "done" ? "on" : ""}`}>{i + 1 < step || s.phase === "done" ? <Icon name="check" size={13} /> : i + 1}</span>
            <span className="row-main"><b>{text}</b></span>
          </li>
        ))}
      </ol>

      {s.builder !== undefined && (
        <dl className="faceid-money" aria-label="Money, read from the chain">
          <div><dt>Builder</dt><dd><Counter value={s.builder} /></dd></div>
          <div><dt>Set aside</dt><dd><Counter value={s.held ?? 0} /></dd></div>
          <div><dt>Owner</dt><dd><Counter value={s.owner ?? 0} /></dd></div>
        </dl>
      )}

      {busy && (
        <div className="band band-sending" role="status">
          <span className="spinner" aria-hidden="true" />
          <b>{s.phase === "revoking" ? "Revoking your key: confirm on your device" : s.phase === "creating" ? "Waiting for your device" : s.phase === "preparing" ? "Preparing the worksite on testnet" : s.phase === "signing" ? "Confirm on your device" : "Sending your approval…"}</b>
          <span>{s.phase === "preparing" ? `${s.message ?? ""}. Usually one to two minutes, once.` : s.prompting ? "Nothing on screen? Cancel and try again." : ""}</span>
          {s.prompting && <button type="button" className="button button-tinted button-small" onClick={cancelPrompt}>Cancel</button>}
        </div>
      )}
      {s.phase === "done" && <div className="band band-done" role="status"><Icon name="check" size={16} /><b>Paid. Your face signed it.</b><span>The contract accepted your passkey signature and nothing else.</span></div>}
      {s.saved && s.phase === "start" && <div className="band band-done" role="status"><Icon name="shield" size={16} /><b>Your key is remembered on this device.</b><span>No need to create another one.</span></div>}
      {s.phase === "revoked" && <div className="band band-done" role="status"><Icon name="check" size={16} /><b>Key revoked.</b><span>It can no longer sign anything, and this page has forgotten it. You can also delete it in your password settings.</span></div>}
      {s.error && <div className="band band-bad" role="alert"><b>Not done</b><span>{s.error}</span></div>}

      <div className="faceid-actions">
        {starting && (
          <button type="button" className="button button-primary" onClick={createKey} disabled={busy || !supported()}>
            <Icon name="shield" size={18} />{s.phase === "preparing" ? "Preparing…" : s.error ? "Try again" : s.saved ? "Use my saved key" : "Create my key"}
          </button>
        )}
        {(s.phase === "ready" || s.phase === "signing" || s.phase === "sending") && (
          <button type="button" className="button button-primary" onClick={approve} disabled={busy}>
            <Icon name="check" size={18} />{s.error ? "Try again: approve" : "Approve"} {money(PRICE)} with Face ID
          </button>
        )}
        {(s.phase === "done" || (s.phase === "ready" && s.error)) && (
          <button type="button" className="button button-tinted" onClick={startOver}><Icon name="restart" size={18} />{s.phase === "done" ? "Pay another job with the same key" : "Start over"}</button>
        )}
        {s.saved && (s.phase === "start" || s.phase === "ready" || s.phase === "done") && (
          <button type="button" className="button button-plain" onClick={revoke}>Revoke this key</button>
        )}
        {s.saved && s.error && (s.phase === "start" || s.phase === "ready") && (
          <button type="button" className="button button-plain" onClick={forgetHere}>Lost this key? Make a new one</button>
        )}
      </div>

      {s.phase !== "done" && (
        <p className="footnote">
          No Face ID here, or rather not? <a href="#/story/F1">Continue without it: watch this approval on our recorded run</a>, or <a href="#/stories">browse every story</a>. Nothing to sign.
        </p>
      )}

      {s.links.length > 0 && (
        <section className="block">
          <h2 className="section-title">Proofs</h2>
          <ul className="list">
            {s.links.map((l) => (
              <li key={l.url}><a className="row" href={l.url} target="_blank" rel="noreferrer"><span className="row-main"><b>{l.label}</b></span><Icon name="link" size={15} /></a></li>
            ))}
          </ul>
          {s.account && <p className="footnote">Your account: <a href={facts.contract(s.account)} target="_blank" rel="noreferrer">{short(s.account)}</a></p>}
        </section>
      )}

      <section className="block">
        <h2 className="section-title">What happens</h2>
        <p className="callout">
          Your device keeps the private key; this page only ever sees the public one. It becomes the single signer of an
          OpenZeppelin smart account on Stellar, checked on chain by a{" "}
          <a href={facts.contract(facts.verifier)} target="_blank" rel="noreferrer">WebAuthn verifier contract</a> already deployed on testnet.
          Network fees are paid by a throwaway test account. No relay, no server of ours.
          This device remembers your key, so you can come back to it. <b>Revoke this key</b> removes it from the account
          on the chain; you can also delete the site manager passkey of this page in your password settings.
        </p>
      </section>
      <UnitNote />
      <Disclaimer />
    </div>
  );
}
