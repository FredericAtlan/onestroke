// Build your own: every setting of a worksite or of a circle of debts, then the same story page.
import { useState } from "react";
import {
  BASE_SITE, CIRCLE_TEMPLATES, EMPTY_CIRCLE, engine, methodsOf, money, problemsOf, scenarioFrom, SITE_TEMPLATES, summaryOf,
  type CircleConfig, type CustomConfig, type SiteConfig,
  tabStore,
} from "../../bridge/index.ts";
import { StoryView } from "../story/StoryPage.tsx";
import { go } from "../router.ts";
import { Disclaimer, Segmented } from "../ui.tsx";
import { CircleForm } from "./CircleForm.tsx";
import { SiteForm } from "./SiteForm.tsx";

const KEY = "custom";
const DRAFT = "onestroke.draft.v1";

interface Draft {
  kind: "site" | "circle";
  site: SiteConfig;
  circle: CircleConfig;
}

const load = (): Draft => {
  try {
    return JSON.parse(tabStore.get(DRAFT)!) ?? fresh;
  } catch {
    return fresh;
  }
};
const fresh: Draft = { kind: "site", site: BASE_SITE, circle: CIRCLE_TEMPLATES[0]!.config };

export function Build() {
  const [draft, setDraft] = useState<Draft>(load);
  const save = (next: Draft) => {
    setDraft(next);
    tabStore.set(DRAFT, JSON.stringify(next));
  };
  const config: CustomConfig = draft[draft.kind];
  const problems = problemsOf(config);
  const summary = summaryOf(config);
  const templates = draft.kind === "site" ? SITE_TEMPLATES : CIRCLE_TEMPLATES;
  const methods = config.kind === "circle" ? methodsOf(config) : undefined;

  const launch = () => {
    engine.restart(KEY);
    save(draft);
    go("build/run");
  };

  return (
    <div className="page build">
      <header className="page-head"><h1 className="large-title">Build your own</h1></header>
      <p className="lead">Choose the terms, read what will happen, then play it on the testnet with the same audit as every story.</p>
      <Segmented label="What to build" value={draft.kind} onChange={(kind) => save({ ...draft, kind })}
        options={[{ key: "site", label: "A worksite" }, { key: "circle", label: "A circle of debts" }]} />

      <div className="chips" role="group" aria-label="Start from a template">
        {templates.map((t) => (
          <button key={t.id} type="button" aria-pressed={JSON.stringify(config) === JSON.stringify(t.config)} onClick={() => save({ ...draft, [draft.kind]: t.config })}>
            {t.label}
          </button>
        ))}
        <button type="button" onClick={() => save({ ...draft, [draft.kind]: draft.kind === "site" ? BASE_SITE : EMPTY_CIRCLE })}>From scratch</button>
      </div>

      <div className="build-grid">
        <div>
          {draft.kind === "site"
            ? <SiteForm value={draft.site} onChange={(site) => save({ ...draft, site })} />
            : <CircleForm value={draft.circle} onChange={(circle) => save({ ...draft, circle })} />}
        </div>
        <aside className="summary">
          {problems.length ? (
            <div role="alert">
              <h2>This cannot be signed</h2>
              <ul>{problems.map((p) => <li key={p}>{p}</li>)}</ul>
            </div>
          ) : (
            <>
              <h3>If all goes well</h3>
              <p>{summary.good}</p>
              <h3>If nobody acts</h3>
              <p>{summary.silent}</p>
              {summary.risk && <p className="risk">{summary.risk}</p>}
              {methods && (
                <dl>
                  {methods.map((m) => <div key={m.title}><dt>{m.title}</dt><dd>{money(m.volume)}</dd></div>)}
                </dl>
              )}
              {methods && <p className="footnote">Computed on this device.</p>}
              <p className="footnote">{scenarioFrom(config).steps.length} steps. The contract checks the terms again when they are signed.</p>
            </>
          )}
          <button type="button" className="button button-primary" disabled={problems.length > 0} onClick={launch}>Play it</button>
          {engine.hasSaved(KEY) && <a className="button button-plain" href="#/build/run">Back to my last run</a>}
        </aside>
      </div>
      <Disclaimer />
    </div>
  );
}

export function BuildRun() {
  const [draft] = useState<Draft>(load);
  // A run already started keeps its own terms, even if the form has changed since.
  const [spec] = useState(() => engine.savedSpec(KEY) ?? { kind: "custom" as const, config: draft[draft.kind] });
  if (spec.kind !== "custom" || problemsOf(spec.config).length) {
    return <div className="page"><p className="callout">Nothing to play yet.</p><a className="button button-primary" href="#/build">Build your own</a></div>;
  }
  const scenario = scenarioFrom(spec.config);
  const summary = summaryOf(spec.config);
  return (
    <StoryView
      subject={{ key: KEY, spec, title: scenario.title, sentences: [summary.good, summary.silent], seconds: 45 + scenario.steps.length * 7 + scenario.steps.reduce((t, s) => t + (s.wait?.seconds ?? 0), 0) }}
      back={{ href: "#/build", label: "Terms" }}
    />
  );
}
