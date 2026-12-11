//! Hide one real price request in a group of fake requests with a similar value.

use nullask_mirror::{in_eth, tokens, Mirror};
use std::collections::HashSet;
use std::fmt;

pub type Error = Box<dyn std::error::Error + Send + Sync>;

/// One price request.
#[derive(Clone, Debug, PartialEq, Eq, Hash)]
pub struct Request {
    pub sell: String,
    pub buy: String,
    pub amount: String,
}

/// The request as one sentence: "Quote 40,000 USDC to ETH."
impl fmt::Display for Request {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        let amount = self.amount.replace(',', "");
        let (whole, part) = amount.split_at(amount.find('.').unwrap_or(amount.len()));
        let digits = whole.chars().count();
        f.write_str("Quote ")?;
        for (i, c) in whole.chars().enumerate() {
            if i > 0 && (digits - i) % 3 == 0 {
                f.write_str(",")?;
            }
            write!(f, "{c}")?;
        }
        write!(f, "{part} {} to {}.", self.sell, self.buy)
    }
}

/// Uniform, without the bias of %.
fn random(n: usize) -> usize {
    let n = n as u32;
    let max = u32::MAX - u32::MAX % n;
    loop {
        let x = getrandom::u32().expect("the system has secure random numbers");
        if x < max {
            return (x % n) as usize;
        }
    }
}

/// The number of digits, without the zeros at the two ends.
fn digits(text: &str) -> usize {
    let digits: String = text.chars().filter(char::is_ascii_digit).collect();
    digits.trim_matches('0').len().max(1)
}

fn factor() -> f64 {
    4f64.powf(random(2001) as f64 / 1000.0 - 1.0)
}

/// Hides a request in a group with n decoys. Gives the group and the place of the real request.
///
/// The mirror comes from `nullask_mirror::read_mirror`. Without it, each decoy sells the same token.
/// Nothing in the group points to the real request: not its size, not its number of digits, and not a pair with ETH.
/// A pair with a large pool comes more often, as in real traffic.
pub fn decoys(real: &Request, n: usize, mirror: Option<&Mirror>) -> Result<(Vec<Request>, usize), Error> {
    decoys_like(real, n, mirror, &[])
}

/// The same as [`decoys`], but 4 of 5 decoys copy the pair of a recent swap that a different person made.
pub fn decoys_like(real: &Request, n: usize, mirror: Option<&Mirror>, recent: &[Request]) -> Result<(Vec<Request>, usize), Error> {
    let size: f64 = real.amount.replace(',', "").parse().unwrap_or(0.0);
    if !(1e-6..=1e20).contains(&size) {
        return Err("enter a size that is more than 0, for example 40,000".into());
    }
    if real.sell == real.buy {
        return Err("select two different tokens".into());
    }
    let clean = Request { amount: size.to_string(), ..real.clone() };
    let all: Vec<&str> = tokens().iter().map(|t| t.symbol.as_str()).collect();
    let prices = mirror.map(|m| (m, size * in_eth(m, &real.sell))).filter(|(_, worth)| *worth > 0.0);
    // The square root of the pool size is near the real share of a token. Each pool has ETH on one side.
    let root = |s: &str| prices.and_then(|(m, _)| m.reserves.get(s)).map_or(0.0, |r| (r.eth as f64).sqrt());
    let half: f64 = all.iter().map(|s| root(s)).sum();
    let popular = || {
        let mut x = random(u32::MAX as usize) as f64 / u32::MAX as f64 * 2.0 * half;
        let hit = all.iter().position(|s| {
            x -= if *s == "ETH" { half } else { root(s) };
            x < 0.0
        });
        all[hit.unwrap_or(all.len() - 1)]
    };
    let keep = digits(&clean.amount);
    let has_eth = prices.is_some() && (real.sell == "ETH" || real.buy == "ETH");
    let known: Vec<&Request> = recent
        .iter()
        .filter(|r| has_eth && (r.sell == "ETH") != (r.buy == "ETH") && root(if r.sell == "ETH" { &r.buy } else { &r.sell }) > 0.0)
        .collect();
    let middle = 1.0 / factor(); // a random middle, so the real size is not the middle of the group

    let mut seen = HashSet::from([clean.clone()]);
    let mut group = vec![clean.clone()];
    let mut tries = 0;
    while group.len() <= n && tries / 200 < n {
        tries += 1;
        let (sell, buy) = if prices.is_none() {
            (real.sell.as_str(), all[random(all.len())])
        } else if !known.is_empty() && random(5) > 0 {
            let r = known[random(known.len())];
            (r.sell.as_str(), r.buy.as_str())
        } else {
            (popular(), popular())
        };
        if sell == buy || (has_eth && sell != "ETH" && buy != "ETH") {
            continue;
        }
        let same = prices.map_or(size, |(m, worth)| worth / in_eth(m, sell)); // the size with the same value
        let near: f64 = format!("{:.*e}", keep - 1, same * middle * factor()).parse()?;
        if !(1e-6..=1e20).contains(&near) || digits(&near.to_string()) != keep {
            continue;
        }
        let r = Request { sell: sell.into(), buy: buy.into(), amount: near.to_string() };
        if seen.insert(r.clone()) {
            group.push(r);
        }
    }
    for i in (1..group.len()).rev() {
        group.swap(i, random(i + 1));
    }
    let at = group.iter().position(|r| *r == clean).expect("the real request is in the group");
    Ok((group, at))
}
