# Contribuindo — Duque Loterias

## Antes de tudo

- Leia `docs/ARCHITECTURE.md`, `docs/SECURITY.md` e `docs/DATABASE.md`.
  O remoto diverge das migrations e há lacunas jurídicas abertas
  (`docs/COMPLIANCE.md`): não construa operação real sobre modalidade
  sem autorização comprovada.
- Projeto conectado ao Lovable (`AGENTS.md`): não reescreva histórico
  publicado (force-push/rebase de commit já enviado).
- Nunca commite `.env`, chave, senha, dump de banco, dado de cliente/
  bilhete real ou screenshot sem máscara. Segredo vazado = rotacionar,
  não só apagar do commit.

## Fluxo

1. Branch curta a partir da principal; mudança pequena e revisável.
2. Descreva problema, solução, risco e como testou. Mudança de banco,
   dinheiro, permissão ou sorteio exige revisão de outra pessoa.
3. Rode lint/typecheck/testes existentes e os novos da sua mudança
   (`docs/TESTING.md`). Sem CI ainda: anexe a evidência no PR.
4. Atualize `docs/CHANGELOG.md` quando afetar usuário/operação e o
   documento temático quando mudar regra.

## Banco e migrations

- Migration aplicada nunca é editada; correção é arquivo novo numerado
  + entrada no `meta/_journal.json`.
- Aditiva e guardada quando houver drift (`IF EXISTS/IF NOT EXISTS`),
  com avisos legíveis. `DROP` de tabela/coluna e `DELETE` de dado
  exigem plano, backup provado e aprovação explícita do dono.
- Tabela nova: RLS habilitada **e forçada**, policy mínima, comentário,
  sem grant para `anon` salvo justificativa pública revisada.
- Função `SECURITY DEFINER`: `search_path` fixo, checagem de papel
  interna, `REVOKE EXECUTE FROM PUBLIC, anon`, grant explícito.
- Seed é separado de migration estrutural e só para desenvolvimento;
  nada de `legally_authorized = true` sem documento.
- Regenerar tipos Supabase após migration e revisar o diff; rota não
  pode chamar tabela/RPC que não esteja versionada.
- Não invente schema financeiro: se a regra (comissão, ledger, prêmio)
  não estiver escrita e aprovada, documente a lacuna e pare.

## Código

- Cliente nunca é fronteira de segurança: regra vale em RLS/RPC;
  esconder botão é só UX.
- Dinheiro em `NUMERIC`/centavos com arredondamento definido; nunca
  `float` para valor financeiro. Datas `timestamptz` UTC, exibição no
  fuso do usuário.
- Emissão exige `client_request_id` idempotente; venda nunca confirma
  offline; resultado publicado e bilhete emitido são imutáveis.
- Erro para usuário é claro e sem detalhe interno; log/auditoria sem
  senha nem dado pessoal desnecessário.
- Hardware: imprimir é efeito colateral — segunda via marcada, falha
  de impressora não duplica bilhete.

## Revisão

Quem revisa confere: permissão por papel (incl. `anon` e auditor),
idempotência/concorrência, impacto em concurso aberto, migration
reaplicável, teste que falha sem a correção e documentação atualizada.
