"""Hide one real price request in a group of fake requests with a similar value."""

import re
import secrets
from collections.abc import Sequence
from dataclasses import dataclass
from decimal import Decimal

from nullask_mirror import TOKENS, Mirror, in_eth

_random = secrets.SystemRandom()


@dataclass(frozen=True)
class Request:
    sell: str
    buy: str
    amount: str

    def __str__(self) -> str:
        return f"Quote {Decimal(self.amount.replace(',', '')):,f} {self.sell} to {self.buy}."


def _text(n: float) -> str:
    return re.sub(r"\.0$", "", f"{Decimal(repr(n)):f}")


def _digits(text: str) -> int:
    """The number of digits, without the zeros at the two ends."""
    return len(re.sub("[^0-9]", "", text).strip("0")) or 1


def _factor() -> float:
    return 4 ** (secrets.randbelow(2001) / 1000 - 1)


def decoys(real: Request, n: int, mirror: Mirror | None = None, recent: Sequence[Request] = ()) -> tuple[list[Request], int]:
    """Hides a request in a group with n decoys. Gives the group and the place of the real request.

    The mirror comes from read_mirror() in nullask_mirror. Without it, each decoy sells the same token.
    Nothing in the group points to the real request: not its size, not its number of digits, and not a pair with ETH.
    A pair with a large pool comes more often, as in real traffic.
    recent is a list of swaps that other people made. With it, 4 of 5 decoys copy the pair of one of them.
    """
    try:
        size = float(real.amount.replace(",", ""))
    except ValueError:
        size = 0.0
    if not 1e-6 <= size <= 1e20:
        raise ValueError("Enter a size that is more than 0, for example 40,000.")
    if real.sell == real.buy:
        raise ValueError("Select two different tokens.")
    clean = Request(real.sell, real.buy, _text(size))
    worth = size * in_eth(mirror, real.sell) if mirror else 0.0
    every = list(TOKENS)
    # The square root of the pool size is near the real share of a token. Each pool has ETH on one side.
    roots = {s: r[1] ** 0.5 for s, r in mirror.reserves.items()} if worth > 0 else {}
    share = [sum(roots.values()) if s == "ETH" else roots.get(s, 0.0) for s in every]
    keep = _digits(clean.amount)
    has_eth = worth > 0 and "ETH" in (real.sell, real.buy)
    known = [(r.sell, r.buy) for r in recent if has_eth and (r.sell == "ETH") != (r.buy == "ETH") and {r.sell, r.buy} <= {"ETH", *roots}]
    middle = 1 / _factor()  # a random middle, so the real size is not the middle of the group
    group = {clean: None}  # a dict keeps each request one time
    for _ in range(n * 200):
        if len(group) > n:
            break
        if worth <= 0:
            sell, buy = real.sell, secrets.choice(every)
        elif known and secrets.randbelow(5):
            sell, buy = secrets.choice(known)
        else:
            sell, buy = _random.choices(every, share, k=2)
        if sell == buy or (has_eth and "ETH" not in (sell, buy)):
            continue
        same = worth / in_eth(mirror, sell) if worth > 0 else size  # the size with the same value
        near = float(f"{same * middle * _factor():.{keep - 1}e}")
        if 1e-6 <= near <= 1e20 and _digits(_text(near)) == keep:
            group[Request(sell, buy, _text(near))] = None
    mixed = list(group)
    _random.shuffle(mixed)
    return mixed, mixed.index(clean)
