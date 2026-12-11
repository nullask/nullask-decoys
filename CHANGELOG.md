# Changelog

## v0.13.0

- Add recent swaps. Give `decoys()` a list of recent swaps, and 4 of 5 decoys copy the pair of one of them. In JavaScript, `readRecent()` reads the list from Ethereum.
- In a test with 826 real swaps and groups of 8, an attacker that selects the most popular pair found 12 of 100 real requests. Without recent swaps it found 28. A random guess finds 12 or 13.
- An attacker that also knows the usual sizes found 23 of 100. Without recent swaps it found 42.
- The test of v0.12.0 used the average traffic, so its number (16 of 100) was too low. The traffic of one short period shows more.

## v0.12.0

- Fix: the real pair was easy to guess, because a decoy had a small pool as often as a large one. Now a large pool comes more often, as in real traffic.
- In a test with 1,218 real swaps and groups of 8, an attacker that knows the market found 16 of 100 real requests. With v0.11.0 it found 26. A random guess finds 12 or 13.

## v0.11.0

- Fix: the real size was near the middle of the group. Now its place is random.
- Fix: a decoy could have one digit less than the real size.
- Fix: a real request with ETH was easy to find, because most decoys had no ETH.
- The value of a decoy is now 1/16 to 16 times the real value.

## v0.10.0

- Add the Python, Go and Rust SDKs.
- Add TypeScript types.
- Fix: the size of a decoy could leave the range of 1/4 to 4 times the real value.

## v0.1.0

- Hide one price request in a group of 2 to 64.
- Library and command line.
