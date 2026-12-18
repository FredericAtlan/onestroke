import assert from "node:assert/strict";
import test from "node:test";
import { migrate } from "./migrate.ts";

/** Enough of a Storage: the keys are own properties, as in a browser. */
function storage(initial: Record<string, string>) {
  const data = { ...initial } as Record<string, string>;
  Object.defineProperties(data, {
    getItem: { value: (k: string) => (k in initial || Object.hasOwn(data, k) ? (data[k] ?? null) : null) },
    setItem: { value: (k: string, v: string) => void (data[k] = v) },
    removeItem: { value: (k: string) => void delete data[k] },
  });
  return data as unknown as Storage & Record<string, string>;
}

test("what was saved under the former name is kept under the new one", () => {
  const area = storage({ "ricochet.faceid.key": "k", "ricochet.seen.a": "3", other: "x" });
  migrate(area);
  assert.deepEqual({ ...area }, { "onestroke.faceid.key": "k", "onestroke.seen.a": "3", other: "x" });
});
