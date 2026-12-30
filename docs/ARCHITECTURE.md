# Arquitetura — Duque Loterias

> Estado auditado em 2026-12-30 sobre o HEAD remoto `5bc6a44`.
> Este documento descreve o que existe no repositório, não o que o
> README promete. Divergências estão marcadas como **lacuna**.

## Visão geral

Plataforma de loteria/banca com PDV web, terminais POS, concursos,
bilhetes com hash de segurança, sorteio no banco e auditoria. O
PostgreSQL (Supabase) é a autoridade transacional: emissão de bilhete,
travamento e sorteio são funções PL/pgSQL `SECURITY DEFINER`
(`drizzle/migrations/0000`–`0001`), não código de aplicação.

```text
┌────────────────────┐   PostgREST/RPC    ┌──────────────────────────────┐
│ Web (TanStack      │ ─────────────────▶ │ Supabase (Postgres + Auth)   │
│ Start + React)     │   anon key + JWT   │  tabelas + RLS               │
│ src/routes/*       │                    │  create_ticket / lock_draw / │
└────────────────────┘                    │  execute_draw / verify_ticket│
┌────────────────────┐   HTTP (referência)└──────────────────────────────┘
│ Flutter POS        │ ────────────────▶ ┌──────────────────────────────┐
│ flutter_app/       │                    │ Backend Go (referência)      │
└────────────────────┘                    │ backend/go/ — não é o caminho │
┌────────────────────┐                    │ usado pela web hoje          │
│ Electron (main.cjs)│                    └──────────────────────────────┘
└────────────────────┘
```

## Componentes

| Componente | Onde | Estado honesto |
|---|---|---|
| Web admin/PDV | `src/` (TanStack Start, React 19, Tailwind 4, Radix) | Telas existem (dashboard, PDV, concursos, resultados, terminais, recolhes/linhas, fechamento, financeiro, auditoria, configurações, verificação). Várias consultam tabelas/RPCs que não estão nas migrations (ver `DATABASE.md`). |
| Banco | `drizzle/migrations/0000`–`0004`, Supabase | `0000`–`0003` versionadas; `0004` corretiva criada em 2026-12-30, **não aplicada** em remoto/produção. Remoto diverge das migrations (tipos gerados provam objetos fora do versionamento). |
| Schema Drizzle | `drizzle/schema.ts` | **Vazio** ("auto-generated and intentionally left blank"). Snapshots `meta/*_snapshot.json` também vazios: Drizzle não descreve o schema real; migrations são SQL manual. |
| Tipos Supabase | `src/integrations/supabase/types.ts` | Gerados de um remoto em algum momento + interfaces manuais no fim. Não incluem `recolhes`, `linhas`, `terminal_commissions`, `banca_daily_ledger`, `banca_audit_logs`; incluem `banca_cambistas`, colunas extras de `tickets` e `create_ticket_v2`, que não estão em `0000`–`0003`. |
| Backend Go | `backend/go/` (chi + pgx) | Serviço de referência (health, RNG com rejection sampling, auditoria). A web **não** passa por ele: fala direto com o Supabase. Não tratar como camada de segurança vigente. |
| Flutter POS | `flutter_app/` | App de referência com cliente HTTP e impressão (mock/genérica ESC-POS/MethodChannel). SDKs nativos Gertec/Sunmi não integrados. |
| Desktop | `main.cjs` (Electron) | Empacotamento Windows via electron-packager; sem assinatura de código registrada. |
| Impressão web | `src/lib/printers/` | Drivers/factory por `sdk_code` do terminal (`GERTEC10`, `SUNMI20`, `COMPROVANTE_PADRAO`, `NONE`). Validação em hardware real não registrada. |
| Origem Lovable | `AGENTS.md`, README | Projeto conectado ao Lovable; não reescrever histórico publicado. URL/chaves vêm de ambiente (`.env` não auditado neste escopo). |

## Fluxos principais (como o código faz hoje)

1. **Emissão**: PDV chama RPC `create_ticket_v2` (corpo só existe no
   remoto, fora do versionamento; argumentos da rota divergem dos tipos
   gerados). A função versionada é `create_ticket` (`0001`): valida
   staff, idempotência por `(draw_id, client_request_id)`, trava o
   concurso `FOR UPDATE`, valida aposta (`validate_bet`), gera número,
   código de verificação e hash SHA-256, grava bilhete + auditoria.
2. **Sorteio**: admin chama `lock_draw` (congela `tickets_hash`) e
   `execute_draw` (CSPRNG via pgcrypto com rejection sampling,
   `result_hash`, resultado imutável por trigger).
3. **Resultado manual**: tela de resultados chama `force_save_result`
   (não versionada; nome indica bypass da máquina de estados — risco,
   ver `SECURITY.md`). Concursos também são filtrados por status
   `CREATED`, que não existe no enum `draw_status`.
4. **Verificação**: `/verify` chama `verify_ticket` com o código do
   cupom/QR. Era pública para `anon`; a `0004` restringe a staff
   autenticado até existir token assinado + rate-limit.
5. **Cambista**: login no PDV comparava `banca_cambistas.senha_texto`
   em texto puro via PostgREST. A `0004` revoga a coluna e oferece
   `verify_cambista_login` (hash bcrypt); a tela precisa migrar.
6. **Fechamento/financeiro**: agregações no cliente sobre `tickets`
   (`commission_amount`, `net_amount`, `prize_won`) e leitura de
   `banca_daily_ledger` (não versionada, sem escritor conhecido).

## Decisões e invariantes

- Timestamps `timestamptz` em UTC; dinheiro `NUMERIC(14,2)` BRL.
- Bilhete append-only (DELETE bloqueado em `0000`; `0004` torna os
  campos de emissão imutáveis, permitindo apuração de status/prêmio).
- `audit_logs` append-only por trigger (UPDATE/DELETE bloqueados).
- Resultado `DRAWN` imutável por trigger (`0004` também bloqueia
  regressão de status).
- Modalidade tradicional exige `legally_authorized = true` em
  `validate_bet`; mas o seed `0002` marca MEGA/QUINA10 como autorizadas
  sem evidência e cria dados demo — **não aplicar seed em produção**.
- Papéis: `SUPER_ADMIN`, `ADMIN`, `OPERATOR`, `RETAILER`, `AUDITOR`,
  `USER` em `user_roles`; helpers `has_role/is_admin/is_staff` e, na
  `0004`, `is_auditor_or_admin`.

## Lacunas estruturais conhecidas

- Sem fonte única de schema: migrations SQL, tipos gerados e rotas
  contam três histórias diferentes (matriz em `DATABASE.md`).
- Sem CI versionada no repositório auditado, sem testes web/banco
  (só `backend/go/internal/rng/rng_test.go` e
  `flutter_app/test/printer_test.dart`).
- Sem rate-limit, fila, worker de fechamento agendado comprovado
  (`auto_close_draws` existe; quem chama não está versionado), nem
  observabilidade além de `audit_logs`.
- Autenticação web no HEAD auditado tinha sessão mock forçando admin
  no cliente (correção fora deste escopo); a segurança real depende de
  JWT + RLS, nunca do estado do cliente.
- Backup/restore, domínio/hosting de produção e autorização legal das
  modalidades não comprovados (ver `BACKUP.md`, `COMPLIANCE.md`).

## Documentos relacionados

`SECURITY.md` · `DATABASE.md` · `TESTING.md` · `BACKUP.md` ·
`DISASTER_RECOVERY.md` · `COMPLIANCE.md` · `SUPPORT.md` ·
`ROADMAP.md` (25 fases) · `CHANGELOG.md` · `CONTRIBUTING.md`
