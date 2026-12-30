package health

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"
)

func TestRunNaoVazaErroOriginal(t *testing.T) {
	reg := NewRegistry(FuncChecker{
		Label: "postgres",
		Fn: func(ctx context.Context) error {
			return errors.New("dial postgres://usuario:SENHA-SECRETA@host-interno:5432 falhou")
		},
	})
	ok, results := reg.Run(context.Background())
	if ok {
		t.Fatal("deveria estar unhealthy")
	}
	raw, _ := json.Marshal(results)
	if strings.Contains(string(raw), "SENHA-SECRETA") || strings.Contains(string(raw), "host-interno") {
		t.Fatalf("health vazou detalhe interno: %s", raw)
	}
	if results[0].Error != "check_failed" {
		t.Fatalf("erro genérico esperado, veio %q", results[0].Error)
	}
}

func TestRunSaudavelENil(t *testing.T) {
	reg := NewRegistry(FuncChecker{Label: "postgres", Fn: func(ctx context.Context) error { return nil }})
	if ok, _ := reg.Run(context.Background()); !ok {
		t.Fatal("deveria estar healthy")
	}
	var nilReg *Registry
	if ok, _ := nilReg.Run(context.Background()); ok {
		t.Fatal("registry nil deveria ser unhealthy (fail closed)")
	}
}
