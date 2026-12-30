# Changelog — Duque Loterias

Formato inspirado em Keep a Changelog. Datas em America/Sao_Paulo.
Só entra o que foi feito e conferido; intenção fica no `ROADMAP.md`.

## Não lançado

### Adicionado

- Migration corretiva aditiva `0005_sole_admin_allowlist`
  (**não aplicada** em remoto/produção): administrador único
  configurável por ambiente (`sole_admin_allowlist` singleton
  fail-closed, `set_sole_admin_email`, guard contra segundo admin,
  vínculo automático da conta allowlist, revogação de admins fora da
  allowlist). Desenvolvimento usa a conta de suporte via seed
  `drizzle/seeds/dev_admin_allowlist.sql`; produção define o e-mail
  próprio do cliente. Web (`VITE_SOLE_ADMIN_EMAIL`) e backend Go
  (`SOLE_ADMIN_EMAIL`, obrigatório) refletem a mesma regra. Sem senha
  em código/seed/documento.
- Migration corretiva aditiva `0004_security_rls_hardening`
  (**não aplicada** em remoto/produção): revoga `anon`/`PUBLIC`,
  remove bootstrap do primeiro admin, força RLS com policies mínimas
  admin/auditor, protege `senha_texto` com hash bcrypt +
  `verify_cambista_login`, cria apenas objetos deriváveis
  (`recolhes`, `linhas`, `terminal_commissions`, `banca_cambistas`,
  colunas faltantes) e documenta lacunas sem inventar schema
  financeiro. Journal atualizado; snapshot segue o padrão vazio
  existente (schema Drizzle continua não modelado).
- Documentação em `docs/`: arquitetura, segurança, banco, testes,
  backup, recuperação de desastre, conformidade, suporte,
  contribuição e roadmap de 25 fases com bloqueios honestos.

### Segurança (pendente de aplicação)

- Achados registrados em `docs/SECURITY.md`: bootstrap de admin,
  senha de cambista em texto puro (rotacionar todas), leitura `anon`
  de concursos/verificação, EXECUTE público de funções, objetos
  remotos não versionados (`create_ticket_v2`, `force_save_result`).

## Histórico anterior (reconstruído das migrations)

### 0003 — Bootstrap do primeiro admin

- `handle_new_user` passa a dar `SUPER_ADMIN` ao primeiro usuário e
  `USER` aos demais. (Removido pela 0004.)

### 0002 — Seed de desenvolvimento

- Revendedores/terminais demo e modalidades MEGA, QUINA10 e
  tradicional configurável. Não aplicar em produção.

### 0001 — Motor de sorteio e validação

- Hash SHA-256, CSPRNG com rejection sampling, `validate_bet`,
  `create_ticket` transacional/idempotente, `verify_ticket` pública,
  `lock_draw`/`execute_draw`, heartbeat e configuração de terminal.

### 0000 — Plataforma central

- Enums, `profiles`, `user_roles` e helpers de papel, revendedores,
  terminais/heartbeats, modalidades, concursos, bilhetes, auditoria
  append-only e `system_settings`, com RLS inicial e bootstrap que
  promovia o primeiro usuário e dava `OPERATOR` aos demais.
