package decoys

import (
	"math/big"
	"strconv"
	"testing"

	mirror "github.com/nullask/nullask-mirror/go"
)

func units(n int64, decimals int) *big.Int {
	p := new(big.Int).Exp(big.NewInt(10), big.NewInt(int64(decimals)), nil)
	return p.Mul(p, big.NewInt(n))
}

func pools() *mirror.Mirror {
	m := &mirror.Mirror{Block: 1, Reserves: map[string]mirror.Reserve{}}
	for _, t := range mirror.Tokens {
		if t.Symbol != "ETH" {
			m.Reserves[t.Symbol] = mirror.Reserve{Token: units(3_000_000, t.Decimals), ETH: units(1000, 18)}
		}
	}
	return m
}

var want = Request{"USDC", "ETH", "40,000"}

func Test64DifferentRequestsAndOneIsReal(t *testing.T) {
	for _, m := range []*mirror.Mirror{pools(), nil} {
		group, at, err := Make(want, 63, m)
		if err != nil || len(group) != 64 || group[at] != (Request{"USDC", "ETH", "40000"}) {
			t.Fatal(len(group), at, err)
		}
		seen := map[string]bool{}
		for _, r := range group {
			seen[r.String()] = true
			if r.Sell == r.Buy {
				t.Error(r)
			}
		}
		if len(seen) != 64 {
			t.Error(len(seen))
		}
	}
}

func TestEachDecoyHasASimilarValue(t *testing.T) {
	m := pools()
	for range 100 {
		group, _, _ := Make(want, 63, m)
		for _, r := range group {
			n, err := strconv.ParseFloat(r.Amount, 64)
			ratio := n * m.InETH(r.Sell) / (40_000 * m.InETH("USDC"))
			if err != nil || !(ratio > 1.0/24 && ratio < 24) || digits(r.Amount) != 1 || (r.Sell != "ETH" && r.Buy != "ETH") {
				t.Error(r, ratio)
			}
		}
	}
}

func TestThePlaceOfTheRealRequestChanges(t *testing.T) {
	places, m := map[int]bool{}, pools()
	for range 40 {
		_, at, _ := Make(want, 31, m)
		places[at] = true
	}
	if len(places) <= 5 {
		t.Error(places)
	}
}

func TestTheTextOfARequest(t *testing.T) {
	for amount, text := range map[string]string{"40,000": "40,000", "0.00001": "0.00001", "5000000000": "5,000,000,000", "2.5": "2.5"} {
		if s := (Request{"USDC", "ETH", amount}).String(); s != "Quote "+text+" USDC to ETH." {
			t.Error(s)
		}
	}
}

func TestABadRequestIsAnError(t *testing.T) {
	for _, amount := range []string{"0", "-1", "", "abc", "inf", "nan", "1e30"} {
		if _, _, err := Make(Request{"USDC", "ETH", amount}, 3, nil); err == nil {
			t.Error("no error for", amount)
		}
	}
	if _, _, err := Make(Request{"USDC", "USDC", "1"}, 3, nil); err == nil {
		t.Error("no error for the same token")
	}
}

func TestALargePoolComesMoreOften(t *testing.T) {
	m := pools()
	r := m.Reserves["USDC"]
	m.Reserves["USDC"] = mirror.Reserve{Token: new(big.Int).Mul(r.Token, big.NewInt(100)), ETH: new(big.Int).Mul(r.ETH, big.NewInt(100))}
	all, usdc := 0.0, 0.0
	for range 40 {
		group, _, _ := Make(Request{"UNI", "ETH", "41234.5"}, 31, m)
		for _, r := range group {
			all++
			if r.Sell == "USDC" || r.Buy == "USDC" {
				usdc++
			}
		}
	}
	if share := usdc / all; share < 0.45 || share > 0.63 { // 10 of 18, less the real request
		t.Error(share)
	}
}

func TestDecoysCopyRecentSwaps(t *testing.T) {
	m, hits, all := pools(), 0, 0
	recent := []Request{{Sell: "PEPE", Buy: "ETH"}, {Sell: "ETH", Buy: "ETH"}, {Sell: "NOPE", Buy: "ETH"}, {Sell: "PEPE", Buy: "UNI"}}
	for range 40 {
		group, _, _ := Make(Request{"UNI", "ETH", "41234.5"}, 31, m, recent...)
		for _, r := range group {
			all++
			if r.Sell == "PEPE" && r.Buy == "ETH" {
				hits++
			}
		}
	}
	if x := float64(hits) / float64(all); x < 0.75 || x > 0.9 {
		t.Error(x)
	}
}
