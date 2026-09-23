// Package health expõe verificações de dependências externas com fallback seguro.
package health

import (
	"context"
	"time"
)

type Checker interface {
	Name() string
	Check(ctx context.Context) error
}

type Result struct {
	Name    string `json:"name"`
	Healthy bool   `json:"healthy"`
	Error   string `json:"error,omitempty"`
	TookMS  int64  `json:"took_ms"`
}

type Registry struct{ checkers []Checker }

func NewRegistry(checkers ...Checker) *Registry { return &Registry{checkers: checkers} }

func (r *Registry) Run(ctx context.Context) (bool, []Result) {
	allHealthy := true
	results := make([]Result, 0, len(r.checkers))
	for _, c := range r.checkers {
		start := time.Now()
		cctx, cancel := context.WithTimeout(ctx, 3*time.Second)
		err := c.Check(cctx)
		cancel()
		res := Result{Name: c.Name(), Healthy: err == nil, TookMS: time.Since(start).Milliseconds()}
		if err != nil {
			allHealthy = false
			res.Error = err.Error()
		}
		results = append(results, res)
	}
	return allHealthy, results
}

type FuncChecker struct {
	Label string
	Fn    func(ctx context.Context) error
}

func (f FuncChecker) Name() string                      { return f.Label }
func (f FuncChecker) Check(ctx context.Context) error   { return f.Fn(ctx) }
