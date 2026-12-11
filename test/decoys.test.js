import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { inEth, pools } from "nullask-mirror";
import { decoys, line } from "../src/index.js";

const mirror = { block: 1, reserves: pools.map((p) => (["USDC", "USDT"].includes(p.symbol) ? ["3000000000000", "1000000000000000000000"] : ["3000000000000000000000000", "1000000000000000000000"])) };
const real = { sell: "USDC", buy: "ETH", amount: "40,000" };

for (const m of [mirror, null])
  test(`64 different requests, one real ${m ? "with" : "without"} pool prices`, () => {
    const { list, at } = decoys(real, 63, m);
    assert.equal(list.length, 64);
    assert.equal(new Set(list.map(line)).size, 64);
    assert.deepEqual(list[at], { ...real, amount: "40000" });
    assert.ok(list.every((r) => r.sell !== r.buy && Number(r.amount) > 0));
  });

test("each decoy has a similar value", () => {
  const worth = (r) => Number(r.amount) * inEth(mirror, r.sell), { list, at } = decoys(real, 63, mirror);
  const ok = (x) => x > 0.2499 && x < 4.0001; // 1/4 to 4, plus the error of a float
  for (let i = 0; i < 100; i++) for (const r of decoys(real, 63, mirror).list) assert.ok(ok(worth(r) / worth(list[at])), line(r));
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
