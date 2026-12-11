use nullask_decoys::{decoys, decoys_like, Request};
use nullask_mirror::{in_eth, tokens, Mirror, Reserve};
use std::collections::HashSet;

fn pools() -> Mirror {
    let reserve = |d: usize| Reserve { token: 3_000_000 * 10u128.pow(d as u32), eth: 1000 * 10u128.pow(18) };
    let reserves = tokens().iter().filter(|t| t.symbol != "ETH").map(|t| (t.symbol.clone(), reserve(t.decimals))).collect();
    Mirror { block: 1, reserves }
}

fn request(buy: &str, amount: &str) -> Request {
    Request { sell: "USDC".into(), buy: buy.into(), amount: amount.into() }
}

#[test]
fn there_are_64_different_requests_and_one_is_real() {
    let m = pools();
    for mirror in [Some(&m), None] {
        let (group, at) = decoys(&request("ETH", "40,000"), 63, mirror).unwrap();
        assert_eq!(group.iter().map(Request::to_string).collect::<HashSet<_>>().len(), 64);
        assert_eq!(group[at], request("ETH", "40000"));
        assert!(group.iter().all(|r| r.sell != r.buy));
    }
}

#[test]
fn each_decoy_has_a_similar_value() {
    let m = pools();
    for _ in 0..100 {
        for r in decoys(&request("ETH", "40,000"), 63, Some(&m)).unwrap().0 {
            let ratio = r.amount.parse::<f64>().unwrap() * in_eth(&m, &r.sell) / (40_000.0 * in_eth(&m, "USDC"));
            assert!(ratio > 1.0 / 24.0 && ratio < 24.0 && (r.sell == "ETH" || r.buy == "ETH"), "{r} {ratio}");
        }
    }
}

#[test]
fn the_place_of_the_real_request_changes() {
    let m = pools();
    let places: HashSet<usize> = (0..40).map(|_| decoys(&request("ETH", "40,000"), 31, Some(&m)).unwrap().1).collect();
    assert!(places.len() > 5);
}

#[test]
fn the_text_of_a_request() {
    for (amount, text) in [("40,000", "40,000"), ("0.00001", "0.00001"), ("5000000000", "5,000,000,000"), ("2.5", "2.5")] {
        assert_eq!(request("ETH", amount).to_string(), format!("Quote {text} USDC to ETH."));
    }
}

#[test]
fn a_bad_request_is_an_error() {
    for amount in ["0", "-1", "", "abc", "inf", "nan", "1e30"] {
        assert!(decoys(&request("ETH", amount), 3, None).is_err(), "{amount}");
    }
    assert!(decoys(&request("USDC", "1"), 3, None).is_err());
}

#[test]
fn a_large_pool_comes_more_often() {
    let mut m = pools();
    let r = m.reserves.get_mut("USDC").unwrap();
    (r.token, r.eth) = (r.token * 100, r.eth * 100);
    let real = Request { sell: "UNI".into(), ..request("ETH", "41234.5") };
    let group: Vec<Request> = (0..40).flat_map(|_| decoys(&real, 31, Some(&m)).unwrap().0).collect();
    let share = group.iter().filter(|r| r.sell == "USDC" || r.buy == "USDC").count() as f64 / group.len() as f64;
    assert!(share > 0.45 && share < 0.63, "{share}"); // 10 of 18, less the real request
}

#[test]
fn decoys_copy_recent_swaps() {
    let m = pools();
    let swap = |sell: &str, buy: &str| Request { sell: sell.into(), buy: buy.into(), amount: "41234.5".into() };
    let recent = [swap("PEPE", "ETH"), swap("ETH", "ETH"), swap("NOPE", "ETH"), swap("PEPE", "UNI")];
    let all: Vec<Request> = (0..40).flat_map(|_| decoys_like(&swap("UNI", "ETH"), 31, Some(&m), &recent).unwrap().0).collect();
    let share = all.iter().filter(|r| r.sell == "PEPE" && r.buy == "ETH").count() as f64 / all.len() as f64;
    assert!(share > 0.75 && share < 0.9, "{share}");
}
