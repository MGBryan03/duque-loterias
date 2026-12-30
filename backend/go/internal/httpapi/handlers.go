package httpapi

import (
	"encoding/json"
	"log"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
)

// Os handlers não devolvem o erro interno do banco ao cliente (pode conter
// host, constraint ou detalhe de schema): a resposta é genérica e o detalhe
// vai para o log do servidor, junto do subject autenticado.

type createTicketRequest struct {
	DrawID          string  `json:"draw_id"`
	TerminalID      string  `json:"terminal_id"`
	Amount          float64 `json:"amount"`
	BetData         any     `json:"bet_data"`
	ClientRequestID string  `json:"client_request_id"`
}

func (s *Server) handleCreateTicket(w http.ResponseWriter, r *http.Request) {
	claims, _ := claimsFrom(r)
	var req createTicketRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<16)).Decode(&req); err != nil {
		writeErr(w, http.StatusBadRequest, "payload inválido")
		return
	}
	if req.DrawID == "" || req.TerminalID == "" || req.ClientRequestID == "" || req.Amount <= 0 ||
		len(req.DrawID) > 128 || len(req.TerminalID) > 128 || len(req.ClientRequestID) > 128 {
		writeErr(w, http.StatusUnprocessableEntity, "campos obrigatórios ausentes")
		return
	}
	// Vínculo de terminal: operador/revenda só emite no terminal das claims.
	if !claims.AllowsTerminal(req.TerminalID) {
		writeErr(w, http.StatusForbidden, "acesso negado")
		return
	}

	ticket, err := s.repo.CreateTicket(
		r.Context(), req.DrawID, req.TerminalID, req.BetData, req.Amount, req.ClientRequestID,
	)
	if err != nil {
		log.Printf("create_ticket recusado subject=%s terminal=%s: %v", claims.Subject, req.TerminalID, err)
		writeErr(w, http.StatusConflict, "operação recusada")
		return
	}
	writeJSON(w, http.StatusCreated, ticket)
}

func (s *Server) handleLockDraw(w http.ResponseWriter, r *http.Request) {
	claims, _ := claimsFrom(r)
	if err := s.repo.LockDraw(r.Context(), chi.URLParam(r, "id")); err != nil {
		log.Printf("lock_draw recusado subject=%s draw=%s: %v", claims.Subject, chi.URLParam(r, "id"), err)
		writeErr(w, http.StatusConflict, "operação recusada")
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "CLOSED"})
}

func (s *Server) handleExecuteDraw(w http.ResponseWriter, r *http.Request) {
	claims, _ := claimsFrom(r)
	if err := s.repo.ExecuteDraw(r.Context(), chi.URLParam(r, "id")); err != nil {
		log.Printf("execute_draw recusado subject=%s draw=%s: %v", claims.Subject, chi.URLParam(r, "id"), err)
		writeErr(w, http.StatusConflict, "operação recusada")
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "DRAWN"})
}

type heartbeatRequest struct {
	LatencyMS     int    `json:"latency_ms"`
	PrinterStatus string `json:"printer_status"`
	AppVersion    string `json:"app_version"`
}

var printerStatuses = map[string]bool{
	"ready": true, "outOfPaper": true, "overheated": true,
	"error": true, "unknown": true, "": true,
}

func (s *Server) handleHeartbeat(w http.ResponseWriter, r *http.Request) {
	claims, _ := claimsFrom(r)
	terminalID := chi.URLParam(r, "id")
	if !claims.AllowsTerminal(terminalID) {
		writeErr(w, http.StatusForbidden, "acesso negado")
		return
	}
	var req heartbeatRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<14)).Decode(&req); err != nil {
		writeErr(w, http.StatusBadRequest, "payload inválido")
		return
	}
	req.PrinterStatus = strings.TrimSpace(req.PrinterStatus)
	if req.LatencyMS < 0 || req.LatencyMS > 600000 ||
		!printerStatuses[req.PrinterStatus] || len(req.AppVersion) > 64 {
		writeErr(w, http.StatusUnprocessableEntity, "campos inválidos")
		return
	}
	err := s.repo.Heartbeat(
		r.Context(), terminalID, req.LatencyMS, req.PrinterStatus, req.AppVersion,
	)
	if err != nil {
		log.Printf("heartbeat recusado subject=%s terminal=%s: %v", claims.Subject, terminalID, err)
		writeErr(w, http.StatusConflict, "operação recusada")
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "ONLINE"})
}
