// Package rng fornece geração de números aleatórios criptograficamente segura
// para sorteios auditáveis. math/rand nunca deve ser usado neste domínio.
package rng

import (
	"crypto/rand"
	"encoding/binary"
	"errors"
)

// ErrInvalidBound é retornado quando o limite superior não é positivo.
var ErrInvalidBound = errors.New("rng: bound deve ser maior que zero")

// IntN retorna um inteiro uniformemente distribuído em [0, n) usando
// rejection sampling para eliminar viés de módulo.
func IntN(n int) (int, error) {
	if n <= 0 {
		return 0, ErrInvalidBound
	}
	limit := ^uint64(0) - (^uint64(0) % uint64(n)) - 1
	buf := make([]byte, 8)
	for {
		if _, err := rand.Read(buf); err != nil {
			return 0, err
		}
		v := binary.BigEndian.Uint64(buf)
		if v <= limit {
			return int(v % uint64(n)), nil
		}
	}
}

// UniqueInts sorteia `count` valores distintos no intervalo [min, max].
func UniqueInts(min, max, count int) ([]int, error) {
	span := max - min + 1
	if span < count || count <= 0 {
		return nil, ErrInvalidBound
	}
	seen := make(map[int]struct{}, count)
	out := make([]int, 0, count)
	for len(out) < count {
		v, err := IntN(span)
		if err != nil {
			return nil, err
		}
		v += min
		if _, dup := seen[v]; dup {
			continue
		}
		seen[v] = struct{}{}
		out = append(out, v)
	}
	return out, nil
}
