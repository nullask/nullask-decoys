import { inEth, tokens } from "nullask-mirror";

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

const digits = (s) => s.replace(/[^\d]/g, "").replace(/^0+|0+$/g, "").length || 1;

/**
 * Hides a request `{ sell, buy, amount }` in a group with n decoys: `{ list, at }`. list[at] is the real request.
 * mirror comes from readMirror() in nullask-mirror. Without it, each decoy sells the same token.
 */
export function decoys(real, n, mirror = null) {
  const size = Number(real.amount.replace(/,/g, ""));
  if (!(size >= 1e-6 && size <= 1e20)) throw new Error("Enter a size that is more than 0, for example 40,000.");
  if (real.sell === real.buy) throw new Error("Select two different tokens.");
  const clean = { ...real, amount: String(size) };
  const all = tokens.map((t) => t.symbol);
  const worth = mirror ? size * inEth(mirror, real.sell) : 0;
  const sells = worth > 0 ? all : [real.sell];
  const keep = digits(real.amount), seen = new Set([JSON.stringify(clean)]), list = [];
  for (let tries = 0; list.length < n && tries < n * 200; tries++) {
    const sell = pick(sells), buy = pick(all);
    if (sell === buy) continue;
    const same = worth > 0 ? worth / inEth(mirror, sell) : size; // the size with the same value
    const near = Number((same * 4 ** (rand(2001) / 1000 - 1)).toPrecision(Math.max(1, keep - rand(2))));
    if (!(near >= Math.max(same / 4, 1e-6) && near <= Math.min(same * 4, 1e20))) continue; // the rounding can move it out of 1/4 to 4 times the value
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
