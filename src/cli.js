#!/usr/bin/env node
import { readMirror } from "nullask-mirror";
import { decoys, line } from "./index.js";

const [amount, sell, buy, count = "31"] = process.argv.slice(2), n = Number(count);
if (!buy || !Number.isInteger(n) || n < 1 || n > 63) {
  console.error("Use: nullask-decoys <size> <sell> <buy> [1 to 63 decoys]\nYour own Ethereum RPC: set NULLASK_RPC.");
  process.exit(2);
}
try {
  const mirror = await readMirror(process.env.NULLASK_RPC || undefined);
  const { list, at } = decoys({ amount, sell: sell.toUpperCase(), buy: buy.toUpperCase() }, n, mirror);
  console.log(list.map(line).join("\n"));
  console.error(`\nThe real request is number ${at + 1} of ${list.length}. Do not send this line.`); // stderr, so a pipe gets the list only
} catch (e) { console.error(e.message); process.exit(1); }
