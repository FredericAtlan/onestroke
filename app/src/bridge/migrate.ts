// The project was renamed: what this browser already holds (a Face ID key, test accounts, a draft)
// moves to the new names, so that nothing is lost. Imported first, before anything reads it.
export function migrate(area: Storage) {
  for (const old of Object.keys(area)) {
    if (!old.startsWith("ricochet.")) continue;
    const name = `onestroke.${old.slice("ricochet.".length)}`;
    const value = area.getItem(old);
    if (value === null) continue;
    if (area.getItem(name) === null) area.setItem(name, value);
    area.removeItem(old);
  }
}

for (const name of ["localStorage", "sessionStorage"] as const) {
  try {
    migrate(globalThis[name]);
  } catch {
    // Storage blocked or full: nothing to move, or the old copy stays where it is.
  }
}
