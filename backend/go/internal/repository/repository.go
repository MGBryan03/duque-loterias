// Package repository concentra o acesso a Postgres. As operações críticas são
// delegadas a funções SQL security definer, mantendo o banco como autoridade.
package repository

import (
	"context"
	"encoding/json"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/MGBryan03/duque-loterias/backend/go/internal/domain"
)

type Repository struct {
	pool *pgxpool.Pool
}

func New(ctx context.Context, dsn string) (*Repository, error) {
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		return nil, err
	}
	if err := pool.Ping(ctx); err != nil {
		return nil, err
	}
	return &Repository{pool: pool}, nil
}

func (r *Repository) Close() { r.pool.Close() }

func (r *Repository) Ping(ctx context.Context) error { return r.pool.Ping(ctx) }

// CreateTicket delega a emissão para a função transacional do banco, que
// aplica idempotência, trava do concurso, validação da aposta e auditoria.
func (r *Repository) CreateTicket(
	ctx context.Context,
	drawID, terminalID string,
	bet any,
	amount float64,
	clientRequestID string,
) (domain.Ticket, error) {
	betJSON, err := json.Marshal(bet)
	if err != nil {
		return domain.Ticket{}, err
	}

	var raw []byte
	err = r.pool.QueryRow(ctx,
		`select to_jsonb(t) from create_ticket($1,$2,$3::jsonb,$4,$5) t`,
		drawID, terminalID, string(betJSON), amount, clientRequestID,
	).Scan(&raw)
	if err != nil {
		return domain.Ticket{}, err
	}

	var ticket domain.Ticket
	if err := json.Unmarshal(raw, &ticket); err != nil {
		return domain.Ticket{}, err
	}
	return ticket, nil
}

func (r *Repository) LockDraw(ctx context.Context, drawID string) error {
	_, err := r.pool.Exec(ctx, `select lock_draw($1)`, drawID)
	return err
}

func (r *Repository) ExecuteDraw(ctx context.Context, drawID string) error {
	_, err := r.pool.Exec(ctx, `select execute_draw($1)`, drawID)
	return err
}

func (r *Repository) Heartbeat(
	ctx context.Context,
	terminalID string,
	latencyMS int,
	printerStatus, appVersion string,
) error {
	_, err := r.pool.Exec(ctx,
		`select terminal_heartbeat($1,$2,$3,$4)`,
		terminalID, latencyMS, printerStatus, appVersion,
	)
	return err
}
