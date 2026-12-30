# Backend Go — Duque Loterias

Serviço de referência para a plataforma de sorteios. O banco PostgreSQL continua
sendo a autoridade transacional (funções `create_ticket`, `lock_draw`,
`execute_draw`); este serviço expõe a API HTTP, aplica autenticação, idempotência
e auditoria, e publica health checks.

## Estrutura

```
cmd/api/main.go             bootstrap do servidor
internal/config             carregamento de configuração por ambiente
internal/auth               validação JWT (JWKS/HMAC) e autorização por papel/escopo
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

## Autenticação e autorização (fail closed)

- JWT é validado de verdade: assinatura via JWKS (`JWT_JWKS_URL`, https) ou
  segredo HMAC de servidor (`JWT_HMAC_SECRET`, HS256/384/512), `exp`
  obrigatório, `nbf`/`iat` quando presentes e `iss`/`aud` quando
  `JWT_ISSUER`/`JWT_AUDIENCE` estão configurados. Sem exatamente uma fonte
  de chave o serviço não sobe; `alg=none` e confusão de algoritmo são
  recusados.
- Autorização por papel/escopo: `SUPER_ADMIN`/`ADMIN` têm todos os escopos;
  `OPERATOR`/`RETAILER` só `tickets:create` e `terminals:heartbeat`;
  `AUDITOR`/`USER` não escrevem. Fechar/executar concurso exige
  `draws:lock`/`draws:execute` (admin ou claim `scope` explícita).
- Papéis/escopos/vínculo de terminal só são lidos de claims assinadas de
  nível superior ou de `app_metadata`; `user_metadata` nunca concede acesso
  e `role=authenticated` sozinho não acessa nada. Operador/revenda precisam
  de `terminal_id`/`terminal_ids` nas claims e só atuam nesses terminais.
- `/healthz` é público e não expõe mensagem de erro interna (só
  `check_failed`); handlers também respondem erro genérico ao cliente.

## Execução

```bash
cp .env.example .env   # preencher só no servidor; .env fora do git
go test ./...
go run ./cmd/api
```
