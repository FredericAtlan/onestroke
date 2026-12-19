import { Suspense, lazy, useEffect, type ReactNode } from "react";
import { Nav } from "./components/Nav.tsx";
import { useRoute } from "./components/router.ts";
import { Home } from "./components/home/Home.tsx";
import { Stories } from "./components/stories/Stories.tsx";
import { StoryRoute } from "./components/story/StoryPage.tsx";
import { Replay } from "./components/replay/Replay.tsx";
import { Proofs } from "./components/proofs/Proofs.tsx";
import { Build, BuildRun } from "./components/build/Build.tsx";
import { Duel } from "./components/duel/Duel.tsx";
import { EngineNotice, ScreenBoundary } from "./components/Notices.tsx";
import { useScreenChange } from "./components/useScreenChange.ts";
import { useRestarts } from "./bridge/index.ts";

// The passkey screen carries its own copy of the engine: fetched only when asked for.
const Faceid = lazy(() => import("./components/faceid/Faceid.tsx"));
const Deposit = lazy(() => import("./components/deposit/Deposit.tsx"));

const onDemand = (screen: ReactNode) => (
  <ScreenBoundary>
    <Suspense fallback={<div className="page"><p className="footnote">Loading…</p></div>}>{screen}</Suspense>
  </ScreenBoundary>
);

export function App() {
  const [view, param, extra] = useRoute();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [view, param]);
  const screen = `${view}/${param ?? ""}`;
  useScreenChange(screen, view === "");
  const restarts = useRestarts();

  return (
    <>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}>
        Skip to content
      </a>
      <Nav view={view} />
      <EngineNotice />
      <main id="main" tabIndex={-1} className="main" key={`${screen}/${restarts}`}>
        {view === "stories" ? <Stories />
          : view === "story" && param ? <StoryRoute id={param} run={extra === "run"} />
          : view === "replay" ? <Replay />
          : view === "faceid" ? onDemand(<Faceid />)
          : view === "deposit" ? onDemand(<Deposit />)
          : view === "proofs" ? <Proofs />
          : view === "duel" ? <Duel />
          : view === "build" ? (param === "run" ? <BuildRun /> : <Build calculator={param === "circle"} />)
          : <Home />}
      </main>
    </>
  );
}
