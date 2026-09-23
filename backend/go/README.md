# Backend Go — Sorteios Core

Serviço de referência para a plataforma de sorteios. O banco PostgreSQL continua
sendo a autoridade transacional (funções `create_ticket`, `lock_draw`,
`execute_draw`); este serviço expõe a API HTTP, aplica autenticação, idempotência
e auditoria, e publica health checks.

## Estrutura

```
cmd/api/main.go             bootstrap do servidor
internal/config             carregamento de configuração por ambiente
internal/httpapi            rotas, middlewares, handlers
internal/domain             tipos de domínio (terminal, concurso, bilhete)
internal/repository         acesso a Postgres via pgx
internal/rng                gerador criptográfico com rejection sampling
internal/audit              trilha de auditoria append-only
internal/health             health checks de dependências
```

## Princípios

- Nenhuma modalidade regulada opera sem `legally_authorized = true`.
- Todo bilhete exige `client_request_id` (idempotência ponta a ponta).
- Resultado publicado é imutável; alterações são recusadas no banco.
- RNG usa `crypto/rand` com rejection sampling, nunca `math/rand`.

## Execução

```bash
cp .env.example .env
go mod tidy
go run ./cmd/api
```
