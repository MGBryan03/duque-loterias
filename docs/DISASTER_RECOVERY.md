# Recuperação de desastre — Duque Loterias

> Estado em 2026-12-30: sem plano testado, sem RTO/RPO definidos e sem
> backup comprovado (ver `BACKUP.md`). Este documento é o roteiro a
> validar em simulação antes de operar com dinheiro real.

## Objetivos a definir com o dono (decisão, não chute)

- **RPO** (quanto dado pode perder): bilhete emitido e não recuperado
  é disputa com cliente; mirar o menor viável (PITR ou dump frequente).
- **RTO** (quanto tempo pode ficar fora): considerar horário de
  fechamento/sorteio; parar venda é preferível a vender sem registro.
- Quem declara desastre, quem comunica clientes/revendedores e quem
  autoriza reabrir vendas.

## Cenários e resposta

### Banco indisponível ou corrompido
1. Parar emissões (PDV não confirma venda offline — regra do produto).
2. Confirmar escopo no provedor; não rodar migration "de conserto" no
   escuro.
3. Restaurar último backup íntegro em projeto novo, aplicar migrations
   pendentes na ordem, rodar verificações de `DATABASE.md`.
4. Reconciliar: últimos bilhetes por terminal, concursos abertos,
   auditoria; decidir com o dono o destino de concursos interrompidos
   (cancelar/reabrir é ato auditado, nunca edição silenciosa).
5. Repontar aplicação, testar login/emissão/verificação, reabrir.

### Migration quebrou produção (ex.: 0004)
1. Congelar escrita; capturar erro e avisos (`WARNING/NOTICE`).
2. Se for grant/policy: corrigir pontualmente com SQL revisado ou
   restaurar backup pré-migration (por isso ele é obrigatório).
3. Não editar a migration já aplicada: correção é migration nova.
4. Registrar causa e teste que faltou em `CHANGELOG.md`.

### Credencial vazada (service_role, admin, cambista)
1. Revogar/rotacionar imediatamente no provedor; invalidar sessões.
2. Auditar `audit_logs` e logs do provedor no período exposto.
3. Senhas de cambista: rotacionar todas se `senha_texto` foi lido.
4. Comunicar afetados conforme `COMPLIANCE.md`/orientação jurídica.

### Resultado ou bilhete contestado
1. Não alterar registro; exportar bilhete, hash, auditoria do concurso
   e trilha de lock/draw.
2. Conferir imutabilidade e hashes; envolver auditor/jurídico.
3. Correção, se devida, é evento novo auditado com justificativa.

### Provedor/conta perdida (Supabase, Lovable, GitHub, domínio)
1. Acionar recuperação de conta do dono (MFA/códigos de recuperação
   guardados fora do sistema).
2. Reconstruir a partir de Git + backup externo + inventário de
   configuração; por isso backup fora do provedor é obrigatório.
3. Rotacionar todos os segredos ao recuperar.

### Terminal/impressora fora
- Trocar por terminal reserva provisionado; nunca compartilhar login de
  cambista entre pessoas/terminais para "não parar".
- Bilhete não impresso mas emitido: reimpressão é segunda via marcada,
  a partir do registro, sem nova emissão.

## Simulação obrigatória

Antes de produção e ao menos semestralmente: restaurar backup em
ambiente descartável cronometrando, simular perda de credencial e de
provedor em mesa, e registrar tempos, falhas e correções. Plano não
simulado é hipótese.

## Contatos e acessos de emergência

Manter fora do repositório (cofre do dono): contas e MFA de Supabase,
Lovable, GitHub, domínio/DNS, destino de backup, certificado de
assinatura e contato jurídico/contábil. Este documento não guarda
segredo nenhum.
