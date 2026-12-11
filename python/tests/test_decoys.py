import unittest

from nullask_decoys import Request, decoys
from nullask_mirror import TOKENS, Mirror, in_eth

MIRROR = Mirror(1, {s: (3000 * 1000 * 10**t.decimals, 1000 * 10**18) for s, t in TOKENS.items() if s != "ETH"})
REAL = Request("USDC", "ETH", "40,000")


class Decoys(unittest.TestCase):
    def test_64_different_requests_and_one_is_real(self):
        for mirror in (MIRROR, None):
            group, at = decoys(REAL, 63, mirror)
            self.assertEqual((len(group), len({str(r) for r in group})), (64, 64))
            self.assertEqual(group[at], Request("USDC", "ETH", "40000"))
            self.assertTrue(all(r.sell != r.buy and float(r.amount) > 0 for r in group))

    def test_each_decoy_has_a_similar_value(self):
        for _ in range(100):
            for r in decoys(REAL, 63, MIRROR)[0]:
                ratio = float(r.amount) * in_eth(MIRROR, r.sell) / (40_000 * in_eth(MIRROR, "USDC"))
                self.assertTrue(1 / 24 < ratio < 24 and "ETH" in (r.sell, r.buy), r)

    def test_the_place_of_the_real_request_changes(self):
        self.assertGreater(len({decoys(REAL, 31, MIRROR)[1] for _ in range(40)}), 5)

    def test_a_large_pool_comes_more_often(self):
        times = lambda s: 100 if s == "USDC" else 1
        large = Mirror(1, {s: (t * times(s), e * times(s)) for s, (t, e) in MIRROR.reserves.items()})
        group = [r for _ in range(40) for r in decoys(Request("UNI", "ETH", "41234.5"), 31, large)[0]]
        share = sum("USDC" in (r.sell, r.buy) for r in group) / len(group)
        self.assertTrue(0.45 < share < 0.63, share)  # 10 of 18, less the real request

    def test_decoys_copy_recent_swaps(self):
        recent = [Request(s, b, "1") for s, b in (("PEPE", "ETH"), ("ETH", "ETH"), ("NOPE", "ETH"), ("PEPE", "UNI"))]
        group = [r for _ in range(40) for r in decoys(Request("UNI", "ETH", "41234.5"), 31, MIRROR, recent)[0]]
        share = sum((r.sell, r.buy) == ("PEPE", "ETH") for r in group) / len(group)
        self.assertTrue(0.75 < share < 0.9, share)

    def test_the_text_of_a_request(self):
        for amount, text in (("40,000", "40,000"), ("0.00001", "0.00001"), ("5000000000", "5,000,000,000"), ("2.5", "2.5")):
            self.assertEqual(str(Request("USDC", "ETH", amount)), f"Quote {text} USDC to ETH.")

    def test_a_bad_request_is_an_error(self):
        for amount in ("0", "-1", "", "abc", "inf", "nan", "1e30"):
            with self.assertRaisesRegex(ValueError, "more than 0"):
                decoys(Request("USDC", "ETH", amount), 3, MIRROR)
        with self.assertRaisesRegex(ValueError, "different"):
            decoys(Request("USDC", "USDC", "1"), 3, MIRROR)


if __name__ == "__main__":
    unittest.main()
