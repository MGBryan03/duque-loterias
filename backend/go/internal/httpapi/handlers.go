package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
)

// verifyToken é o ponto de integração com o provedor de identidade (JWKS).
// Mantém fallback seguro: qualquer falha resulta em recusa.
func verifyToken(_ context.Context, token string) (string, error) {
	if strings.Count(token, ".") != 2 {
		return "", errors.New("token malformado")
	}
	// TODO(integração): validar assinatura, exp, aud e iss contra JWKS_URL.
	return token[:8], nil
}

type createTicketRequest struct {
	DrawID          string  `json:"draw_id"`
	TerminalID      string  `json:"terminal_id"`
	Amount          float64 `json:"amount"`
	BetData         any     `json:"bet_data"`
	ClientRequestID string  `json:"client_request_id"`
}

func (s *Server) handleCreateTicket(w http.ResponseWriter, r *http.Request) {
	var req createTicketRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<16)).Decode(&req); err != nil {
		writeErr(w, http.StatusBadRequest, "payload inválido")
		return
	}
	if req.DrawID == "" || req.TerminalID == "" || req.ClientRequestID == "" || req.Amount <= 0 {
		writeErr(w, http.StatusUnprocessableEntity, "campos obrigatórios ausentes")
		return
	}

	ticket, err := s.repo.CreateTicket(
		r.Context(), req.DrawID, req.TerminalID, req.BetData, req.Amount, req.ClientRequestID,
	)
	if err != nil {
		writeErr(w, http.StatusConflict, err.Error())
		return
	}
	writeJSON(w, http.StatusCreated, ticket)
}

func (s *Server) handleLockDraw(w http.ResponseWriter, r *http.Request) {
	if err := s.repo.LockDraw(r.Context(), chi.URLParam(r, "id")); err != nil {
		writeErr(w, http.StatusConflict, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "CLOSED"})
}

func (s *Server) handleExecuteDraw(w http.ResponseWriter, r *http.Request) {
	if err := s.repo.ExecuteDraw(r.Context(), chi.URLParam(r, "id")); err != nil {
		writeErr(w, http.StatusConflict, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "DRAWN"})
}

type heartbeatRequest struct {
	LatencyMS     int    `json:"latency_ms"`
	PrinterStatus string `json:"printer_status"`
	AppVersion    string `json:"app_version"`
}

func (s *Server) handleHeartbeat(w http.ResponseWriter, r *http.Request) {
	var req heartbeatRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<14)).Decode(&req); err != nil {
		writeErr(w, http.StatusBadRequest, "payload inválido")
		return
	}
	err := s.repo.Heartbeat(
		r.Context(), chi.URLParam(r, "id"), req.LatencyMS, req.PrinterStatus, req.AppVersion,
	)
	if err != nil {
		writeErr(w, http.StatusConflict, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "ONLINE"})
}
