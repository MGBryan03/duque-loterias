# Suporte — Duque Loterias

> Estado em 2026-12-30: sem canal, SLA ou plantão definidos no
> repositório. Este documento define o mínimo para operar sem
> improviso; nomes/contatos reais ficam fora do Git (cofre do dono).

## Papéis

| Papel | Responsabilidade |
|---|---|
| Dono da plataforma | Autorizações legais, contas/provedores, decisão de parar/reabrir venda, `SUPER_ADMIN`. |
| Admin de operação | Concursos, terminais, cambistas, fechamento; nunca altera papel nem resultado publicado. |
| Auditor | Leitura e conferência; não escreve, não "corrige" registro. |
| Suporte técnico | Diagnóstico com evidência, sem acesso a senha de ninguém. |
| Jurídico/contábil | Modalidade autorizada, prêmio, comissão, fiscal, incidente LGPD. |

## Triagem

1. **Parar venda** quando: banco fora, emissão duplicando, concurso
   fechando errado, resultado divergente, suspeita de vazamento.
   Vender sem registro confiável é pior que parar.
2. Coletar evidência antes de mexer: horário (com fuso), terminal,
   usuário/cambista, concurso, número/código do bilhete, mensagem de
   erro e screenshot **mascarado** (sem senha, documento ou dado de
   cliente). Nunca pedir senha a usuário/cambista.
3. Classificar: acesso/papel, terminal/impressora, concurso/resultado,
   bilhete/prêmio, financeiro/comissão, segurança/incidente.
4. Resolver pela via auditada: RPC/tela administrativa, nunca `UPDATE`
   manual em bilhete/resultado/auditoria. Exceção emergencial em SQL
   exige aprovação do dono, backup prévio e registro posterior.
5. Fechar com causa, correção e prevenção; bug vira teste
   (`TESTING.md`) e entrada no `CHANGELOG.md` se afetar usuário.

## Procedimentos frequentes

- **Usuário sem acesso**: conferir Auth + `user_roles`; provisionar
  papel mínimo (`SECURITY.md`). Cadastro novo não ganha papel sozinho.
- **Cambista bloqueado/esqueceu senha**: admin redefine pela tela/RPC
  (hash); nunca revelar senha antiga — ela não deve existir legível.
- **Terminal offline/bloqueado**: heartbeat, rede, status; desbloquear
  é ato admin auditado (`set_terminal_status`).
- **Impressora não imprime**: papel, conexão, `sdk_code` do terminal,
  teste de impressão; bilhete emitido sem cupom = segunda via marcada.
- **Bilhete contestado**: localizar por número/código, exportar
  registro + auditoria, envolver auditor; não editar o bilhete.
- **Resultado contestado**: congelar, exportar trilha lock/draw e
  hashes, envolver dono/jurídico (`DISASTER_RECOVERY.md`).
- **Comissão/fechamento divergente**: não ajustar na mão; regra de
  comissão e ledger ainda são lacuna (`DATABASE.md`) — escalar ao dono.

## Comunicação

- Incidente que afeta venda/prêmio: avisar revendedores/cambistas com
  fato, impacto e próximo passo; sem prometer prazo não confirmado.
- Vazamento de dado pessoal/senha: escalar ao dono/jurídico no mesmo
  dia para avaliação LGPD (`COMPLIANCE.md`).
- Mudança que quebra fluxo (ex.: aplicar a `0004`): comunicar antes,
  com janela, o que muda e o que fazer (login real, verificação
  interna, login de cambista novo).

## Acessos de emergência

Guardar fora do repositório: contas/MFA de Supabase, Lovable, GitHub,
domínio/DNS, backup externo, certificado de assinatura e contatos
jurídico/contábil. Testar recuperação periodicamente; acesso que só
uma pessoa tem e ninguém testou é risco operacional.
