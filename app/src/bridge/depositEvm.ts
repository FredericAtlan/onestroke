// The EVM side of "Deposit from another chain": Circle CCTP V2 on testnets only. No library: the
// visitor's own wallet signs, public RPCs answer the reads. Nothing here ever sees a private key.

export interface SourceChain {
  key: "arc" | "base";
  name: string;
  chainId: number;
  /** CCTP domain. */
  domain: number;
  rpc: string;
  explorer: string;
  usdc: string;
  native: { name: string; symbol: string; decimals: number };
  /** 1000: fast transfer (small fee); 2000: standard (free). */
  finality: 1000 | 2000;
  wait: string;
}

export const CHAINS: Record<SourceChain["key"], SourceChain> = {
  arc: {
    key: "arc", name: "Arc Testnet", chainId: 5_042_002, domain: 26, rpc: "https://rpc.testnet.arc.io", explorer: "https://testnet.arcscan.app",
    usdc: "0x3600000000000000000000000000000000000000", native: { name: "USDC", symbol: "USDC", decimals: 18 }, finality: 2000, wait: "a few seconds",
  },
  base: {
    key: "base", name: "Base Sepolia", chainId: 84_532, domain: 6, rpc: "https://sepolia.base.org", explorer: "https://sepolia.basescan.org",
    usdc: "0x036CbD53842c5426634e7929541eC2318f3dCF7e", native: { name: "Ether", symbol: "ETH", decimals: 18 }, finality: 1000, wait: "under a minute",
  },
};

/** Circle's testnet TokenMessengerV2, the same address on both chains. */
export const TOKEN_MESSENGER = "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA";
export const STELLAR_DOMAIN = 27;
/** Circle's CctpForwarder on Stellar testnet, and the same contract as 32 bytes. */
export const FORWARDER = "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ";
export const FORWARDER_BYTES32 = "3de86ac50b47eaf2840fe23e48179551660fd1072fba6f445d4a6bd7af4ab93e";
export const IRIS = "https://iris-api-sandbox.circle.com";
export const FAUCET = "https://faucet.circle.com";

/** USDC has 6 decimals on EVM chains and in CCTP messages, 7 on Stellar. */
export const toStellar = (six: bigint) => six * 10n;
export const usdc6 = (text: string) => {
  const m = /^(\d{1,7})(?:[.,](\d{1,6}))?$/.exec(text.trim());
  return m ? BigInt(m[1]!) * 1_000_000n + BigInt((m[2] ?? "").padEnd(6, "0")) : undefined;
};
export const show6 = (six: bigint) => (Number(six) / 1e6).toLocaleString("en-US", { maximumFractionDigits: 6 });

const word = (value: bigint | number) => BigInt(value).toString(16).padStart(64, "0");
const address = (a: string) => {
  if (!/^0x[0-9a-fA-F]{40}$/.test(a)) throw new Error("not an EVM address");
  return a.slice(2).toLowerCase().padStart(64, "0");
};
export const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
export const fromHex = (hex: string) => Uint8Array.from((hex.replace(/^0x/, "").match(/../g) ?? []), (h) => parseInt(h, 16));

/**
 * Forwarding data read by CctpForwarder: 24 zero bytes, version 0, length, then the Stellar
 * address as text. A wrong value here loses the funds: it is tested byte for byte.
 */
export function hookData(stellarAccount: string) {
  if (!/^[GC][A-Z2-7]{55}$/.test(stellarAccount)) throw new Error("not a Stellar address");
  const text = new TextEncoder().encode(stellarAccount);
  return "0".repeat(56) + text.length.toString(16).padStart(8, "0") + toHex(text);
}

export const approveData = (spender: string, amount: bigint) => "0x095ea7b3" + address(spender) + word(amount);
export const balanceData = (owner: string) => "0x70a08231" + address(owner);
export const allowanceData = (owner: string, spender: string) => "0xdd62ed3e" + address(owner) + address(spender);

/**
 * depositForBurnWithHook. `mintRecipient` and `destinationCaller` are both the forwarder: anyone
 * may then submit the mint, which can only pay the account written in the hook.
 */
export function burnData(chain: SourceChain, amount: bigint, stellarAccount: string, maxFee: bigint) {
  const hook = hookData(stellarAccount);
  const length = hook.length / 2;
  return "0x779b432d" + word(amount) + word(STELLAR_DOMAIN) + FORWARDER_BYTES32 + address(chain.usdc) + FORWARDER_BYTES32 +
    word(maxFee) + word(chain.finality) + word(8 * 32) + word(length) + hook.padEnd(Math.ceil(length / 32) * 64, "0");
}

export interface Burn {
  sourceDomain: number;
  destinationDomain: number;
  mintRecipient: string;
  destinationCaller: string;
  /** 6 decimals, before the fee. */
  amount: bigint;
  fee: bigint;
  /** Stellar account written in the hook. */
  recipient: string;
}

/** Reads a CCTP V2 burn message, as attested by Circle. */
export function readMessage(message: string): Burn {
  const b = fromHex(message);
  if (b.length < 376 + 32) throw new Error("this is not a transfer to Stellar");
  const number = (at: number, size: number) => BigInt("0x" + toHex(b.subarray(at, at + size)));
  const hook = b.subarray(376);
  const length = Number(number(376 + 28, 4));
  return {
    sourceDomain: Number(number(4, 4)),
    destinationDomain: Number(number(8, 4)),
    destinationCaller: toHex(b.subarray(108, 140)),
    mintRecipient: toHex(b.subarray(148 + 36, 148 + 68)),
    amount: number(148 + 68, 32),
    fee: number(148 + 164, 32),
    recipient: new TextDecoder().decode(hook.subarray(32, 32 + length)),
  };
}

/** Why this message cannot finance `account`; nothing if it can. */
export function burnProblem(burn: Burn, account: string): string | undefined {
  if (burn.destinationDomain !== STELLAR_DOMAIN || burn.mintRecipient !== FORWARDER_BYTES32 || burn.destinationCaller !== FORWARDER_BYTES32) {
    return "this burn was not made for the Stellar forwarder";
  }
  if (burn.recipient !== account) return `this burn pays the Stellar account ${burn.recipient}, which belongs to another wallet: connect that wallet`;
}

/** An EIP-1193 provider: what MetaMask and the others expose. */
export interface Provider {
  request(call: { method: string; params?: unknown[] }): Promise<any>;
  on?(event: string, listener: (value: any) => void): void;
}
export interface WalletChoice { name: string; icon?: string; provider: Provider }

/** Wallets announced by the page's extensions (EIP-6963), with `window.ethereum` as a fallback. */
export async function findWallets(): Promise<WalletChoice[]> {
  const found = new Map<string, WalletChoice>();
  const heard = (e: any) => found.set(e.detail.info.rdns ?? e.detail.info.uuid, { name: e.detail.info.name, icon: e.detail.info.icon, provider: e.detail.provider });
  window.addEventListener("eip6963:announceProvider", heard);
  window.dispatchEvent(new Event("eip6963:requestProvider"));
  await new Promise((r) => setTimeout(r, 250));
  window.removeEventListener("eip6963:announceProvider", heard);
  const injected = (window as { ethereum?: Provider }).ethereum;
  if (!found.size && injected) found.set("injected", { name: "Browser wallet", provider: injected });
  return [...found.values()];
}

/** Error 4100: the wallet has not (or no longer) authorised this page for that account or method. */
export const unauthorized = (e: any) => e?.code === 4100 || /not been authorized/i.test(e?.message ?? "");

/**
 * Runs a wallet call; if the wallet says this page is not authorised, asks for the permission
 * again (the wallet shows its account picker) and tries once more.
 */
export async function authorised<T>(provider: Provider, account: string | undefined, call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (e) {
    if (!unauthorized(e)) throw e;
    await provider.request({ method: "wallet_requestPermissions", params: [{ eth_accounts: {} }] });
    const granted: string[] = await provider.request({ method: "eth_requestAccounts" });
    if (account && !granted.some((a) => a.toLowerCase() === account.toLowerCase())) {
      throw new Error(`connect the account ${account} to this site in your wallet, then try again`);
    }
    return call();
  }
}

export async function useChain(provider: Provider, chain: SourceChain) {
  const chainId = "0x" + chain.chainId.toString(16);
  const current = async () => Number(await provider.request({ method: "eth_chainId" }));
  if ((await current()) === chain.chainId) return;
  try {
    await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] });
  } catch (e: any) {
    if (e?.code === 4001) throw e;
    await provider.request({
      method: "wallet_addEthereumChain",
      params: [{ chainId, chainName: chain.name, rpcUrls: [chain.rpc], blockExplorerUrls: [chain.explorer], nativeCurrency: chain.native }],
    });
  }
  if ((await current()) !== chain.chainId) throw new Error(`switch your wallet to ${chain.name}, then try again`);
}

/** Read on the public RPC of the chain: does not depend on what the wallet is connected to. */
export async function rpcCall(chain: SourceChain, method: string, params: unknown[]): Promise<any> {
  const answer = await fetch(chain.rpc, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const body = await answer.json();
  if (body.error) throw new Error(`${chain.name}: ${body.error.message}`);
  return body.result;
}

const ethCall = async (chain: SourceChain, to: string, data: string) => BigInt((await rpcCall(chain, "eth_call", [{ to, data }, "latest"])) || "0x0");

export interface Pocket { usdc: bigint; gas: bigint }
export async function pocket(chain: SourceChain, owner: string): Promise<Pocket> {
  const [usdc, gas] = await Promise.all([ethCall(chain, chain.usdc, balanceData(owner)), rpcCall(chain, "eth_getBalance", [owner, "latest"])]);
  return { usdc, gas: BigInt(gas) };
}
export const allowance = (chain: SourceChain, owner: string) => ethCall(chain, chain.usdc, allowanceData(owner, TOKEN_MESSENGER));

/** The wallet shows the transaction and the visitor signs it (or not). */
export async function send(provider: Provider, chain: SourceChain, from: string, to: string, data: string): Promise<string> {
  return authorised(provider, from, async () => {
    await useChain(provider, chain);
    return provider.request({ method: "eth_sendTransaction", params: [{ from, to, data }] });
  });
}

export async function mined(chain: SourceChain, hash: string, seconds = 300, dropped = () => false) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await new Promise((r) => setTimeout(r, 1500))) {
    if (dropped()) return;
    const receipt = await rpcCall(chain, "eth_getTransactionReceipt", [hash]).catch(() => null);
    if (!receipt) continue;
    if (receipt.status !== "0x1") throw new Refused(`the transaction failed on ${chain.name}: nothing was burned`);
    return;
  }
  throw new Error(`${chain.name} has not confirmed the transaction yet: come back to this page in a moment`);
}
export class Refused extends Error {}

/** Highest fee accepted, 6 decimals. Zero for a standard transfer. */
export async function maxFee(chain: SourceChain, amount: bigint) {
  if (chain.finality === 2000) return 0n;
  const answer = await fetch(`${IRIS}/v2/burn/USDC/fees/${chain.domain}/${STELLAR_DOMAIN}`);
  const fees: { finalityThreshold: number; minimumFee: number }[] = await answer.json();
  const bps = fees.find((f) => f.finalityThreshold === chain.finality)?.minimumFee;
  if (bps === undefined) throw new Error("Circle did not give the transfer fee: try again");
  // Basis points may be fractional: computed in millionths of a basis point, with 50% of margin.
  return (amount * BigInt(Math.ceil(bps * 1_500_000))) / 10_000_000_000n + 1n;
}

/** The attested message of a burn; nothing while Circle is still waiting for finality. */
export async function attestation(chain: SourceChain, burnTx: string): Promise<{ message: string; attestation: string } | undefined> {
  const answer = await fetch(`${IRIS}/v2/messages/${chain.domain}?transactionHash=${burnTx}`);
  if (answer.status === 404) return;
  if (!answer.ok) throw new Error(`Circle attestation service: ${answer.status}`);
  const found = (await answer.json()).messages?.[0];
  if (found?.status !== "complete" || !/^0x[0-9a-f]+$/i.test(found.attestation)) return;
  return { message: found.message, attestation: found.attestation };
}
