# Backup — Duque Loterias

> Estado em 2026-12-30: **nenhum backup comprovado** foi encontrado no
> repositório auditado (sem rotina, destino, retenção ou prova de
> restore versionados). Não assumir que o provedor "já faz backup"
> sem verificar plano, retenção e restauração de verdade.

## O que precisa de backup

| Ativo | Conteúdo | Observação |
|---|---|---|
| Postgres (Supabase) | Schema, dados, roles/policies, funções, `auth.users` | Bilhete/auditoria são registro financeiro/jurídico: perda é incidente, não inconveniente. |
| Configuração | Variáveis de ambiente, config do Supabase/Lovable, DNS/domínio, cron | Sem valores em repositório/chat; inventário de nomes e onde vivem. |
| Código e migrations | Git + journal | Já versionado; backup do banco sem a migration correspondente não reconstrói o sistema. |
| Artefatos | Instaladores assinados, builds POS, certificados | Certificado de assinatura fora do backup comum, com acesso restrito. |
| Documentos | Autorizações legais, contratos, este `docs/` | Ver `COMPLIANCE.md`. |

## Política alvo (a implantar e comprovar)

- **Automático**: dump lógico completo ao menos diário (avaliar PITR
  do provedor conforme custo/risco; decisão do dono, registrada).
  Antes de migration em produção: backup manual adicional obrigatório.
- **Fora do provedor**: cópia cifrada em destino independente (outra
  conta/região), com chave separada do backup.
- **Retenção sugerida**: diários 7 dias, semanais 4 semanas, mensais
  12 meses — ajustar à obrigação legal/contábil com o contador/jurídico.
- **Alerta**: falha de backup alerta humano no mesmo dia; silêncio não
  é sucesso.
- **Prova mensal**: restore em ambiente descartável, conferir contagens
  (bilhetes, auditoria, usuários/papéis), login admin e uma emissão de
  teste. Registrar data, duração, quem fez e resultado.
- **Acesso**: backup contém dado pessoal e financeiro; acesso mínimo,
  cifrado em repouso e em trânsito, download registrado.

## Procedimento mínimo (manual, até automatizar)

1. Gerar dump lógico do banco de produção por canal oficial do
   provedor (painel/CLI com credencial do operador, nunca colada em
   chat/repositório).
2. Cifrar, enviar ao destino externo, conferir tamanho/hash.
3. Restaurar em projeto descartável, rodar verificações de
   `DATABASE.md` e registrar evidência.
4. Apagar o ambiente descartável ao terminar.

Comandos exatos dependem do plano/ferramenta contratados e devem ser
validados na primeira execução acompanhada; não copiar comando de
internet direto para produção.

## Antes de aplicar a migration 0004

- [ ] Backup lógico novo, fora do provedor, hash conferido.
- [ ] Restore desse backup testado em homologação.
- [ ] Inventário de objetos/papéis do remoto exportado junto.
- [ ] Janela e responsável definidos; plano de retorno em
  `DISASTER_RECOVERY.md`.

## O que backup não resolve

- Senha de cambista já exposta em texto puro: backup antigo continua
  contendo o texto puro — proteger backups antigos e rotacionar senhas.
- Resultado/bilhete adulterado antes do backup: backup preserva o erro;
  integridade vem de hash/auditoria e conferência.
- Perda de credencial do provedor: manter acesso de emergência do dono
  (conta, MFA, recuperação) documentado em `SUPPORT.md`.
