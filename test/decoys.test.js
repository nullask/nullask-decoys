import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { inEth, pools } from "nullask-mirror";
import { createServer } from "node:http";
import { decoys, line, readRecent } from "../src/index.js";

const mirror = { block: 1, reserves: pools.map((p) => (["USDC", "USDT"].includes(p.symbol) ? ["3000000000000", "1000000000000000000000"] : ["3000000000000000000000000", "1000000000000000000000"])) };
const real40 = { sell: "USDC", buy: "ETH", amount: "40000" };
const real = { sell: "USDC", buy: "ETH", amount: "40,000" };

for (const m of [mirror, null])
  test(`64 different requests, one real ${m ? "with" : "without"} pool prices`, () => {
    const { list, at } = decoys(real, 63, m);
    assert.equal(list.length, 64);
    assert.equal(new Set(list.map(line)).size, 64);
    assert.deepEqual(list[at], { ...real, amount: "40000" });
    assert.ok(list.every((r) => r.sell !== r.buy && Number(r.amount) > 0));
  });

const worth = (r) => Number(r.amount) * inEth(mirror, r.sell);

test("each decoy has a similar value", () => {
  const ok = (x) => x > 1 / 24 && x < 24; // 1/16 to 16, plus the rounding to one digit
  for (let i = 0; i < 100; i++) for (const r of decoys(real, 63, mirror).list) assert.ok(ok(worth(r) / worth(real40)), line(r));
});

test("each decoy has the same number of digits, and ETH if the real request has it", () => {
  for (const amount of ["40,000", "1.25", "0.0307", "1234567.5"]) {
    const n = amount.replace(/\D/g, "").replace(/^0+|0+$/g, "").length;
    for (const r of decoys({ ...real, amount }, 31, mirror).list) {
      assert.equal(r.amount.replace(/\D/g, "").replace(/^0+|0+$/g, "").length, n, r.amount);
      assert.ok([r.sell, r.buy].includes("ETH"));
    }
  }
  assert.ok(decoys({ sell: "LINK", buy: "UNI", amount: "100" }, 31, mirror).list.some((r) => r.sell !== "ETH" && r.buy !== "ETH"));
});

test("a large pool comes more often, as in real traffic", () => {
  const large = { block: 1, reserves: pools.map((p, i) => [String(BigInt(mirror.reserves[i][0]) * (p.symbol === "USDC" ? 100n : 1n)), p.symbol === "USDC" ? "100000000000000000000000" : "1000000000000000000000"]) };
  const list = Array.from({ length: 40 }, () => decoys({ sell: "UNI", buy: "ETH", amount: "41234.5" }, 31, large).list).flat();
  const share = list.filter((r) => [r.sell, r.buy].includes("USDC")).length / list.length;
  assert.ok(share > 0.45 && share < 0.63, String(share)); // 10 of 18, less the real request
});

test("decoys copy recent swaps", () => {
  const recent = [{ sell: "PEPE", buy: "ETH" }, { sell: "ETH", buy: "ETH" }, { sell: "NOPE", buy: "ETH" }, { sell: "PEPE", buy: "UNI" }];
  const share = (real) => { const list = Array.from({ length: 40 }, () => decoys(real, 31, mirror, recent).list).flat(); return list.filter((r) => r.sell === "PEPE" && r.buy === "ETH").length / list.length; };
  const s = share({ sell: "UNI", buy: "ETH", amount: "41234.5" });
  assert.ok(s > 0.75 && s < 0.9, String(s)); // 4 of 5, and some of the rest, less the real request
  assert.ok(share({ sell: "LINK", buy: "UNI", amount: "41234.5" }) < 0.2); // a real request with no ETH must not be the only one
});

test("readRecent reads the pair of each swap", async () => {
  const log = (symbol, ...in2) => ({ address: pools.find((p) => p.symbol === symbol).pair.toUpperCase().replace("0X", "0x"), data: "0x" + [...in2, 0, 0].map((n) => n.toString(16).padStart(64, "0")).join("") });
  const results = { eth_blockNumber: "0x3e8", eth_getLogs: [log("USDC", 5, 0), log("USDC", 0, 5), log("USDT", 5, 0), log("USDT", 0, 5), log("USDC", 5, 5), { address: "0x1", data: "0x" }] };
  const calls = [], server = createServer(async (req, res) => { let text = ""; for await (const c of req) text += c; const { method, params } = JSON.parse(text); calls.push({ method, params }); res.end(JSON.stringify({ result: results[method] })); });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const url = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.deepEqual((await readRecent(url)).map((r) => `${r.sell}>${r.buy}`), ["USDC>ETH", "ETH>USDC", "ETH>USDT", "USDT>ETH"]);
    assert.equal(calls[1].params[0].fromBlock, "0x384");
    assert.equal(calls[1].params[0].address.length, pools.length);
    results.eth_getLogs = "0x2a";
    await assert.rejects(readRecent(url), /list of swaps/);
  } finally { server.close(); server.closeAllConnections(); }
});

test("the real size is not always in the middle", () => {
  let ends = 0;
  for (let i = 0; i < 400; i++) {
    const { list, at } = decoys({ ...real, amount: "41234.5" }, 7, mirror), sizes = list.map(worth);
    if (sizes[at] === Math.max(...sizes) || sizes[at] === Math.min(...sizes)) ends++;
  }
  assert.ok(ends > 60 && ends < 140, `${ends} of 400`); // 2 of 8 places is 100 of 400
});

test("the place of the real request changes", () => assert.ok(new Set(Array.from({ length: 40 }, () => decoys(real, 31, mirror).at)).size > 5));

test("a bad request gives an error", () => {
  for (const amount of ["0", "-1", "", "abc", "Infinity", "1e30"]) assert.throws(() => decoys({ ...real, amount }, 3, mirror), /more than 0/);
  assert.throws(() => decoys({ ...real, buy: "USDC" }, 3, mirror), /different/);
});

test("the other languages have the same version", () => {
  const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8"), { version } = JSON.parse(read("package.json"));
  for (const f of ["python/pyproject.toml", "rust/Cargo.toml"]) assert.equal(read(f).match(/^version = "(.*)"/m)[1], version, f);
});
