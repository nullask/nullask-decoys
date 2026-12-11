import { inEth, pools, tokens } from "nullask-mirror";

// Uniform, without the bias of %.
function rand(n) {
  const max = Math.floor(2 ** 32 / n) * n, b = new Uint32Array(1);
  do crypto.getRandomValues(b); while (b[0] >= max);
  return b[0] % n;
}
const pick = (a) => a[rand(a.length)];
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// The number of digits, without the zeros at the two ends.
const digits = (s) => s.replace(/[^\d]/g, "").replace(/^0+|0+$/g, "").length || 1;

/**
 * Hides a request `{ sell, buy, amount }` in a group with n decoys: `{ list, at }`. list[at] is the real request.
 * mirror comes from readMirror() in nullask-mirror. Without it, each decoy sells the same token.
 * Nothing in the group points to the real request: not its size, not its number of digits, and not a pair with ETH.
 * A pair with a large pool comes more often, as in real traffic.
 * recent is a list of swaps that other people made, `{ sell, buy }`. With it, 4 of 5 decoys copy the pair of one of them.
 */
export function decoys(real, n, mirror = null, recent = []) {
  const size = Number(real.amount.replace(/,/g, ""));
  if (!(size >= 1e-6 && size <= 1e20)) throw new Error("Enter a size that is more than 0, for example 40,000.");
  if (real.sell === real.buy) throw new Error("Select two different tokens.");
  const clean = { ...real, amount: String(size) };
  const all = tokens.map((t) => t.symbol);
  const worth = mirror ? size * inEth(mirror, real.sell) : 0;
  // The square root of the pool size is near the real share of a token. Each pool has ETH on one side.
  const roots = new Map(worth > 0 ? pools.map((p, i) => [p.symbol, Math.sqrt(Number(mirror.reserves[i][1]))]) : []);
  const half = [...roots.values()].reduce((a, b) => a + b, 0);
  const popular = () => { let x = (rand(2 ** 32) / 2 ** 32) * 2 * half; return all.at(all.findIndex((s) => (x -= roots.get(s) ?? half) < 0)); };
  const keep = digits(clean.amount), hasEth = worth > 0 && [real.sell, real.buy].includes("ETH");
  const known = hasEth ? recent.filter((r) => r.sell !== r.buy && roots.has(r.sell === "ETH" ? r.buy : r.sell) && [r.sell, r.buy].includes("ETH")) : [];
  const copy = () => { const r = pick(known); return [r.sell, r.buy]; };
  const factor = () => 4 ** (rand(2001) / 1000 - 1), middle = 1 / factor(); // a random middle, so the real size is not the middle of the group
  const seen = new Set([JSON.stringify(clean)]), list = [];
  for (let tries = 0; list.length < n && tries < n * 200; tries++) {
    const [sell, buy] = worth <= 0 ? [real.sell, pick(all)] : known.length && rand(5) ? copy() : [popular(), popular()];
    if (sell === buy || (hasEth && sell !== "ETH" && buy !== "ETH")) continue;
    const same = worth > 0 ? worth / inEth(mirror, sell) : size; // the size with the same value
    const near = Number((same * middle * factor()).toPrecision(keep));
    if (!(near >= 1e-6 && near <= 1e20) || digits(String(near)) !== keep) continue;
    const r = { sell, buy, amount: String(near) };
    const id = JSON.stringify(r);
    if (seen.has(id)) continue;
    seen.add(id);
    list.push(r);
  }
  const mixed = shuffle([...list, clean]);
  return { list: mixed, at: mixed.indexOf(clean) };
}

// The Swap event of a Uniswap V2 pool.
const SWAP = "0xd78ad95fa46c994b6551d0da85fc275fe613ce37657fb8d5e3d130840159d822";

/** The pairs of the Uniswap V2 swaps of the last blocks: `[{ sell, buy }]`. It asks for all the pools, so it does not show your pair. */
export async function readRecent(rpc = "https://ethereum-rpc.publicnode.com", blocks = 100) {
  const call = async (method, params) => {
    const r = await fetch(rpc, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), signal: AbortSignal.timeout(8_000) });
    const { result } = await r.json();
    if (!r.ok || result === undefined) throw new Error(`Ethereum did not reply. Status ${r.status}.`);
    return result;
  };
  const from = Math.max(0, Number(await call("eth_blockNumber", [])) - blocks);
  const logs = await call("eth_getLogs", [{ fromBlock: `0x${from.toString(16)}`, toBlock: "latest", address: pools.map((p) => p.pair), topics: [SWAP] }]);
  if (!Array.isArray(logs)) throw new Error("Ethereum did not give a list of swaps.");
  return logs.flatMap(({ address, data }) => {
    const pool = pools.find((p) => p.pair.toLowerCase() === address.toLowerCase());
    const [in0, in1] = (data.slice(2).match(/.{64}/g) ?? []).map((w) => BigInt(`0x${w}`));
    if (!pool || in1 === undefined || (in0 > 0n) === (in1 > 0n)) return []; // a swap with two inputs has no clear side
    return [(in0 > 0n) === pool.flip ? { sell: "ETH", buy: pool.symbol } : { sell: pool.symbol, buy: "ETH" }];
  });
}

export const line = (r) => `Quote ${Number(r.amount).toLocaleString("en-US", { maximumFractionDigits: 18 })} ${r.sell} to ${r.buy}.`;
