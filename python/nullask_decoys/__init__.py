"""Hide one real price request in a group of fake requests with a similar value."""

import re
import secrets
from dataclasses import dataclass
from decimal import Decimal

from nullask_mirror import TOKENS, Mirror, in_eth


@dataclass(frozen=True)
class Request:
    sell: str
    buy: str
    amount: str

    def __str__(self) -> str:
        return f"Quote {Decimal(self.amount.replace(',', '')):,f} {self.sell} to {self.buy}."


def _text(n: float) -> str:
    return re.sub(r"\.0$", "", f"{Decimal(repr(n)):f}")


def decoys(real: Request, n: int, mirror: Mirror | None = None) -> tuple[list[Request], int]:
    """Hides a request in a group with n decoys. Gives the group and the place of the real request.

    The mirror comes from read_mirror() in nullask_mirror. Without it, each decoy sells the same token.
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
    sells = every if worth > 0 else [real.sell]
    keep = len(re.sub("[^0-9]", "", real.amount).strip("0")) or 1
    group = {clean: None}  # a dict keeps each request one time
    for _ in range(n * 200):
        if len(group) > n:
            break
        sell, buy = secrets.choice(sells), secrets.choice(every)
        if sell == buy:
            continue
        same = worth / in_eth(mirror, sell) if worth > 0 else size  # the size with the same value
        near = same * 4 ** (secrets.randbelow(2001) / 1000 - 1)
        near = float(f"{near:.{max(1, keep - secrets.randbelow(2)) - 1}e}")
        # The rounding can move it out of 1/4 to 4 times the value.
        if max(same / 4, 1e-6) <= near <= min(same * 4, 1e20):
            group[Request(sell, buy, _text(near))] = None
    mixed = list(group)
    secrets.SystemRandom().shuffle(mixed)
    return mixed, mixed.index(clean)
