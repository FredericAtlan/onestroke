// Chrome says "Failed to fetch" and Safari "Load failed" when the connection drops. The engine
// recognises a passing network fault by the words "fetch failed": without them it would give up
// on the run instead of retrying the same transaction. Imported before the engine.
const raw = globalThis.fetch.bind(globalThis);

globalThis.fetch = (input, init) =>
  raw(input, init).catch((error: unknown) => {
    if (error instanceof TypeError) throw new TypeError(`fetch failed: ${error.message}`);
    throw error;
  });
