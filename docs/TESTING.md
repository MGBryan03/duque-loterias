# Testes — Duque Loterias

> Estado em 2026-12-30 (HEAD `5bc6a44`): cobertura mínima e sem CI
> versionada. Este documento separa o que existe do que é obrigatório
> antes de produção. Nenhum número de teste é afirmado sem execução.

## O que existe hoje

| Área | Arquivo | Observação |
|---|---|---|
| RNG Go | `backend/go/internal/rng/rng_test.go` | Único teste do backend de referência. |
| Impressora Flutter | `flutter_app/test/printer_test.dart` | Único teste do app de referência. |
| Web/banco | — | Sem testes automatizados versionados; `package.json` não tem script `test`. |
| CI | — | Nenhum workflow versionado no repositório auditado. |
| Migration 0004 | `drizzle/migrations/0004_security_rls_hardening.sql` | Validada por leitura e `drizzle-kit check` (journal/snapshots). **Não executada** contra Postgres/Supabase neste escopo (sem banco local e sem autorização para remoto): sintaxe e comportamento precisam de homologação. |

## Pirâmide obrigatória antes de produção

### 1. Banco (Postgres descartável, ex.: Supabase local/Docker)

- Subir cadeia `0000`–`0004` do zero **sem** `0002` em modo produção e
  com `0002` em modo dev; as duas devem terminar sem erro.
- Reaplicar a `0004` (idempotência) e aplicar sobre um banco com drift
  simulado (`banca_cambistas` pré-existente, tabela desconhecida,
  duplicado de `usuario`, órfão de FK) conferindo avisos.
- Matriz de papéis: para cada papel (`anon`, sem papel, `USER`,
  `OPERATOR`, `RETAILER`, `AUDITOR`, `ADMIN`, `SUPER_ADMIN`) testar
  SELECT/INSERT/UPDATE/DELETE por tabela e EXECUTE por função contra
  a matriz de `DATABASE.md`. Negado também é resultado esperado.
- Regras: idempotência de bilhete, concurso fechado/fora da janela,
  modalidade não autorizada, aposta inválida por engine, terminal
  bloqueado, lock→draw→imutabilidade, regressão de status, UPDATE de
  campo de emissão, DELETE de bilhete/auditoria.
- Cambista: backfill de hash, trigger hasheia e anula texto puro,
  `verify_cambista_login` aceita/recusa/bloqueado sem vazar qual foi.
- Concorrência: emissões simultâneas no mesmo concurso, lock durante
  emissão, mesmo `client_request_id` em paralelo (um bilhete só).
- RNG: distribuição e limites de `secure_rand_int` (incl. bound não
  potência de 2) e do sorteio completo; registrar método e semente de
  teste — nunca "passou no olho".

### 2. API/contrato

- Argumentos reais das RPCs chamados pelas rotas conferidos contra
  `pg_proc` (o caso `create_ticket_v2` sem `_` é o exemplo do risco).
- Tipos gerados regenerados e diff revisado a cada migration.
- Erros estáveis (`DRAW_CLOSED`, `FORBIDDEN`, ...) mapeados na UI sem
  vazar detalhe interno.

### 3. Web

- Unitários: validação de aposta, formatação de moeda/data, cálculo de
  fechamento (com regra de comissão aprovada), impressão 58/80mm.
- Integração/E2E: login real por papel, PDV emite e imprime, concurso
  cria/trava/sorteia, verificação, settings admin vs operador,
  recolhes/linhas, fechamento. Sem sessão mock.
- Acessibilidade e responsivo do PDV; operação só com teclado.

### 4. Hardware/POS

- Impressora real por `sdk_code` (Gertec, Sunmi, genérica): cupom
  completo, corte, QR legível, falta de papel, offline/online.
- Flutter/Android e Electron/Windows: instalação, atualização,
  assinatura, comportamento sem rede (venda nunca confirma offline).

### 5. Não funcionais

- Carga: pico de emissões antes do fechamento; latência de RPC e
  heartbeat de N terminais.
- Segurança: enumeração de código de verificação, força bruta de
  login cambista/admin, sessão expirada, token de outro papel.
- Backup/restore cronometrado (`BACKUP.md`) e simulação de desastre
  (`DISASTER_RECOVERY.md`) contam como teste, com evidência.

## Regras

- Teste que depende de produção não é teste: usar homologação com
  dados fictícios, nunca bilhete/cliente real.
- Correção de bug entra com teste que reproduz o bug.
- Resultado de sorteio, dinheiro e permissão exigem teste automatizado;
  "testei manualmente" não fecha fase (ver `ROADMAP.md`).
- CI deve rodar lint, typecheck, testes web/banco e `drizzle-kit check`
  a cada push; migration nova sem teste de papel não mergeia.
