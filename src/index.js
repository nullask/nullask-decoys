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
 */
export function decoys(real, n, mirror = null) {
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
  const factor = () => 4 ** (rand(2001) / 1000 - 1), middle = 1 / factor(); // a random middle, so the real size is not the middle of the group
  const seen = new Set([JSON.stringify(clean)]), list = [];
  for (let tries = 0; list.length < n && tries < n * 200; tries++) {
    const [sell, buy] = worth > 0 ? [popular(), popular()] : [real.sell, pick(all)];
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

export const line = (r) => `Quote ${Number(r.amount).toLocaleString("en-US", { maximumFractionDigits: 18 })} ${r.sell} to ${r.buy}.`;
