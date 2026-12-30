// Package health expõe verificações de dependências externas.
//
// O resultado é público (endpoint /healthz sem autenticação), portanto nunca
// carrega a mensagem de erro original: erros de driver podem conter host,
// usuário ou trechos da string de conexão. O detalhe fica nos logs do
// servidor; aqui só sai "check_failed".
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
	if r == nil {
		return false, []Result{{Name: "registry", Healthy: false, Error: "check_failed"}}
	}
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
			res.Error = "check_failed"
		}
		results = append(results, res)
	}
	return allHealthy, results
}

type FuncChecker struct {
	Label string
	Fn    func(ctx context.Context) error
}

func (f FuncChecker) Name() string                    { return f.Label }
func (f FuncChecker) Check(ctx context.Context) error { return f.Fn(ctx) }
