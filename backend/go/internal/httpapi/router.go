// Package httpapi define rotas, middlewares e handlers HTTP.
package httpapi

import (
	"context"
	"encoding/json"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"

	"github.com/sorteios-core/backend/internal/health"
	"github.com/sorteios-core/backend/internal/repository"
)

type Server struct {
	repo   *repository.Repository
	health *health.Registry
}

func NewServer(repo *repository.Repository, reg *health.Registry) *Server {
	return &Server{repo: repo, health: reg}
}

func (s *Server) Router(timeout time.Duration) http.Handler {
	r := chi.NewRouter()
	r.Use(middleware.RequestID, middleware.RealIP, middleware.Recoverer)
	r.Use(middleware.Timeout(timeout))
	r.Use(securityHeaders)

	r.Get("/healthz", s.handleHealth)

	r.Route("/v1", func(v1 chi.Router) {
		v1.Use(s.requireAuth)
		v1.Post("/tickets", s.handleCreateTicket)
		v1.Post("/draws/{id}/lock", s.handleLockDraw)
		v1.Post("/draws/{id}/execute", s.handleExecuteDraw)
		v1.Post("/terminals/{id}/heartbeat", s.handleHeartbeat)
	})

	return r
}

func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("Cache-Control", "no-store")
		next.ServeHTTP(w, r)
	})
}

type ctxKey string

const ctxSubject ctxKey = "subject"

// requireAuth valida o bearer token emitido pelo provedor de identidade.
// A verificação de assinatura via JWKS é o ponto de integração obrigatório
// antes do uso em produção; sem token válido a requisição é recusada.
func (s *Server) requireAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		token := bearer(r)
		if token == "" {
			writeErr(w, http.StatusUnauthorized, "credenciais ausentes")
			return
		}
		subject, err := verifyToken(r.Context(), token)
		if err != nil {
			writeErr(w, http.StatusUnauthorized, "credenciais inválidas")
			return
		}
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), ctxSubject, subject)))
	})
}

func bearer(r *http.Request) string {
	h := r.Header.Get("Authorization")
	if len(h) > 7 && h[:7] == "Bearer " {
		return h[7:]
	}
	return ""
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
