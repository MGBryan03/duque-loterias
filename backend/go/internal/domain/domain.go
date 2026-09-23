// Package domain define os tipos centrais da plataforma de sorteios.
package domain

import "time"

type TerminalStatus string

const (
	TerminalOnline   TerminalStatus = "ONLINE"
	TerminalOffline  TerminalStatus = "OFFLINE"
	TerminalDegraded TerminalStatus = "DEGRADED"
	TerminalBlocked  TerminalStatus = "BLOCKED"
)

type DrawStatus string

const (
	DrawOpen      DrawStatus = "OPEN"
	DrawClosing   DrawStatus = "CLOSING"
	DrawClosed    DrawStatus = "CLOSED"
	DrawDrawing   DrawStatus = "DRAWING"
	DrawDrawn     DrawStatus = "DRAWN"
	DrawCancelled DrawStatus = "CANCELLED"
)

type TicketStatus string

const (
	TicketIssued    TicketStatus = "ISSUED"
	TicketCancelled TicketStatus = "CANCELLED"
	TicketWinner    TicketStatus = "WINNER"
	TicketLoser     TicketStatus = "LOSER"
)

type Terminal struct {
	ID            string         `json:"id"`
	RetailerID    string         `json:"retailer_id"`
	Code          string         `json:"code"`
	Name          string         `json:"name"`
	Status        TerminalStatus `json:"status"`
	SDKCode       string         `json:"sdk_code"`
	PrinterStatus string         `json:"printer_status"`
	LastSeenAt    *time.Time     `json:"last_seen_at,omitempty"`
	LatencyMS     *int           `json:"latency_ms,omitempty"`
}

type LotteryType struct {
	ID                string         `json:"id"`
	Code              string         `json:"code"`
	Name              string         `json:"name"`
	Engine            string         `json:"engine"`
	Config            map[string]any `json:"config"`
	MinAmount         float64        `json:"min_amount"`
	MaxAmount         float64        `json:"max_amount"`
	Active            bool           `json:"active"`
	LegallyAuthorized bool           `json:"legally_authorized"`
}

type Draw struct {
	ID            string     `json:"id"`
	LotteryTypeID string     `json:"lottery_type_id"`
	Code          string     `json:"code"`
	StartAt       time.Time  `json:"start_at"`
	CloseAt       time.Time  `json:"close_at"`
	DrawAt        time.Time  `json:"draw_at"`
	Status        DrawStatus `json:"status"`
	Result        any        `json:"result,omitempty"`
	ResultHash    *string    `json:"result_hash,omitempty"`
	TicketsHash   *string    `json:"tickets_hash,omitempty"`
}

type Ticket struct {
	ID               string       `json:"id"`
	DrawID           string       `json:"draw_id"`
	TerminalID       *string      `json:"terminal_id,omitempty"`
	TicketNumber     string       `json:"ticket_number"`
	VerificationCode string       `json:"verification_code"`
	ClientRequestID  string       `json:"client_request_id"`
	Amount           float64      `json:"amount"`
	BetData          any          `json:"bet_data"`
	SecurityHash     string       `json:"security_hash"`
	Status           TicketStatus `json:"status"`
	IssuedAt         time.Time    `json:"issued_at"`
}
