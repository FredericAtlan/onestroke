// The tab's storage. A browser that blocks site data throws on the mere mention of it: the app
// then keeps everything in memory and only loses the ability to survive a reload.
const memory = new Map<string, string>();

export const tabStore = {
  get(key: string): string | null {
    try {
      return sessionStorage.getItem(key);
    } catch {
      return memory.get(key) ?? null;
    }
  },
  set(key: string, value: string) {
    try {
      sessionStorage.setItem(key, value);
    } catch {
      // Full or blocked.
      memory.set(key, value);
    }
  },
  remove(key: string) {
    memory.delete(key);
    try {
      sessionStorage.removeItem(key);
    } catch {
      // Blocked: nothing was written there.
    }
  },
  keys(): string[] {
    try {
      return Object.keys(sessionStorage);
    } catch {
      return [...memory.keys()];
    }
  },
};
