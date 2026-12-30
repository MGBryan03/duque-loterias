package config

import "testing"

func TestLoadFailClosedSemChaveJWT(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://u:p@host:5432/db")
	t.Setenv("SOLE_ADMIN_EMAIL", "suporte@duqueloterias.com")
	t.Setenv("JWT_JWKS_URL", "")
	t.Setenv("JWT_HMAC_SECRET", "")
	t.Setenv("JWT_SECRET", "")
	if _, err := Load(); err == nil {
		t.Fatal("sem fonte de chave JWT deveria falhar")
	}
}

func TestLoadComJWKS(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://u:p@host:5432/db")
	t.Setenv("SOLE_ADMIN_EMAIL", "suporte@duqueloterias.com")
	t.Setenv("JWT_JWKS_URL", "https://idp.example/.well-known/jwks.json")
	t.Setenv("JWT_HMAC_SECRET", "")
	t.Setenv("JWT_SECRET", "")
	t.Setenv("JWT_ISSUER", "https://idp.example/auth/v1")
	t.Setenv("JWT_AUDIENCE", "authenticated")
	cfg, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if cfg.JWKSURL == "" || cfg.JWTIssuer == "" || cfg.JWTAudience != "authenticated" {
		t.Fatalf("config inesperada: %+v", cfg)
	}
}

func TestLoadRejeitaDuasFontesESegredoCurto(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://u:p@host:5432/db")
	t.Setenv("SOLE_ADMIN_EMAIL", "suporte@duqueloterias.com")
	t.Setenv("JWT_JWKS_URL", "https://idp.example/jwks")
	t.Setenv("JWT_HMAC_SECRET", "segredo-com-mais-de-32-caracteres-aqui")
	if _, err := Load(); err == nil {
		t.Fatal("duas fontes de chave deveria falhar")
	}

	t.Setenv("JWT_JWKS_URL", "")
	t.Setenv("JWT_HMAC_SECRET", "curto")
	if _, err := Load(); err == nil {
		t.Fatal("segredo curto deveria falhar")
	}
}

func TestLoadRejeitaNumeroInvalido(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://u:p@host:5432/db")
	t.Setenv("SOLE_ADMIN_EMAIL", "suporte@duqueloterias.com")
	t.Setenv("JWT_JWKS_URL", "https://idp.example/jwks")
	t.Setenv("JWT_HMAC_SECRET", "")
	t.Setenv("JWT_LEEWAY_SECONDS", "99999")
	if _, err := Load(); err == nil {
		t.Fatal("leeway absurdo deveria falhar")
	}
}

func TestLoadExigeSoleAdminEmailValido(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://u:p@host:5432/db")
	t.Setenv("JWT_JWKS_URL", "https://idp.example/jwks")
	t.Setenv("JWT_HMAC_SECRET", "")
	t.Setenv("JWT_SECRET", "")
	for _, email := range []string{"", "sem-arroba", "a@b", "a b@empresa.com"} {
		t.Setenv("SOLE_ADMIN_EMAIL", email)
		if _, err := Load(); err == nil {
			t.Fatalf("SOLE_ADMIN_EMAIL %q deveria falhar", email)
		}
	}
	// Produção define o e-mail do cliente; normaliza caixa/espaços.
	t.Setenv("SOLE_ADMIN_EMAIL", " Cliente@Empresa.com.br ")
	cfg, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if cfg.SoleAdminEmail != "cliente@empresa.com.br" {
		t.Fatalf("SoleAdminEmail não normalizado: %q", cfg.SoleAdminEmail)
	}
}
