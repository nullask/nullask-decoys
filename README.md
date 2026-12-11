# nullask-decoys

[![ci](https://github.com/nullask/nullask-decoys/actions/workflows/ci.yml/badge.svg)](https://github.com/nullask/nullask-decoys/actions/workflows/ci.yml)

Want to disappear? Look like everyone else.

nullask-decoys hides one real price request in a group of fake requests. The fake requests have a similar value and the same number of digits. If the real request has ETH, each fake request has ETH too. Live pool prices set the sizes.

## Try it

```sh
npx -y github:nullask/nullask-decoys 40,000 USDC ETH 7
```

```text
Quote 40,000 USDC to ETH.
Quote 20 ETH to UNI.
Quote 9 ETH to SHIB.
Quote 40 ETH to USDC.
Quote 600 AAVE to ETH.
Quote 100 ETH to AAVE.
Quote 10 ETH to AAVE.
Quote 7,000 UNI to ETH.

The real request is number 1 of 8. Do not send this line.
```

Each run gives a different group. The last line goes to stderr, so a pipe gets the requests only.

## Use it in code

| Language | Install |
|---|---|
| JavaScript, TypeScript | `npm install github:nullask/nullask-decoys github:nullask/nullask-mirror` |
| Python | `pip install "nullask-decoys @ git+https://github.com/nullask/nullask-decoys@v0.13.0#subdirectory=python"` |
| Go | `go get github.com/nullask/nullask-decoys/go@v0.13.0` |
| Rust | `cargo add nullask-decoys --git https://github.com/nullask/nullask-decoys --tag v0.13.0` |

JavaScript and TypeScript:

```js
import { decoys, line, readRecent } from "nullask-decoys";
import { readMirror } from "nullask-mirror";

const real = { sell: "USDC", buy: "ETH", amount: "40,000" };
const { list, at } = decoys(real, 31, await readMirror(), await readRecent());
for (const request of list) await askYourProvider(line(request)); // send all of them, in this order
// list[at] is the real request
```

Python:

```python
from nullask_decoys import Request, decoys
from nullask_mirror import read_mirror

group, at = decoys(Request("USDC", "ETH", "40,000"), 31, read_mirror())
for request in group:
    ask_your_provider(str(request))
# group[at] is the real request
```

Go:

```go
import (
	decoys "github.com/nullask/nullask-decoys/go"
	mirror "github.com/nullask/nullask-mirror/go"
)

m, err := mirror.Read(ctx, "")
if err != nil {
	log.Fatal(err)
}
group, at, err := decoys.Make(decoys.Request{Sell: "USDC", Buy: "ETH", Amount: "40,000"}, 31, m)
// group[at] is the real request
```

Rust:

```rust
use nullask_decoys::{decoys, Request};

let mirror = nullask_mirror::read_mirror(None)?;
let real = Request { sell: "USDC".into(), buy: "ETH".into(), amount: "40,000".into() };
let (group, at) = decoys(&real, 31, Some(&mirror))?;
// group[at] is the real request
```

## Recent swaps

An attacker knows which pairs people trade now. So give the decoys a list of recent swaps, and they copy those pairs. JavaScript reads the list with `readRecent()`. In Python, Go and Rust, give your own list:

| Language | Code |
|---|---|
| Python | `decoys(real, 31, mirror, recent)` |
| Go | `decoys.Make(real, 31, m, recent...)` |
| Rust | `decoys_like(&real, 31, Some(&mirror), &recent)` |

Use the swaps of the last 20 minutes. An old list makes the real request easier to find.

## Does it work?

[Guess the trade](https://dapp.nullask.com/guess) hides real Ethereum swaps in groups from this package. It shows how often people find the real one.

## Limits

- The decoys are not perfect. We tested groups of 8 with 826 real swaps. With recent swaps, an attacker that knows the pairs and the sizes found 23 of 100 real requests. Without them, it found 42. A random guess finds 12 or 13.
- Recent swaps work only if the real request has ETH.
- A group hides one request. If you ask for the same pair many times, the real pair is in each group. Then use [nullask-mirror](https://github.com/nullask/nullask-mirror), which sends no price request.
- The trade is public when it is on-chain. A provider can then find the request that agrees with it.
- The tokens come from a fixed list of ten.
- Each decoy is one more request to your provider. Look at your rate limit first.

## Nullask

Nullask makes privacy tools for AI agents. [Try them in the app](https://dapp.nullask.com) or [read the docs](https://docs.nullask.com).

| Repo | What it does |
|---|---|
| [nullask-leak](https://github.com/nullask/nullask-leak) | Finds what a request gives away |
| [nullask-mask](https://github.com/nullask/nullask-mask) | Replaces real names with code names |
| [nullask-decoys](https://github.com/nullask/nullask-decoys) | Hides one request in a group |
| [nullask-mirror](https://github.com/nullask/nullask-mirror) | Calculates a swap price on your device |
| [nullask-mcp](https://github.com/nullask/nullask-mcp) | Gives all the tools to an AI agent |

Apache-2.0
