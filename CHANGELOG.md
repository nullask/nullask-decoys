# Changelog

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
