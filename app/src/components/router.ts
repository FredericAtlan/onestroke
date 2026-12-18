import { useSyncExternalStore } from "react";

const subscribe = (listener: () => void) => {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
};

/** "#/story/F1" gives ["story", "F1"]. */
export function useRoute(): [string, string | undefined, string | undefined] {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  const [view = "", param, extra] = hash.replace(/^#\/?/, "").split("/");
  return [view, param, extra];
}

export const go = (path: string) => {
  window.location.hash = `/${path}`;
};
