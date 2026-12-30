# Roadmap — 25 fases da avaliação técnica — Duque Loterias

> Atualizado em 2026-12-30 a partir do PDF de avaliação. **Feito no
> repositório** não significa aplicado em produção: migration `0004`
> foi provada em PostgreSQL descartável, mas não aplicada no Supabase
> remoto; credenciais expostas precisam ser rotacionadas pelo dono e a
> regularidade jurídica continua bloqueante para uso real.

| # | Fase | Status | Evidência / bloqueio |
|---|---|---|---|
| 1 | Proteção e rotação de credenciais | Parcial / bloqueado no dono | `.env*` fora do Git e exemplos só com nomes; senhas/chaves já expostas precisam ser trocadas no provedor. |
| 2 | Remoção das autenticações simuladas | Feito no repo | Mock/sessão fictícia removidos; sessão e papéis reais, fail-closed. |
| 3 | Autenticação real e gestão de sessões | Parcial | Login/logout reais e guard por papel; MFA, convites, suspensão e revogação administrativa ainda dependem de configuração/processo. |
| 4 | Eliminação das senhas em texto puro | Parcial | Frontend não lê/exibe; `0004` prepara hash/trigger/RPC sem apagar dados. Rotação e remoção definitiva pendentes. |
| 5 | Controle de acesso por função | Parcial | Portal só equipe, settings/publicação só admin; matriz completa por módulo ainda não existe. |
| 6 | Revisão de RLS e privilégios | Feito no repo, não aplicado | `0004` revoga anon, força RLS/policies e foi provada descartável; aplicar exige inventário/backup/janela. |
| 7 | Segurança e autenticação da API Go | Parcial | JWT fail-closed e autorização por papel no código/testes; homologação com emissor real pendente. |
| 8 | Separação do portal administrativo | Feito no repo | `/pdv` e `/verify` bloqueados/fora da navegação; results/tickets restritos. |
| 9 | Reconciliação do esquema PostgreSQL | Parcial | Objetos deriváveis versionados em `0004`; `banca_daily_ledger`, `banca_audit_logs`, `create_ticket_v2` e `force_save_result` exigem inventário remoto. |
| 10 | Consolidação das migrações | Parcial | Cadeia 0000–0004 reconstrói em descartável e `0004` é idempotente; remoto pode divergir. |
| 11 | Padronização de contratos e tipos | Parcial | Marca/tipos/papéis padronizados e typecheck limpo; tipos gerados precisam ser regenerados após inventário. |
| 12 | Refatoração de componentes grandes | Parcial | PDV/verify removidos e auditoria refeita; settings/results/financeiro ainda grandes. |
| 13 | Revisão da integridade contábil | Parcial / bloqueado em regra | Totais do fechamento corrigidos; cálculo servidor, histórico por vínculo e composição contábil exigem regra do dono/contador. |
| 14 | Consolidação da auditoria administrativa | Parcial | Tela usa fonte única `audit_logs`, filtro/paginação servidor e payload redigido; retenção/exportação/alerta pendentes. |
| 15 | Redesenho do portal administrativo | Parcial | Navegação administrativa e marca Duque Loterias; áreas propostas completas não foram construídas. |
| 16 | Central de usuários e segurança | Não iniciado | Convites, MFA, sessões, dispositivos e histórico de permissões pendentes. |
| 17 | Inventário e gestão patrimonial | Parcial | Terminais/linhas/recolhes existentes; série, garantia, manutenção e responsáveis completos pendentes. |
| 18 | Central de manutenção e chamados | Não iniciado | Sem módulo de chamados versionado. |
| 19 | Gestão documental e conformidade | Bloqueado jurídico | Documentos de orientação criados; autorizações/parecer do contratante não comprovados. |
| 20 | Notificações e relatórios administrativos | Parcial | Relatórios existentes; notificações/exportação controlada pendentes. |
| 21 | Testes unitários e de integração | Parcial | Testes web de papéis, Go e Flutter adicionados; cobertura ainda inicial e sem CI versionado executável pelo conector. |
| 22 | Testes de interface e autorização | Parcial | Guards e build provados; E2E com contas/perfis reais pendente. |
| 23 | Monitoramento e observabilidade | Parcial | Health Go sem segredo; métricas/alertas/backup monitorado pendentes. |
| 24 | Backup e recuperação de desastres | Não iniciado operacionalmente | Procedimento documentado; backup automático e restore real sem evidência. |
| 25 | Auditoria técnica, documental e jurídica | Bloqueado | Reauditoria independente e parecer jurídico pendentes; projeto segue reprovado para produção. |

## Ordem de destrave

1. Dono rotaciona credenciais e confirma regularidade jurídica.
2. Inventário do Supabase remoto, backup provado e aplicação homologada da `0004`.
3. Regenerar tipos, fechar lacunas de schema e regra contábil escrita.
4. MFA/convites, testes E2E por perfil, CI, monitoramento e backup/restore provado.
5. Só então piloto acompanhado; produção continua bloqueada até a fase 25.
