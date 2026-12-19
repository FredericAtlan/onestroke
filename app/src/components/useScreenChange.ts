// A change of screen is said to the keyboard and to screen readers: focus moves to the new content
// and the tab takes its title.
import { useEffect, useRef } from "react";

export function useScreenChange(screen: string, home: boolean) {
  const shown = useRef(screen);
  const initial = useRef(document.title);
  useEffect(() => {
    const main = document.getElementById("main")!;
    if (shown.current !== screen) main.focus({ preventScroll: true });
    shown.current = screen;
    if (home) {
      document.title = initial.current;
      return;
    }
    const name = () => {
      const heading = main.querySelector("h1")?.textContent;
      if (heading) document.title = `${heading.replace(/\.$/, "")} — OneStroke`;
      return !!heading;
    };
    if (name()) return;
    // A screen fetched on demand draws its heading later.
    const observer = new MutationObserver(() => name() && observer.disconnect());
    observer.observe(main, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [screen, home]);
}
