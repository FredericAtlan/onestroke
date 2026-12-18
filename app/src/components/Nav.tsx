import { Icon, Logo, type IconName } from "./icons.tsx";

const TABS: { view: string; label: string; icon: IconName }[] = [
  { view: "", label: "Home", icon: "home" },
  { view: "stories", label: "Stories", icon: "stories" },
  { view: "proofs", label: "Proofs", icon: "proofs" },
  { view: "build", label: "Build", icon: "build" },
];

export function Nav({ view }: { view: string }) {
  const current = view === "story" || view === "replay" || view === "duel" ? "stories" : view;
  return (
    <>
      <header className="topbar">
        <a className="brand" href="#/">
          <Logo />
          <span>OneStroke</span>
          <em>Testnet</em>
        </a>
        <nav className="tabbar" aria-label="Main">
          {TABS.map((tab) => (
            <a key={tab.view} href={`#/${tab.view}`} aria-current={current === tab.view ? "page" : undefined}>
              <Icon name={tab.icon} size={22} />
              <span>{tab.label}</span>
            </a>
          ))}
        </nav>
      </header>
    </>
  );
}
