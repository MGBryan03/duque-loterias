package httpapi

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/MGBryan03/duque-loterias/backend/go/internal/auth"
	"github.com/MGBryan03/duque-loterias/backend/go/internal/health"
)

var secret = []byte("segredo-de-teste-com-mais-de-32-bytes!!")

func token(t *testing.T, roles []string, terminalIDs []string) string {
	t.Helper()
	now := time.Now()
	// Só a conta da allowlist do ambiente exerce papel administrativo.
	email := "operador@empresa.com"
	for _, role := range roles {
		if role == "SUPER_ADMIN" || role == "ADMIN" {
			email = "suporte@duqueloterias.com"
		}
	}
	header, _ := json.Marshal(map[string]any{"alg": "HS256", "typ": "JWT"})
	payload, _ := json.Marshal(map[string]any{
		"sub":          "user-1",
		"exp":          now.Add(time.Hour).Unix(),
		"iat":          now.Add(-time.Minute).Unix(),
		"email":        email,
		"roles":        roles,
		"terminal_ids": terminalIDs,
	})
	input := base64.RawURLEncoding.EncodeToString(header) + "." +
		base64.RawURLEncoding.EncodeToString(payload)
	mac := hmac.New(sha256.New, secret)
	mac.Write([]byte(input))
	return input + "." + base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
}

// Servidor sem repositório: os testes exercitam só autenticação/autorização
// e health — requisições autorizadas que chegariam ao banco não são usadas.
func testHandler(t *testing.T) http.Handler {
	t.Helper()
	verifier, err := auth.NewVerifier(auth.Config{HMACSecret: secret, SoleAdminEmail: "suporte@duqueloterias.com"})
	if err != nil {
		t.Fatal(err)
	}
	reg := health.NewRegistry(health.FuncChecker{
		Label: "postgres",
		Fn:    func(ctx context.Context) error { return errors.New("postgres://u:SENHA@host-interno") },
	})
	return NewServer(nil, reg, verifier).Router(5 * time.Second)
}

func do(t *testing.T, h http.Handler, method, path, bearerToken, body string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	if bearerToken != "" {
		req.Header.Set("Authorization", "Bearer "+bearerToken)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestSemToken401EForjado401(t *testing.T) {
	h := testHandler(t)
	if rec := do(t, h, "POST", "/v1/draws/1/lock", "", ""); rec.Code != http.StatusUnauthorized {
		t.Fatalf("sem token: %d", rec.Code)
	}
	// Formato que o verifyToken antigo aceitava.
	if rec := do(t, h, "POST", "/v1/draws/1/lock", "aaaaaaaa.bbbbbbbb.cccccccc", ""); rec.Code != http.StatusUnauthorized {
		t.Fatalf("token forjado: %d", rec.Code)
	}
}

func TestOperadorNaoFechaNemExecutaConcurso(t *testing.T) {
	h := testHandler(t)
	op := token(t, []string{"OPERATOR"}, []string{"term-1"})
	for _, path := range []string{"/v1/draws/1/lock", "/v1/draws/1/execute"} {
		if rec := do(t, h, "POST", path, op, ""); rec.Code != http.StatusForbidden {
			t.Fatalf("OPERATOR em %s: %d, esperado 403", path, rec.Code)
		}
	}
}

func TestAuditorEUserSemEscrita(t *testing.T) {
	h := testHandler(t)
	for _, role := range []string{"AUDITOR", "USER"} {
		tok := token(t, []string{role}, []string{"term-1"})
		body := `{"draw_id":"d1","terminal_id":"term-1","amount":2.5,"bet_data":{},"client_request_id":"r1"}`
		if rec := do(t, h, "POST", "/v1/tickets", tok, body); rec.Code != http.StatusForbidden {
			t.Fatalf("%s emitindo bilhete: %d, esperado 403", role, rec.Code)
		}
		if rec := do(t, h, "POST", "/v1/terminals/term-1/heartbeat", tok, `{}`); rec.Code != http.StatusForbidden {
			t.Fatalf("%s heartbeat: %d, esperado 403", role, rec.Code)
		}
	}
}

func TestOperadorForaDoTerminalVinculado403(t *testing.T) {
	h := testHandler(t)
	op := token(t, []string{"OPERATOR"}, []string{"term-1"})
	body := `{"draw_id":"d1","terminal_id":"term-2","amount":2.5,"bet_data":{},"client_request_id":"r1"}`
	if rec := do(t, h, "POST", "/v1/tickets", op, body); rec.Code != http.StatusForbidden {
		t.Fatalf("bilhete em terminal alheio: %d, esperado 403", rec.Code)
	}
	if rec := do(t, h, "POST", "/v1/terminals/term-2/heartbeat", op, `{}`); rec.Code != http.StatusForbidden {
		t.Fatalf("heartbeat em terminal alheio: %d, esperado 403", rec.Code)
	}
	// Operador sem vínculo algum também é negado (fail closed).
	semVinculo := token(t, []string{"OPERATOR"}, nil)
	if rec := do(t, h, "POST", "/v1/terminals/term-1/heartbeat", semVinculo, `{}`); rec.Code != http.StatusForbidden {
		t.Fatalf("operador sem vínculo: %d, esperado 403", rec.Code)
	}
}

func TestHealthSemSegredo(t *testing.T) {
	h := testHandler(t)
	rec := do(t, h, "GET", "/healthz", "", "")
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("healthz: %d", rec.Code)
	}
	if strings.Contains(rec.Body.String(), "SENHA") || strings.Contains(rec.Body.String(), "host-interno") {
		t.Fatalf("healthz vazou detalhe interno: %s", rec.Body.String())
	}
}

func TestSemVerificador503FailClosed(t *testing.T) {
	h := NewServer(nil, health.NewRegistry(), nil).Router(5 * time.Second)
	tok := token(t, []string{"SUPER_ADMIN"}, nil)
	if rec := do(t, h, "POST", "/v1/draws/1/execute", tok, ""); rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("sem verificador: %d, esperado 503", rec.Code)
	}
}
