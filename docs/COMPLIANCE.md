# Conformidade — Duque Loterias

> **Não é parecer jurídico.** Estado em 2026-12-30: nenhuma autorização
> legal de modalidade, licença ou análise regulatória foi encontrada no
> repositório auditado. Operar loteria/aposta sem autorização na
> jurisdição pode ser ilícito e inviabilizar o negócio inteiro; a
> decisão é do dono com advogado especializado, antes de vender.

## Bloqueio jurídico principal

- Modalidades numéricas e a "tradicional configurável" (grupo/dezena/
  centena/milhar, prêmios por posição) remetem a jogos regulados no
  Brasil. `legally_authorized` no banco é só uma flag: o seed `0002`
  marca MEGA/QUINA10 como autorizadas sem evidência, e a modalidade
  tradicional nasce ativa (embora `validate_bet` recuse sem a flag).
- Antes de qualquer operação real: parecer escrito sobre enquadramento
  (loteria, aposta de quota fixa, sorteio promocional ou outro),
  autorizações federais/estaduais aplicáveis, território permitido,
  idade mínima, publicidade, tributação sobre prêmios/receita e
  obrigações de PLD/FT (prevenção à lavagem) e jogo responsável.
- Sem autorização comprovada: manter modalidades desativadas, não
  anunciar, não captar cliente/revendedor e não processar pagamento.

## LGPD e dados pessoais

- Dados tratados: usuários/admins (nome, e-mail), cambistas (nome,
  usuário, senha — hoje legada em texto puro), revendedores (documento),
  bilhetes (aposta, valor, terminal, horário) e logs (IP, user-agent).
- Definir base legal, finalidade, retenção e descarte por categoria;
  direitos do titular (acesso, correção, eliminação quando cabível);
  encarregado/canal de contato; registro de operações de tratamento.
- Senha de cambista exposta em texto puro deve ser tratada como
  incidente potencial: avaliar comunicação à ANPD/titulares com o
  jurídico, rotacionar senhas e eliminar a coluna após migração.
- Minimização: bilhete não deve coletar dado pessoal desnecessário;
  suporte e screenshot sempre mascarados; backup cifrado com acesso
  mínimo (`BACKUP.md`).

## Consumidor, financeiro e fiscal

- Regras claras e públicas (quando autorizado): como apostar, limites,
  fechamento, apuração, prazo e forma de pagamento de prêmio, o que
  acontece em cancelamento/concurso interrompido.
- Comissão de cambista/linha/recolhe, limite de caixa e fechamento
  diário precisam de regra escrita e conferível; hoje a semântica de
  `commission_rate` e o ledger diário não estão definidos
  (`DATABASE.md`) — não pagar comissão por cálculo não aprovado.
- Emissão fiscal, retenção sobre prêmio e contabilidade: validar com
  contador; sistema não emite documento fiscal hoje.
- Pagamento (Pix/cartão/dinheiro) não está integrado de forma
  versionada; qualquer integração exige provedor, contrato e regras de
  estorno/chargeback aprovados.

## Integridade do jogo

- RNG criptográfico, resultado imutável, hash de bilhetes/concurso e
  auditoria append-only são controles técnicos, não certificação.
  Avaliar auditoria independente/certificação exigida pela regulação.
- Conflito de interesse: quem opera não deveria poder forçar resultado
  (`force_save_result` é incompatível com operação regulada até ser
  removido ou redesenhado com dupla aprovação e trilha completa).
- Jogo responsável: limites, autoexclusão e comunicação responsável
  conforme exigência legal aplicável.

## Checklist de liberação (todos obrigatórios)

- [ ] Parecer jurídico e autorizações por modalidade/território.
- [ ] `legally_authorized` reflete documento real, com responsável e data.
- [ ] LGPD: bases legais, retenção, canal do titular, incidente da
  senha avaliado.
- [ ] Regras do jogo, prêmio, comissão e fechamento aprovadas por escrito.
- [ ] Fiscal/contábil validado; pagamento contratado se houver.
- [ ] Segurança da `0004` aplicada e verificada; backup/restore provado.
- [ ] Suporte e comunicação de incidente prontos (`SUPPORT.md`).
