# Segurança — Duque Loterias

> Auditoria de banco/docs em 2026-12-30 (HEAD `5bc6a44`).
> A migration corretiva `drizzle/migrations/0004_security_rls_hardening.sql`
> foi **criada e não aplicada** em remoto/produção. Até ela ser aplicada
> e verificada, os riscos abaixo devem ser considerados **abertos**.

## Achados críticos (antes da 0004)

1. **Bootstrap de admin**: `handle_new_user` (`0000`, substituída em
   `0003`) promovia o primeiro cadastro a `SUPER_ADMIN` e dava papel
   automático aos demais (`OPERATOR` em `0000`, `USER` em `0003`), com
   corrida entre cadastros simultâneos. Quem se cadastrasse primeiro
   num banco vazio virava dono da plataforma.
2. **Senha de cambista em texto puro**: `banca_cambistas.senha_texto`
   era lida e comparada pelo cliente (`src/routes/pdv.tsx`,
   `settings.tsx` inclusive listava a coluna). Qualquer leitura ampla
   da tabela expunha todas as senhas. **Tratar todas as senhas atuais
   de cambista como expostas e rotacionar.**
3. **`anon` lia concursos e verificava bilhetes**: `draws` e
   `lottery_types` tinham `SELECT` para `anon` (draws sem filtro), e
   `verify_ticket` era executável por `anon` devolvendo valor, hash e
   resultado. Código de verificação tem 12 hex (48 bits) e não há
   rate-limit versionado: enumerável com esforço moderado.
4. **EXECUTE público por padrão**: nenhuma função de `0000`/`0001`
   revogou o `EXECUTE` de `PUBLIC`. `auto_close_draws` não tinha
   checagem de papel: `anon` podia fechar concursos. As demais se
   apoiavam só nas checagens internas.
5. **Objetos remotos não auditados**: `create_ticket_v2` (emissão real
   do PDV, com `cambista_usuario` vindo do cliente e sem prova de
   senha no RPC) e `force_save_result` (publicar resultado "forçando")
   existem fora do versionamento. Sem ler `pg_get_functiondef` no
   remoto, não é possível afirmar que checam papel, estado do concurso
   ou imutabilidade.
6. **Seed em migration**: `0002` insere revendedores/terminais demo e
   modalidades com `legally_authorized = true`. Aplicar a cadeia
   inteira em produção semeia dados fictícios e uma afirmação jurídica
   sem evidência.
7. **Cliente não é fronteira**: no HEAD auditado a web forçava sessão
   mock de admin no cliente. Mesmo corrigido, toda regra precisa estar
   em RLS/RPC; esconder botão não protege nada.

## O que a 0004 faz (quando aplicada)

- Remove trigger/função de bootstrap; cadastro novo não ganha papel
  nem profile. Papéis existentes **não** são revogados automaticamente.
- Revoga `anon`/`PUBLIC` de todas as tabelas, sequências, colunas e
  funções do schema `public`; `verify_ticket` passa a exigir staff
  autenticado; `auto_close_draws` exige admin (ou execução direta no
  banco/cron sem `uid`).
- Habilita e **força** RLS em todas as tabelas `public` existentes,
  com policies mínimas (matriz em `DATABASE.md`): auditor lê e nunca
  escreve; admin escreve configuração; bilhete/auditoria/concurso só
  via RPC; `user_roles` só `SUPER_ADMIN` altera. Tabelas reais fora da
  matriz conhecida ganham leitura admin/auditor e aviso no log.
- `senha_texto`: backfill bcrypt em `senha_hash` sem apagar o texto
  puro, trigger que hasheia e anula novas senhas, revogação total de
  leitura da coluna e RPC `verify_cambista_login` (retorno vazio
  genérico em falha, só `authenticated`).
- Imutabilidade: campos de emissão do bilhete e status/resultado de
  concurso `DRAWN` não podem ser alterados.
- `force_save_result` (se existir) perde `EXECUTE` de `authenticated`
  até o corpo ser auditado; funções internas (`validate_bet`,
  `sha256_hex`, `secure_rand_int`, triggers) idem.
- Default privileges: objetos futuros do papel da migration não nascem
  executáveis por `PUBLIC` nem legíveis por `anon`.

## Impacto na aplicação (quebras esperadas e intencionais)

| Fluxo | Antes | Depois da 0004 | Correção necessária |
|---|---|---|---|
| `/verify` público | `anon` consultava | Exige login staff | Token assinado no QR + endpoint com rate-limit, ou manter verificação só interna |
| Login cambista PDV | Comparava `senha_texto` | Coluna ilegível | Chamar `verify_cambista_login` com sessão autenticada real |
| Listar cambistas (settings) | Lia `senha_texto` | Coluna revogada | Remover coluna da tela; nunca exibir senha |
| Resultados públicos | `anon` lia `draws` | Só staff | View/RPC pública mínima de resultados publicados, se for requisito |
| Publicar resultado manual | `force_save_result` | Sem EXECUTE p/ authenticated | Auditar corpo; substituir por RPC com máquina de estados + auditoria |
| Telas financeiras p/ operador | Lia todos os bilhetes | Operador lê só os próprios | Telas de agregação são admin/auditor ou RPC agregadora |
| Novo cadastro | Ganhava papel | Sem papel/profile | Provisionamento administrativo (abaixo) |

## Provisionamento de usuários e primeiro admin

1. Criar usuário no Supabase Auth (painel ou Admin API com
   `service_role`, nunca no cliente).
2. Com SQL controlado ou `service_role`, inserir `profiles` e
   `user_roles` com o papel mínimo necessário.
3. `SUPER_ADMIN` só para o dono da plataforma; `ADMIN` para operação;
   `AUDITOR` para leitura; `OPERATOR`/`RETAILER` para PDV.
4. Registrar quem provisionou, quando e por quê (ticket/chamado).
5. Revisar papéis concedidos na era do bootstrap (`OPERATOR`
   automático de `0000`) e revogar o que não for intencional:

```sql
SELECT u.email, r.role, r.created_at
FROM public.user_roles r
LEFT JOIN auth.users u ON u.id = r.user_id
ORDER BY r.created_at;
```

## Regras permanentes

- `service_role` nunca vai para cliente, repositório ou chat; só
  servidor/operador. Chave publicável (`anon`) pressupõe RLS correta.
- Toda função nova: `SECURITY DEFINER` só com `search_path` fixo,
  checagem de papel interna, `REVOKE EXECUTE FROM PUBLIC, anon` e
  grant explícito. Toda tabela nova: RLS habilitada/forçada + policy
  mínima na mesma migration.
- Senha nunca em texto puro, log, auditoria ou tela. Hash bcrypt/argon2
  via provedor de auth sempre que possível; cambista é exceção legada
  em migração para conta real.
- Resultado de sorteio e bilhete são imutáveis; correção é novo evento
  auditado, nunca `UPDATE` silencioso nem RPC "force".
- Segredos (Supabase, Lovable, SDKs de impressora, assinatura) vivem
  no cofre/ambiente do provedor; rotação imediata se vazarem.
- Dados de cliente/bilhete não vão para seed, screenshot ou suporte
  sem mascaramento (ver `COMPLIANCE.md` e `SUPPORT.md`).

## Pendências de segurança (fora da 0004)

- [ ] Aplicar a 0004 em homologação, rodar verificações de
  `DATABASE.md`, só então produção com backup validado.
- [ ] Auditar no remoto: `create_ticket_v2`, `force_save_result`,
  policies/grants reais, usuários e papéis, extensões e cron.
- [ ] Rotacionar senhas de cambista; depois dropar `senha_texto`
  (migration posterior) e migrar cambista para identidade real.
- [ ] Rate-limit e anti-enumeração em verificação/login; MFA para
  admin; política de senha e bloqueio por tentativas no Auth.
- [ ] Hash do bilhete reproduzível: hoje o canônico usa `now()` não
  persistido, então terceiros não recomputam o hash a partir da linha.
- [ ] Assinatura de instalador, atualização segura do POS e
  credenciais de terminal (chave de ativação nunca em texto puro;
  coluna `activation_key` deliberadamente não criada na 0004).
