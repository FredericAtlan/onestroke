import assert from "node:assert/strict";
import { test } from "node:test";
import { compactSignature, hex, unhex } from "./smartAccount.ts";

const N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
const word = (v: bigint) => v.toString(16).padStart(64, "0");
/** DER integers are signed: a leading 1 bit takes a zero byte in front. */
const integer = (v: bigint) => {
  let h = v.toString(16);
  if (h.length % 2) h = `0${h}`;
  if (parseInt(h.slice(0, 2), 16) & 0x80) h = `00${h}`;
  return `02${(h.length / 2).toString(16).padStart(2, "0")}${h}`;
};
const der = (r: bigint, s: bigint) => {
  const body = integer(r) + integer(s);
  return unhex(`30${(body.length / 2).toString(16).padStart(2, "0")}${body}`);
};

test("a passkey signature is brought to 64 bytes with a low S", () => {
  assert.equal(hex(compactSignature(der(5n, 7n))), word(5n) + word(7n));
  assert.equal(hex(compactSignature(der(N - 1n, N - 7n))), word(N - 1n) + word(7n));
});

test("something else than a signature is refused", () => {
  assert.throws(() => compactSignature(unhex("0102030405060708")));
});
