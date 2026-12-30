# Banco de dados — Duque Loterias

> Auditoria em 2026-12-30 (HEAD `5bc6a44`). Migrations `0000`–`0003`
> versionadas; `0004` e `0005` corretivas criadas e **não aplicadas**. Nenhum
> `.env` foi lido e nenhum banco remoto foi acessado neste escopo:
> afirmações sobre o remoto vêm dos tipos gerados e das rotas.

## Fontes e divergência (o problema central)

| Fonte                                | O que mostra                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `drizzle/migrations/0000`–`0003`     | 10 tabelas, enums, RPCs de emissão/sorteio, seed demo, bootstrap de admin.                                                                                                                                                                                                                                                              |
| `src/integrations/supabase/types.ts` | As 10 tabelas **mais** `banca_cambistas`, colunas extras em `tickets` (`cambista_id`, `commission_amount`, `net_amount`, `dados_aposta`, `prize_won`) e RPC `create_ticket_v2` — prova de drift remoto fora do versionamento.                                                                                                           |
| `src/routes/*`                       | Além disso: `banca_audit_logs`, `terminal_commissions`, `banca_daily_ledger`, `recolhes`, `linhas`, `force_save_result` e colunas como `terminals.linha_id/cambista_atual/max_cash_limit/serial_number/activation_key/model_name/hardware_status`, `lottery_types.state_uf`, `tickets.cambista_usuario`, `banca_cambistas.terminal_id`. |
| `drizzle/schema.ts` + snapshots      | Vazios. Drizzle não modela o schema; `drizzle-kit check` passa porque não há o que comparar. Journal/snapshot da `0004` seguem o mesmo padrão vazio — registrar a migration, **não** descrever o schema.                                                                                                                                |

Conclusão: antes de aplicar qualquer coisa em produção, inventariar o
remoto (tabelas, colunas, policies, grants, funções com
`pg_get_functiondef`, triggers, cron, usuários/papéis) e reconciliar.
A `0004` foi escrita guardada (`IF EXISTS/IF NOT EXISTS`, avisos) para
não abortar por drift, mas aviso no log exige leitura humana.

## Objetos versionados (0000–0001)

Tabelas: `profiles`, `user_roles`, `retailers`, `terminals`,
`terminal_heartbeats`, `lottery_types`, `draws`, `tickets`,
`audit_logs`, `system_settings`.
Enums: `app_role`, `draw_status`, `terminal_status`, `ticket_status`.
Funções: `touch_updated_at`, `has_role`, `is_admin`, `is_staff`,
`handle_new_user` (bootstrap, removida na 0004), `protect_published_result`,
`block_ticket_mutation` (só DELETE), `block_audit_mutation`,
`sha256_hex`, `secure_rand_int`, `validate_bet`, `create_ticket`,
`verify_ticket`, `lock_draw`, `execute_draw`, `terminal_heartbeat`,
`set_printer_sdk`, `set_terminal_status`, `create_draw`,
`auto_close_draws`.

Observações da auditoria:

- `tickets` era "append-only" só para DELETE; UPDATE era livre
  (a `0004` protege os campos de emissão).
- Hash do bilhete usa timestamp `now()` não persistido: não
  reproduzível a partir da linha gravada.
- `execute_draw` tradicional não checa `legally_authorized` (quem
  checa é `validate_bet` na emissão) e a fórmula de grupo a partir da
  dezena precisa de validação contra a regra oficial da modalidade.
- `0002` é seed de desenvolvimento dentro da cadeia de migrations.
- `0003` só troca o papel padrão do bootstrap; o trigger vem de `0000`.

## O que a 0004 cria/ajusta (aditiva, sem destruir dados)

Derivável com segurança do código/tipos, portanto criado se faltar:
`recolhes`, `linhas` (com tipo/valor de comissão conforme a rota),
`terminal_commissions` (unicidade por terminal conforme o upsert),
`banca_cambistas` (forma dos tipos + `terminal_id` + `senha_hash`),
colunas faltantes em `terminals` (exceto `activation_key`),
`lottery_types.state_uf` e `tickets` (colunas dos tipos/rotas, todas
nullable, sem default financeiro), FKs/índices guardados, unicidade
`lower(usuario)` de cambista se não houver duplicados,
`is_auditor_or_admin`, `verify_cambista_login` e trigger de hash.

**Não** criado por não ser derivável sem inventar regra financeira/
operacional (lacunas documentadas, não schema inventado):

| Lacuna                         | Por que não derivável                                                                                                                                                                                                                      | Decisão necessária                                                                                                                                           |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `banca_daily_ledger`           | Colunas de leitura existem na rota, mas escritor, chave de unicidade, semântica de snapshot/hash e regra de congelamento são desconhecidos.                                                                                                | Desenhar fechamento diário (quem fecha, quando, idempotência, estorno) antes de criar. Se já existir no remoto, a 0004 só força RLS + leitura admin/auditor. |
| `banca_audit_logs`             | Duplica `audit_logs` com outro formato (`details`, `operator_user`, `terminal_code`, `new_values`); escritores desconhecidos.                                                                                                              | Consolidar numa trilha só ou mapear escritores; não criar segunda trilha por chute.                                                                          |
| `force_save_result`            | Semântica é "forçar": estados aceitos, apuração de prêmios e auditoria desconhecidos.                                                                                                                                                      | Auditar corpo remoto; substituir por publicação com máquina de estados. 0004 revoga EXECUTE de `authenticated`.                                              |
| Corpo de `create_ticket_v2`    | Calcula (presumivelmente) comissão/líquido/prêmio e aceita `cambista_usuario` do cliente; argumentos da rota (`amount`, `bet_data`, ...) divergem dos tipos (`_amount`, `_bet_data`, ...), então ou há overload remoto ou a chamada falha. | Ler `pg_get_functiondef`, versionar o corpo corrigido em migration própria com checagem de cambista/sessão e regra de comissão aprovada.                     |
| Semântica de `commission_rate` | % ou fração, teto e arredondamento não constam do código.                                                                                                                                                                                  | Regra de negócio escrita + testes antes de qualquer cálculo.                                                                                                 |
| `terminals.activation_key`     | Chave em texto puro é desenho inseguro.                                                                                                                                                                                                    | Provisionamento com hash/rotação por terminal.                                                                                                               |
| Status `CREATED` de concurso   | Não existe no enum; rota filtra por ele.                                                                                                                                                                                                   | Corrigir rota ou ampliar enum com máquina de estados.                                                                                                        |

## Matriz de acesso após a 0004

`anon`: nada (sem SELECT, sem EXECUTE). `service_role`: bypass da
plataforma, só servidor/operador. Dono das funções `SECURITY DEFINER`:
policy explícita por tabela (necessária com `FORCE RLS`; não é acesso
via PostgREST).

| Tabela                                                          | SELECT                           | INSERT/UPDATE/DELETE direto                                               |
| --------------------------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------- |
| `profiles`                                                      | próprio, admin, auditor          | próprio (update), admin                                                   |
| `user_roles`                                                    | próprio, admin, auditor          | só admin único (`SUPER_ADMIN` da allowlist); guard bloqueia segundo admin |
| `sole_admin_allowlist` (0005)                                   | ninguém via API                  | só `set_sole_admin_email` (service_role/SQL ou admin único atual)         |
| `retailers`, `terminals`, `lottery_types`, `draws`              | staff                            | admin (exceto `draws`: só RPC)                                            |
| `terminal_heartbeats`, `audit_logs`                             | admin, auditor                   | ninguém (só RPC/definer)                                                  |
| `tickets`                                                       | admin, auditor, operador dono    | ninguém (só RPC/definer)                                                  |
| `system_settings`, `terminal_commissions`, `recolhes`, `linhas` | admin, auditor                   | admin                                                                     |
| `banca_cambistas`                                               | admin, auditor (colunas seguras) | admin; `senha_texto` só escrita p/ hash, nunca leitura                    |
| Outra tabela real existente                                     | admin, auditor                   | ninguém até revisar                                                       |

Funções executáveis por `authenticated`: helpers de papel,
`create_ticket`, `create_ticket_v2` (até auditoria do corpo),
`lock_draw`, `execute_draw`, `terminal_heartbeat`, `set_printer_sdk`,
`set_terminal_status`, `create_draw`, `auto_close_draws` (admin por
dentro), `verify_ticket` (staff por dentro), `verify_cambista_login`.
Internas e `force_save_result`: sem EXECUTE para `authenticated`.

## Como aplicar (quando autorizado)

1. Inventário do remoto + backup lógico com restore testado
   (`BACKUP.md`). Confirmar que existe admin ou acesso `service_role`.
2. Aplicar em homologação idêntica; ler **todos** os `WARNING/NOTICE`
   (tabelas fora da matriz, FK/índice não criado, função revogada,
   pgcrypto ausente).
3. Rodar as verificações abaixo com usuários de cada papel e `anon`.
4. Só então produção, em janela combinada, com plano de retorno
   (`DISASTER_RECOVERY.md`). Migration é aditiva; retorno é restaurar
   backup ou reverter grants/policies manualmente — não há "down"
   automático.
5. Regenerar tipos Supabase e reconciliar rotas quebradas
   intencionalmente (ver `SECURITY.md`).

Não aplicar `0002` (seed) em produção. Se a cadeia já foi aplicada lá,
remover dados demo é operação separada, com inventário e aprovação.

## Verificações pós-0004 (exemplos)

```sql
-- RLS forçada em tudo?
SELECT relname, relrowsecurity, relforcerowsecurity
FROM pg_class
WHERE relnamespace = 'public'::regnamespace AND relkind = 'r'
ORDER BY relname;

-- anon ainda tem algo?
SELECT table_name, privilege_type FROM information_schema.role_table_grants
WHERE table_schema = 'public' AND grantee IN ('anon','PUBLIC');
SELECT routine_name FROM information_schema.role_routine_grants
WHERE routine_schema = 'public' AND grantee IN ('anon','PUBLIC');

-- bootstrap removido?
SELECT tgname FROM pg_trigger WHERE tgname = 'on_auth_user_created';
SELECT proname FROM pg_proc WHERE proname = 'handle_new_user';

-- senha_texto ilegível e hash preenchido?
SELECT count(*) FILTER (WHERE senha_hash IS NULL) AS sem_hash,
       count(*) FILTER (WHERE senha_texto IS NOT NULL) AS texto_puro_restante
FROM public.banca_cambistas;
```

Testes de papel (via API, não só SQL): `anon` negado em `draws` e
`verify_ticket`; usuário sem papel negado; `AUDITOR` lê e não escreve;
`OPERATOR` emite via RPC e lê só os próprios bilhetes; só o e-mail da
allowlist confirmado é `ADMIN`/`SUPER_ADMIN`; outro e-mail com linha
admin antiga é negado; `INSERT`/`DELETE` manual de papel admin fora da
rotação falha. Registrar evidências.

## Administrador único configurável (0005, não aplicada)

`sole_admin_allowlist` é singleton e nasce vazia (fail-closed).
Desenvolvimento define a conta de suporte pelo seed
`drizzle/seeds/dev_admin_allowlist.sql` (nunca em produção); produção
define o e-mail próprio do cliente com `set_sole_admin_email(...)` via
service_role/SQL controlado ou pelo admin único atual, alinhando
`SOLE_ADMIN_EMAIL` (Go) e `VITE_SOLE_ADMIN_EMAIL` (web). A 0005 revoga
papéis admin fora da allowlist, vincula a conta configurada quando ela
existe/é criada/confirmada e bloqueia segundo admin. Procedimento
completo em `SECURITY.md`. Aplicar 0004+0005 e configurar a allowlist
na mesma janela, após inventário e backup com restore testado.

## Convenções futuras

- Migration nova = arquivo numerado + journal; nunca editar migration
  já aplicada; correção é migration nova.
- Reconstruir `drizzle/schema.ts` a partir do inventário reconciliado
  para snapshots voltarem a significar algo (fase do `ROADMAP.md`).
- Toda tabela: RLS forçada + policy mínima + comentário. Toda função
  definer: `search_path` fixo, checagem de papel, revoke de PUBLIC.
- Seed separado de migration estrutural, só para desenvolvimento.
