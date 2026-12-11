// Package decoys hides one real price request in a group of fake requests with a similar value.
package decoys

import (
	"crypto/rand"
	"errors"
	"math"
	"math/big"
	"slices"
	"strconv"
	"strings"

	mirror "github.com/nullask/nullask-mirror/go"
)

// Request is one price request.
type Request struct{ Sell, Buy, Amount string }

// String gives the request as one sentence: "Quote 40,000 USDC to ETH."
func (r Request) String() string {
	whole, part, dot := strings.Cut(strings.ReplaceAll(r.Amount, ",", ""), ".")
	for i := len(whole) - 3; i > 0; i -= 3 {
		whole = whole[:i] + "," + whole[i:]
	}
	if dot {
		whole += "." + part
	}
	return "Quote " + whole + " " + r.Sell + " to " + r.Buy + "."
}

func random(n int) int {
	x, err := rand.Int(rand.Reader, big.NewInt(int64(n)))
	if err != nil {
		panic(err) // the system has no secure random numbers
	}
	return int(x.Int64())
}

// digits gives the number of digits, without the zeros at the two ends.
func digits(s string) int {
	s = strings.Map(func(r rune) rune {
		if r < '0' || r > '9' {
			return -1
		}
		return r
	}, s)
	return max(1, len(strings.Trim(s, "0")))
}

// Make hides a request in a group with n decoys. It gives the group and the place of the real request.
// A nil mirror makes each decoy sell the same token.
// Nothing in the group points to the real request: not its size, not its number of digits, and not a pair with ETH.
// A pair with a large pool comes more often, as in real traffic.
// recent is a list of swaps that other people made. With it, 4 of 5 decoys copy the pair of one of them.
func Make(real Request, n int, m *mirror.Mirror, recent ...Request) ([]Request, int, error) {
	size, err := strconv.ParseFloat(strings.ReplaceAll(real.Amount, ",", ""), 64)
	if err != nil || !(size >= 1e-6 && size <= 1e20) {
		return nil, 0, errors.New("enter a size that is more than 0, for example 40,000")
	}
	if real.Sell == real.Buy {
		return nil, 0, errors.New("select two different tokens")
	}
	text := func(x float64) string { return strconv.FormatFloat(x, 'f', -1, 64) }
	clean := Request{real.Sell, real.Buy, text(size)}

	all := []string{}
	for _, t := range mirror.Tokens {
		all = append(all, t.Symbol)
	}
	worth := 0.0
	if m != nil {
		worth = size * m.InETH(real.Sell)
	}
	// The square root of the pool size is near the real share of a token. Each pool has ETH on one side.
	share, half := make([]float64, len(all)), 0.0
	if worth > 0 {
		for i, s := range all {
			if r, ok := m.Reserves[s]; ok {
				x, _ := new(big.Float).SetInt(r.ETH).Float64()
				share[i] = math.Sqrt(x)
				half += share[i]
			}
		}
		share[slices.Index(all, "ETH")] = half
	}
	popular := func() string {
		x, i := float64(random(1<<32))/(1<<32)*2*half, 0
		for x -= share[0]; x >= 0 && i < len(all)-1; x -= share[i] {
			i++
		}
		return all[i]
	}
	hasETH := worth > 0 && (real.Sell == "ETH" || real.Buy == "ETH")
	known := []Request{}
	for _, r := range recent {
		token := r.Sell
		if token == "ETH" {
			token = r.Buy
		}
		i := slices.Index(all, token)
		if hasETH && token != "ETH" && i >= 0 && share[i] > 0 && (r.Sell == "ETH" || r.Buy == "ETH") {
			known = append(known, r)
		}
	}
	factor := func() float64 { return math.Pow(4, float64(random(2001))/1000-1) }
	middle := 1 / factor() // a random middle, so the real size is not the middle of the group
	keep, group, seen := digits(clean.Amount), []Request{clean}, map[Request]bool{clean: true}
	for tries := 0; len(group) <= n && tries < n*200; tries++ {
		sell, buy := real.Sell, all[random(len(all))]
		if worth > 0 {
			sell, buy = popular(), popular()
			if len(known) > 0 && random(5) > 0 {
				r := known[random(len(known))]
				sell, buy = r.Sell, r.Buy
			}
		}
		if sell == buy || (hasETH && sell != "ETH" && buy != "ETH") {
			continue
		}
		same := size // the size with the same value
		if worth > 0 {
			same = worth / m.InETH(sell)
		}
		near, _ := strconv.ParseFloat(strconv.FormatFloat(same*middle*factor(), 'e', keep-1, 64), 64)
		r := Request{sell, buy, text(near)}
		if near < 1e-6 || near > 1e20 || digits(r.Amount) != keep || seen[r] {
			continue
		}
		seen[r] = true
		group = append(group, r)
	}
	for i := len(group) - 1; i > 0; i-- {
		j := random(i + 1)
		group[i], group[j] = group[j], group[i]
	}
	return group, slices.Index(group, clean), nil
}
