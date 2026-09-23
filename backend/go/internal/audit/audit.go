// Package audit registra eventos críticos em trilha append-only.
package audit

import (
	"context"
	"encoding/json"

	"github.com/jackc/pgx/v5/pgxpool"
)

type Event struct {
	Type       string         `json:"event_type"`
	ActorID    *string        `json:"actor_id,omitempty"`
	TerminalID *string        `json:"terminal_id,omitempty"`
	DrawID     *string        `json:"draw_id,omitempty"`
	TicketID   *string        `json:"ticket_id,omitempty"`
	Payload    map[string]any `json:"payload"`
	IP         string         `json:"ip"`
	UserAgent  string         `json:"user_agent"`
}

type Logger struct{ pool *pgxpool.Pool }

func NewLogger(pool *pgxpool.Pool) *Logger { return &Logger{pool: pool} }

// Write insere o evento. Registros de auditoria não podem ser alterados nem
// removidos: o banco recusa UPDATE e DELETE por trigger.
func (l *Logger) Write(ctx context.Context, e Event) error {
	payload, err := json.Marshal(e.Payload)
	if err != nil {
		return err
	}
	_, err = l.pool.Exec(ctx,
		`insert into audit_logs
		 (event_type, actor_id, terminal_id, draw_id, ticket_id, payload, ip, user_agent)
		 values ($1,$2,$3,$4,$5,$6::jsonb,$7,$8)`,
		e.Type, e.ActorID, e.TerminalID, e.DrawID, e.TicketID, string(payload), e.IP, e.UserAgent,
	)
	return err
}
