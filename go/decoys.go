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
func Make(real Request, n int, m *mirror.Mirror) ([]Request, int, error) {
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
	sells, worth := []string{real.Sell}, 0.0
	if m != nil {
		worth = size * m.InETH(real.Sell)
	}
	if worth > 0 {
		sells = all
	}
	keep, group, seen := digits(real.Amount), []Request{clean}, map[Request]bool{clean: true}
	for tries := 0; len(group) <= n && tries < n*200; tries++ {
		sell, buy := sells[random(len(sells))], all[random(len(all))]
		if sell == buy {
			continue
		}
		same := size // the size with the same value
		if worth > 0 {
			same = worth / m.InETH(sell)
		}
		near := same * math.Pow(4, float64(random(2001))/1000-1)
		near, _ = strconv.ParseFloat(strconv.FormatFloat(near, 'e', max(1, keep-random(2))-1, 64), 64)
		r := Request{sell, buy, text(near)}
		// The rounding can move it out of 1/4 to 4 times the value.
		if near < max(same/4, 1e-6) || near > min(same*4, 1e20) || seen[r] {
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
