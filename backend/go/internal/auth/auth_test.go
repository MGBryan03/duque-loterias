package auth

import (
	"context"
	"crypto"
	"crypto/hmac"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"math/big"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

var testSecret = []byte("segredo-de-teste-com-mais-de-32-bytes!!")
var testNow = time.Unix(1_800_000_000, 0).UTC()

func b64(raw []byte) string { return base64.RawURLEncoding.EncodeToString(raw) }

func signHS(t *testing.T, secret []byte, header, payload map[string]any) string {
	t.Helper()
	h, _ := json.Marshal(header)
	p, _ := json.Marshal(payload)
	input := b64(h) + "." + b64(p)
	mac := hmac.New(sha256.New, secret)
	mac.Write([]byte(input))
	return input + "." + b64(mac.Sum(nil))
}

func basePayload() map[string]any {
	return map[string]any{
		"sub": "user-1",
		"iss": "https://idp.example/auth/v1",
		"aud": "authenticated",
		"exp": testNow.Add(time.Hour).Unix(),
		"iat": testNow.Add(-time.Minute).Unix(),
	}
}

func hsVerifier(t *testing.T) *Verifier {
	t.Helper()
	v, err := NewVerifier(Config{
		HMACSecret:     testSecret,
		SoleAdminEmail: "suporte@duqueloterias.com",
		Issuer:         "https://idp.example/auth/v1",
		Audience:       "authenticated",
		Leeway:         30 * time.Second,
		Now:            func() time.Time { return testNow },
	})
	if err != nil {
		t.Fatal(err)
	}
	return v
}

func TestVerifyHSValidOperator(t *testing.T) {
	p := basePayload()
	p["app_metadata"] = map[string]any{"roles": []string{"OPERATOR"}, "terminal_ids": []string{"term-1"}}
	token := signHS(t, testSecret, map[string]any{"alg": "HS256", "typ": "JWT"}, p)

	claims, err := hsVerifier(t).Verify(context.Background(), token)
	if err != nil {
		t.Fatal(err)
	}
	if claims.Subject != "user-1" || !claims.HasScope(ScopeTicketsCreate) {
		t.Fatalf("claims inesperadas: %+v", claims)
	}
	if claims.HasScope(ScopeDrawsExecute) {
		t.Fatal("OPERATOR não pode executar concurso")
	}
	if !claims.AllowsTerminal("term-1") || claims.AllowsTerminal("term-2") {
		t.Fatal("vínculo de terminal não respeitado")
	}
}

func TestVerifyRejectsForgedAndTampered(t *testing.T) {
	v := hsVerifier(t)
	p := basePayload()
	p["roles"] = []string{"SUPER_ADMIN"}

	// Assinado com outro segredo (o antigo verifyToken aceitaria qualquer
	// string com dois pontos).
	forged := signHS(t, []byte("outro-segredo-com-mais-de-32-bytes!!!"),
		map[string]any{"alg": "HS256", "typ": "JWT"}, p)
	if _, err := v.Verify(context.Background(), forged); err == nil {
		t.Fatal("token forjado aceito")
	}

	// Payload adulterado depois de assinar.
	good := signHS(t, testSecret, map[string]any{"alg": "HS256", "typ": "JWT"}, basePayload())
	parts := strings.Split(good, ".")
	evil, _ := json.Marshal(p)
	tampered := parts[0] + "." + b64(evil) + "." + parts[2]
	if _, err := v.Verify(context.Background(), tampered); err == nil {
		t.Fatal("token adulterado aceito")
	}

	// alg none e lixo no formato antigo.
	none := b64([]byte(`{"alg":"none"}`)) + "." + b64(evil) + "." + b64([]byte("x"))
	if _, err := v.Verify(context.Background(), none); err == nil {
		t.Fatal("alg none aceito")
	}
	if _, err := v.Verify(context.Background(), "aaaaaaaa.bbbbbbbb.cccccccc"); err == nil {
		t.Fatal("token lixo aceito")
	}
}

func TestVerifyRejectsExpiredWrongIssAud(t *testing.T) {
	v := hsVerifier(t)
	cases := map[string]func(map[string]any){
		"expirado":      func(p map[string]any) { p["exp"] = testNow.Add(-time.Hour).Unix() },
		"sem exp":       func(p map[string]any) { delete(p, "exp") },
		"sem sub":       func(p map[string]any) { delete(p, "sub") },
		"iss errado":    func(p map[string]any) { p["iss"] = "https://outro.example" },
		"aud errada":    func(p map[string]any) { p["aud"] = "outro-app" },
		"nbf futuro":    func(p map[string]any) { p["nbf"] = testNow.Add(time.Hour).Unix() },
		"iat no futuro": func(p map[string]any) { p["iat"] = testNow.Add(time.Hour).Unix() },
	}
	for name, mutate := range cases {
		p := basePayload()
		mutate(p)
		token := signHS(t, testSecret, map[string]any{"alg": "HS256", "typ": "JWT"}, p)
		if _, err := v.Verify(context.Background(), token); err == nil {
			t.Fatalf("%s: token aceito indevidamente", name)
		}
	}
}

func TestUserMetadataNuncaConcedePapel(t *testing.T) {
	p := basePayload()
	p["role"] = "authenticated" // papel do provedor, não da aplicação
	p["user_metadata"] = map[string]any{"roles": []string{"SUPER_ADMIN"}, "terminal_ids": []string{"term-1"}}
	token := signHS(t, testSecret, map[string]any{"alg": "HS256", "typ": "JWT"}, p)

	claims, err := hsVerifier(t).Verify(context.Background(), token)
	if err != nil {
		t.Fatal(err)
	}
	if len(claims.Roles) != 0 || len(claims.Scopes) != 0 || claims.AllowsTerminal("term-1") {
		t.Fatalf("user_metadata concedeu acesso: %+v", claims)
	}
}

func TestScopeAdministrativoExplicitoForaDaAllowlistRemovido(t *testing.T) {
	p := basePayload()
	p["email"] = "operador@empresa.com"
	p["scope"] = "draws:lock tickets:create"
	p["terminal_id"] = "term-9"
	token := signHS(t, testSecret, map[string]any{"alg": "HS256", "typ": "JWT"}, p)

	claims, err := hsVerifier(t).Verify(context.Background(), token)
	if err != nil {
		t.Fatal(err)
	}
	if claims.HasScope(ScopeDrawsLock) || claims.HasScope(ScopeDrawsExecute) {
		t.Fatalf("escopo administrativo fora da allowlist: %+v", claims.Scopes)
	}
	if !claims.HasScope(ScopeTicketsCreate) {
		t.Fatalf("escopo operacional deveria permanecer: %+v", claims.Scopes)
	}
}

func TestSoleAdminEmailTemTodasFuncoesEOutroAdminNao(t *testing.T) {
	// Conta da allowlist do ambiente: todas as funções, mesmo sem claim de papel.
	p := basePayload()
	p["email"] = " Suporte@DuqueLoterias.com "
	token := signHS(t, testSecret, map[string]any{"alg": "HS256", "typ": "JWT"}, p)
	claims, err := hsVerifier(t).Verify(context.Background(), token)
	if err != nil {
		t.Fatal(err)
	}
	if !claims.IsAdmin() || !claims.HasRole(RoleSuperAdmin, RoleAdmin) ||
		!claims.HasScope(ScopeDrawsLock) || !claims.HasScope(ScopeDrawsExecute) ||
		!claims.AllowsTerminal("qualquer") {
		t.Fatalf("admin único sem todas as funções: %+v", claims)
	}

	// Outro e-mail com claim SUPER_ADMIN assinada: admin removido.
	p = basePayload()
	p["email"] = "outro@empresa.com"
	p["roles"] = []string{"SUPER_ADMIN", "OPERATOR"}
	token = signHS(t, testSecret, map[string]any{"alg": "HS256", "typ": "JWT"}, p)
	claims, err = hsVerifier(t).Verify(context.Background(), token)
	if err != nil {
		t.Fatal(err)
	}
	if claims.IsAdmin() || claims.HasScope(ScopeDrawsExecute) || !claims.HasRole(RoleOperator) {
		t.Fatalf("outro e-mail manteve admin: %+v", claims)
	}

	// E-mail da allowlist explicitamente não verificado: sem admin.
	p = basePayload()
	p["email"] = "suporte@duqueloterias.com"
	p["email_verified"] = false
	token = signHS(t, testSecret, map[string]any{"alg": "HS256", "typ": "JWT"}, p)
	claims, err = hsVerifier(t).Verify(context.Background(), token)
	if err != nil {
		t.Fatal(err)
	}
	if claims.IsAdmin() {
		t.Fatalf("e-mail não verificado virou admin: %+v", claims)
	}
}

func TestNewVerifierFailClosed(t *testing.T) {
	if _, err := NewVerifier(Config{}); err == nil {
		t.Fatal("sem fonte de chave deveria falhar")
	}
	if _, err := NewVerifier(Config{JWKSURL: "https://idp.example/jwks", HMACSecret: testSecret, SoleAdminEmail: "suporte@duqueloterias.com"}); err == nil {
		t.Fatal("duas fontes de chave deveria falhar")
	}
	if _, err := NewVerifier(Config{HMACSecret: []byte("curto"), SoleAdminEmail: "suporte@duqueloterias.com"}); err == nil {
		t.Fatal("segredo curto deveria falhar")
	}
	if _, err := NewVerifier(Config{JWKSURL: "http://idp.example/jwks", SoleAdminEmail: "suporte@duqueloterias.com"}); err == nil {
		t.Fatal("JWKS http fora de localhost deveria falhar")
	}
	if _, err := NewVerifier(Config{HMACSecret: testSecret}); err == nil {
		t.Fatal("sem SOLE_ADMIN_EMAIL deveria falhar")
	}
	if _, err := NewVerifier(Config{HMACSecret: testSecret, SoleAdminEmail: "invalido"}); err == nil {
		t.Fatal("SOLE_ADMIN_EMAIL inválido deveria falhar")
	}
}

func signRS(t *testing.T, key *rsa.PrivateKey, kid string, payload map[string]any) string {
	t.Helper()
	h, _ := json.Marshal(map[string]any{"alg": "RS256", "typ": "JWT", "kid": kid})
	p, _ := json.Marshal(payload)
	input := b64(h) + "." + b64(p)
	sum := sha256.Sum256([]byte(input))
	sig, err := rsa.SignPKCS1v15(rand.Reader, key, crypto.SHA256, sum[:])
	if err != nil {
		t.Fatal(err)
	}
	return input + "." + b64(sig)
}

func jwksServer(t *testing.T, keys map[string]*rsa.PrivateKey) *httptest.Server {
	t.Helper()
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var list []map[string]any
		for kid, key := range keys {
			pub := key.Public().(*rsa.PublicKey)
			list = append(list, map[string]any{
				"kty": "RSA", "use": "sig", "kid": kid, "alg": "RS256",
				"n": b64(pub.N.Bytes()),
				"e": b64(big.NewInt(int64(pub.E)).Bytes()),
			})
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"keys": list})
	}))
}

func TestVerifyJWKSRSA(t *testing.T) {
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	srv := jwksServer(t, map[string]*rsa.PrivateKey{"key-1": key})
	defer srv.Close()

	v, err := NewVerifier(Config{
		SoleAdminEmail: "suporte@duqueloterias.com",
		JWKSURL:        srv.URL, // http em 127.0.0.1: permitido p/ teste/dev
		Issuer:         "https://idp.example/auth/v1",
		Audience:       "authenticated",
		JWKSMinRefresh: time.Millisecond,
		Now:            func() time.Time { return testNow },
	})
	if err != nil {
		t.Fatal(err)
	}

	p := basePayload()
	p["email"] = "suporte@duqueloterias.com"
	p["roles"] = []string{"ADMIN"}
	token := signRS(t, key, "key-1", p)
	claims, err := v.Verify(context.Background(), token)
	if err != nil {
		t.Fatal(err)
	}
	if !claims.HasScope(ScopeDrawsExecute) || !claims.AllowsTerminal("qualquer") {
		t.Fatalf("ADMIN deveria ter escopo total: %+v", claims)
	}

	// kid desconhecido e token HS256 (confusão de algoritmo) são recusados.
	if _, err := v.Verify(context.Background(), signRS(t, key, "key-x", p)); err == nil {
		t.Fatal("kid desconhecido aceito")
	}
	hs := signHS(t, testSecret, map[string]any{"alg": "HS256", "typ": "JWT"}, p)
	if _, err := v.Verify(context.Background(), hs); err == nil {
		t.Fatal("HS256 aceito com JWKS")
	}
}

func TestVerifyJWKSIndisponivelFailClosed(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusInternalServerError)
		fmt.Fprint(w, "erro interno com segredo-que-nao-pode-vazar")
	}))
	defer srv.Close()

	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	v, err := NewVerifier(Config{JWKSURL: srv.URL, SoleAdminEmail: "suporte@duqueloterias.com", Now: func() time.Time { return testNow }})
	if err != nil {
		t.Fatal(err)
	}
	token := signRS(t, key, "key-1", basePayload())
	if _, err := v.Verify(context.Background(), token); err == nil {
		t.Fatal("JWKS fora do ar deveria recusar o token")
	} else if strings.Contains(err.Error(), "segredo-que-nao-pode-vazar") {
		t.Fatalf("erro vazou corpo do JWKS: %v", err)
	}
}
