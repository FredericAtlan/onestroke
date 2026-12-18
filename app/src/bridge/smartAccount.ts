// A passkey as a Stellar signer: the OpenZeppelin smart account (stellar-accounts v0.8.0), already
// uploaded to testnet with its WebAuthn verifier. Formats follow stellar/smart-account-kit 0.11.
import {
  Address, Operation, buildAuthorizationEntryPreimage, hash, xdr, type Keypair,
} from "@stellar/stellar-sdk";

/** Code of the smart account and address of the secp256r1 verifier, both deployed by others on testnet. */
export const ACCOUNT_WASM = "c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1";
export const VERIFIER = "CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F";

export interface Passkey {
  credentialId: Uint8Array;
  /** Uncompressed P-256 point, 65 bytes. */
  publicKey: Uint8Array;
}

export const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
export const unhex = (text: string) => Uint8Array.from(text.match(/../g) ?? [], (h) => parseInt(h, 16));
const concat = (...parts: Uint8Array[]) => Uint8Array.from(parts.flatMap((p) => [...p]));

const symbol = (name: string) => xdr.ScVal.scvSymbol(name);
const bytes = (value: Uint8Array) => xdr.ScVal.scvBytes(value as never);
const address = (id: string) => xdr.ScVal.scvAddress(Address.fromString(id).toScAddress());
/** Struct fields are encoded as a map with symbol keys in name order. */
const struct = (fields: [string, xdr.ScVal][]) =>
  xdr.ScVal.scvMap(fields.map(([key, val]) => new xdr.ScMapEntry({ key: symbol(key), val })));

const signerOf = (key: Passkey) =>
  xdr.ScVal.scvVec([symbol("External"), address(VERIFIER), bytes(concat(key.publicKey, key.credentialId))]);

/** Deploys a smart account whose only signer is this passkey. */
export const deployAccount = (payer: Keypair, key: Passkey) =>
  Operation.createCustomContract({
    address: new Address(payer.publicKey()),
    wasmHash: unhex(ACCOUNT_WASM) as never,
    constructorArgs: [xdr.ScVal.scvVec([signerOf(key)]), xdr.ScVal.scvMap([])],
  });

/** DER signature of the authenticator to the 64 bytes the network expects (low S). */
export function compactSignature(der: Uint8Array): Uint8Array {
  const n = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
  const integer = (at: number) => {
    const length = der[at + 1]!;
    if (der[at] !== 0x02 || at + 2 + length > der.length) throw new Error("unreadable signature");
    return { value: BigInt(`0x${hex(der.subarray(at + 2, at + 2 + length))}`), end: at + 2 + length };
  };
  if (der[0] !== 0x30) throw new Error("unreadable signature");
  const r = integer(2);
  const s = integer(r.end);
  const low = s.value > n / 2n ? n - s.value : s.value;
  return unhex([r.value, low].map((v) => v.toString(16).padStart(64, "0")).join(""));
}

const credentialsOf = (entry: xdr.SorobanAuthorizationEntry): any => {
  const c = entry.credentials as any;
  return c.type === "sorobanCredentialsAddress" ? c.address : c.type === "sorobanCredentialsAddressV2" ? c.addressV2 : undefined;
};

export const isFor = (entry: xdr.SorobanAuthorizationEntry, account: string) => {
  const c = credentialsOf(entry);
  return Boolean(c) && Address.fromScAddress(c.address).toString() === account;
};

/** The same entry with its expiration and signature, keeping the credential variant. */
function withCredentials(entry: xdr.SorobanAuthorizationEntry, expiration: number, signature: xdr.ScVal) {
  const current = credentialsOf(entry);
  const next = new xdr.SorobanAddressCredentials({
    address: current.address, nonce: current.nonce, signatureExpirationLedger: expiration, signature,
  });
  const credentials = (entry.credentials as any).type === "sorobanCredentialsAddressV2"
    ? xdr.SorobanCredentials.sorobanCredentialsAddressV2(next)
    : xdr.SorobanCredentials.sorobanCredentialsAddress(next);
  return new xdr.SorobanAuthorizationEntry({ credentials, rootInvocation: entry.rootInvocation });
}

/** Context rule 0 is the default rule made by the constructor: any call, this one signer. */
const RULES = xdr.ScVal.scvVec([xdr.ScVal.scvU32(0)]);

/** The 32 bytes the passkey signs for this authorization: they bind the account, the call and its date limit. */
export function digestOf(entry: xdr.SorobanAuthorizationEntry, account: string, expiration: number, passphrase: string): Uint8Array {
  const unsigned = withCredentials(entry, expiration, credentialsOf(entry).signature);
  const payload = hash(buildAuthorizationEntryPreimage(unsigned, expiration, passphrase).toXdr() as never);
  return Uint8Array.from(hash(struct([
    ["account", address(account)],
    ["context_rule_ids", RULES],
    ["signature_payload", bytes(Uint8Array.from(payload))],
  ]).toXdr() as never));
}

export interface Assertion {
  authenticatorData: Uint8Array;
  clientData: Uint8Array;
  /** DER, as the browser gives it. */
  signature: Uint8Array;
}

export function signEntry(entry: xdr.SorobanAuthorizationEntry, expiration: number, key: Passkey, assertion: Assertion) {
  const signature = struct([
    ["authenticator_data", bytes(assertion.authenticatorData)],
    ["client_data", bytes(assertion.clientData)],
    ["signature", bytes(compactSignature(assertion.signature))],
  ]);
  return withCredentials(entry, expiration, struct([
    ["context_rule_ids", RULES],
    ["signers", xdr.ScVal.scvMap([new xdr.ScMapEntry({ key: signerOf(key), val: bytes(Uint8Array.from(signature.toXdr() as never)) })])],
  ]));
}
