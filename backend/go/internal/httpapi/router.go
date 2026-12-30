// Package httpapi define rotas, middlewares e handlers HTTP.
package httpapi

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"

	"github.com/MGBryan03/duque-loterias/backend/go/internal/auth"
	"github.com/MGBryan03/duque-loterias/backend/go/internal/health"
	"github.com/MGBryan03/duque-loterias/backend/go/internal/repository"
)

type Server struct {
	repo     *repository.Repository
	health   *health.Registry
	verifier *auth.Verifier
}

// NewServer monta o servidor. verifier nil é erro de configuração: as rotas
// autenticadas respondem 503 (fail closed), nunca liberam sem verificação.
func NewServer(repo *repository.Repository, reg *health.Registry, verifier *auth.Verifier) *Server {
	return &Server{repo: repo, health: reg, verifier: verifier}
}

func (s *Server) Router(timeout time.Duration) http.Handler {
	r := chi.NewRouter()
	r.Use(middleware.RequestID, middleware.RealIP, middleware.Recoverer)
	r.Use(middleware.Timeout(timeout))
	r.Use(securityHeaders)

	r.Get("/healthz", s.handleHealth)

	r.Route("/v1", func(v1 chi.Router) {
		v1.Use(s.requireAuth)
		// Cada handler sensível exige seu escopo (papel ou claim de escopo).
		// Fechar/executar concurso é operação administrativa: OPERATOR,
		// RETAILER, AUDITOR e USER recebem 403.
		v1.With(s.requireScope(auth.ScopeTicketsCreate)).
			Post("/tickets", s.handleCreateTicket)
		v1.With(s.requireScope(auth.ScopeDrawsLock)).
			Post("/draws/{id}/lock", s.handleLockDraw)
		v1.With(s.requireScope(auth.ScopeDrawsExecute)).
			Post("/draws/{id}/execute", s.handleExecuteDraw)
		v1.With(s.requireScope(auth.ScopeTerminalsHeartbeat)).
			Post("/terminals/{id}/heartbeat", s.handleHeartbeat)
	})

	return r
}

func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Cache-Control", "no-store")
		next.ServeHTTP(w, r)
	})
}

type ctxKey string

const ctxClaims ctxKey = "claims"

func claimsFrom(r *http.Request) (auth.Claims, bool) {
	claims, ok := r.Context().Value(ctxClaims).(auth.Claims)
	return claims, ok
}

// requireAuth valida assinatura e claims do JWT (JWKS ou HMAC de servidor,
// exp/nbf/iat e iss/aud quando configurados). Sem token válido, 401.
func (s *Server) requireAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if s.verifier == nil {
			writeErr(w, http.StatusServiceUnavailable, "autenticação não configurada")
			return
		}
		token := bearer(r)
		if token == "" {
			w.Header().Set("WWW-Authenticate", "Bearer")
			writeErr(w, http.StatusUnauthorized, "credenciais ausentes")
			return
		}
		claims, err := s.verifier.Verify(r.Context(), token)
		if err != nil {
			w.Header().Set("WWW-Authenticate", "Bearer")
			writeErr(w, http.StatusUnauthorized, "credenciais inválidas")
			return
		}
		ctx := context.WithValue(r.Context(), ctxClaims, claims)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// requireScope autoriza por escopo derivado do papel ou de claim explícita.
func (s *Server) requireScope(scope string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			claims, ok := claimsFrom(r)
			if !ok {
				writeErr(w, http.StatusUnauthorized, "credenciais ausentes")
				return
			}
			if !claims.HasScope(scope) {
				writeErr(w, http.StatusForbidden, "acesso negado")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func bearer(r *http.Request) string {
	h := strings.TrimSpace(r.Header.Get("Authorization"))
	const prefix = "bearer "
	if len(h) <= len(prefix) || !strings.EqualFold(h[:len(prefix)], prefix) {
		return ""
	}
	token := strings.TrimSpace(h[len(prefix):])
	if token == "" || strings.ContainsAny(token, " \t") {
		return ""
	}
	return token
}

func (s *Server) handleHealth(w http.ResponseWriter, r *http.Request) {
	ok, results := s.health.Run(r.Context())
	status := http.StatusOK
	if !ok {
		status = http.StatusServiceUnavailable
	}
	writeJSON(w, status, map[string]any{"healthy": ok, "checks": results})
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

func writeErr(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}
