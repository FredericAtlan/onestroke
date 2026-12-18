import { Icon } from "../icons.tsx";
import "./duel.css";

/** The way into the duel from the timber story. */
export function DuelEntry() {
  return (
    <a className="button button-tinted button-small duel-entry" href="#/duel">
      Matching duel on these invoices <Icon name="chevron" size={14} />
    </a>
  );
}
