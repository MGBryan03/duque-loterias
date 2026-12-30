// Package config carrega a configuração do serviço a partir do ambiente.
//
// Segredos (DATABASE_URL, JWT_HMAC_SECRET) só existem no servidor, via
// variável de ambiente do processo — nunca em código, cliente ou repositório.
// A configuração de autenticação é fail closed: sem fonte de chave JWT o
// serviço não sobe, em vez de aceitar tokens sem verificação.
package config

import (
	"errors"
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"
)

type Config struct {
	Env            string
	HTTPAddr       string
	DatabaseURL    string
	RequestTimeout time.Duration

	// Autenticação JWT: exatamente uma fonte de chave.
	JWKSURL       string
	JWTHMACSecret string
	JWTIssuer     string
	JWTAudience   string
	JWTLeeway     time.Duration
	JWKSCacheTTL  time.Duration

	// SoleAdminEmail é o único e-mail administrador deste ambiente
	// (allowlist configurável; dev/teste e produção têm valores próprios).
	SoleAdminEmail string
}

func Load() (Config, error) {
	cfg := Config{
		Env:            def(os.Getenv("APP_ENV"), "development"),
		HTTPAddr:       def(os.Getenv("HTTP_ADDR"), ":8080"),
		DatabaseURL:    os.Getenv("DATABASE_URL"),
		RequestTimeout: 15 * time.Second,
		JWKSURL:        strings.TrimSpace(os.Getenv("JWT_JWKS_URL")),
		JWTHMACSecret:  os.Getenv("JWT_HMAC_SECRET"),
		JWTIssuer:      strings.TrimSpace(os.Getenv("JWT_ISSUER")),
		JWTAudience:    strings.TrimSpace(os.Getenv("JWT_AUDIENCE")),
		JWTLeeway:      30 * time.Second,
		JWKSCacheTTL:   5 * time.Minute,
		SoleAdminEmail: strings.ToLower(strings.TrimSpace(os.Getenv("SOLE_ADMIN_EMAIL"))),
	}
	// JWT_SECRET é o nome usado por alguns provedores (ex.: Supabase legado).
	if cfg.JWTHMACSecret == "" {
		cfg.JWTHMACSecret = os.Getenv("JWT_SECRET")
	}

	if err := secondsEnv("REQUEST_TIMEOUT_SECONDS", 1, 120, &cfg.RequestTimeout); err != nil {
		return cfg, err
	}
	if err := secondsEnv("JWT_LEEWAY_SECONDS", 0, 300, &cfg.JWTLeeway); err != nil {
		return cfg, err
	}
	if err := secondsEnv("JWT_JWKS_CACHE_SECONDS", 30, 86400, &cfg.JWKSCacheTTL); err != nil {
		return cfg, err
	}

	if cfg.DatabaseURL == "" {
		return cfg, errors.New("config: DATABASE_URL é obrigatório")
	}
	hasJWKS := cfg.JWKSURL != ""
	hasSecret := cfg.JWTHMACSecret != ""
	if hasJWKS == hasSecret {
		return cfg, errors.New("config: configure exatamente um de JWT_JWKS_URL ou JWT_HMAC_SECRET (fail closed)")
	}
	if hasSecret && len(cfg.JWTHMACSecret) < 32 {
		return cfg, errors.New("config: JWT_HMAC_SECRET deve ter ao menos 32 caracteres")
	}
	if !validEmail(cfg.SoleAdminEmail) {
		return cfg, errors.New("config: SOLE_ADMIN_EMAIL obrigatório e válido (único administrador do ambiente)")
	}
	if strings.ContainsAny(cfg.JWTIssuer, " \t") || strings.ContainsAny(cfg.JWTAudience, " \t") {
		return cfg, errors.New("config: JWT_ISSUER/JWT_AUDIENCE não podem conter espaços")
	}
	return cfg, nil
}

func secondsEnv(name string, min, max int, dst *time.Duration) error {
	v := strings.TrimSpace(os.Getenv(name))
	if v == "" {
		return nil
	}
	n, err := strconv.Atoi(v)
	if err != nil || n < min || n > max {
		return fmt.Errorf("config: %s deve ser inteiro entre %d e %d", name, min, max)
	}
	*dst = time.Duration(n) * time.Second
	return nil
}

func def(v, fallback string) string {
	if v == "" {
		return fallback
	}
	return v
}

func validEmail(email string) bool {
	if email == "" || strings.ContainsAny(email, " \t\r\n") {
		return false
	}
	local, domain, ok := strings.Cut(email, "@")
	return ok && local != "" && strings.Contains(domain, ".") &&
		!strings.HasPrefix(domain, ".") && !strings.HasSuffix(domain, ".") &&
		!strings.Contains(domain, "@")
}
