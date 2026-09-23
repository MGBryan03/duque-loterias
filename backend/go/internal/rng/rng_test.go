package rng

import "testing"

func TestIntNRange(t *testing.T) {
	for i := 0; i < 500; i++ {
		v, err := IntN(60)
		if err != nil {
			t.Fatalf("erro inesperado: %v", err)
		}
		if v < 0 || v >= 60 {
			t.Fatalf("valor fora do intervalo: %d", v)
		}
	}
}

func TestIntNInvalidBound(t *testing.T) {
	if _, err := IntN(0); err == nil {
		t.Fatal("esperava erro para bound zero")
	}
}

func TestUniqueInts(t *testing.T) {
	out, err := UniqueInts(1, 60, 6)
	if err != nil {
		t.Fatalf("erro inesperado: %v", err)
	}
	if len(out) != 6 {
		t.Fatalf("esperava 6 dezenas, obteve %d", len(out))
	}
	seen := map[int]bool{}
	for _, v := range out {
		if seen[v] {
			t.Fatalf("dezena repetida: %d", v)
		}
		if v < 1 || v > 60 {
			t.Fatalf("dezena fora do intervalo: %d", v)
		}
		seen[v] = true
	}
}

func TestUniqueIntsImpossible(t *testing.T) {
	if _, err := UniqueInts(1, 5, 10); err == nil {
		t.Fatal("esperava erro quando count excede o intervalo")
	}
}
