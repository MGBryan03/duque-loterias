// Package config carrega a configuração do serviço a partir do ambiente,
// aplicando padrões seguros quando a variável não está definida.
package config

import (
	"errors"
	"os"
	"strconv"
	"time"
)

type Config struct {
	Env            string
	HTTPAddr       string
	DatabaseURL    string
	JWKSURL        string
	RequestTimeout time.Duration
}

func Load() (Config, error) {
	cfg := Config{
		Env:            def(os.Getenv("APP_ENV"), "development"),
		HTTPAddr:       def(os.Getenv("HTTP_ADDR"), ":8080"),
		DatabaseURL:    os.Getenv("DATABASE_URL"),
		JWKSURL:        os.Getenv("JWT_JWKS_URL"),
		RequestTimeout: 15 * time.Second,
	}
	if v := os.Getenv("REQUEST_TIMEOUT_SECONDS"); v != "" {
		if n, err := strconv.Atoi(v); err == nil && n > 0 {
			cfg.RequestTimeout = time.Duration(n) * time.Second
		}
	}
	if cfg.DatabaseURL == "" {
		return cfg, errors.New("config: DATABASE_URL é obrigatório")
	}
	return cfg, nil
}

func def(v, fallback string) string {
	if v == "" {
		return fallback
	}
	return v
}
