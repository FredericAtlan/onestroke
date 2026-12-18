import { Suspense, lazy, useEffect } from "react";
import { Nav } from "./components/Nav.tsx";
import { useRoute } from "./components/router.ts";
import { Home } from "./components/home/Home.tsx";
import { Stories } from "./components/stories/Stories.tsx";
import { StoryRoute } from "./components/story/StoryPage.tsx";
import { Replay } from "./components/replay/Replay.tsx";
import { Proofs } from "./components/proofs/Proofs.tsx";
import { Build, BuildRun } from "./components/build/Build.tsx";
import { Duel } from "./components/duel/Duel.tsx";

// The passkey screen carries its own copy of the engine: fetched only when asked for.
const Faceid = lazy(() => import("./components/faceid/Faceid.tsx"));
const Deposit = lazy(() => import("./components/deposit/Deposit.tsx"));

export function App() {
  const [view, param, extra] = useRoute();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [view, param]);

  return (
    <>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}>
        Skip to content
      </a>
      <Nav view={view} />
      <main id="main" tabIndex={-1} className="main" key={`${view}/${param ?? ""}`}>
        {view === "stories" ? <Stories />
          : view === "story" && param ? <StoryRoute id={param} run={extra === "run"} />
          : view === "replay" ? <Replay />
          : view === "faceid" ? <Suspense fallback={<div className="page"><p className="footnote">Loading…</p></div>}><Faceid /></Suspense>
          : view === "deposit" ? <Suspense fallback={<div className="page"><p className="footnote">Loading…</p></div>}><Deposit /></Suspense>
          : view === "proofs" ? <Proofs />
          : view === "duel" ? <Duel />
          : view === "build" ? (param === "run" ? <BuildRun /> : <Build />)
          : <Home />}
      </main>
    </>
  );
}
