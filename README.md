# Duque Loterias — portal administrativo web

Frontend administrativo (TanStack Start + React + Supabase) da Duque Loterias.
Este portal é **somente administrativo**: não emite bilhetes, não processa
apostas nem pagamentos. As rotas operacionais `/pdv` e `/verify` foram
retiradas da navegação e respondem com página bloqueada.

## Stack

- TanStack Start / TanStack Router (rotas em `src/routes/`, file-based)
- React 19, Tailwind CSS, componentes em `src/components/ui/`
- Supabase (Auth + Postgres) via `@supabase/supabase-js`
- Electron opcional (`main.cjs`) apenas como janela do portal

Outras frentes do repositório (fora deste README): `backend/go/`,
`flutter_app/`, `drizzle/` (schema/migrações) e `supabase/` (config).

## Configuração

Copie `.env.example` para `.env` e preencha os valores no ambiente local ou
no provedor de hospedagem. **Nunca versione `.env` nem valores de segredos**
(o `.gitignore` cobre `.env*`, exceto `.env.example`, que tem só nomes).

Variáveis do frontend: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`
(apenas a chave publicável/anon) e `VITE_SOLE_ADMIN_EMAIL` (único e-mail
administrador deste ambiente; ver "Acesso e permissões"). Variáveis de
servidor e demais nomes estão em `.env.example`. Sem as variáveis do
frontend, a aplicação falha ao iniciar com mensagem indicando o que falta —
não há URL/chave hardcoded no código.

## Acesso e permissões

- Login real via Supabase Auth (`/auth`). Não existe usuário/sessão fictícios
  nem filtro por domínio de e-mail.
- Papéis vêm da tabela `user_roles` (enum `app_role` do schema existente):
  `SUPER_ADMIN`, `ADMIN`, `OPERATOR`, `RETAILER`, `AUDITOR`, `USER`.
- Portal: somente equipe (`SUPER_ADMIN`, `ADMIN`, `OPERATOR`, `AUDITOR`).
  Conta autenticada sem papel de equipe vê tela de acesso negado.
- `Configurações` (`/settings`) e a publicação de resultados (`/results`)
  exigem o administrador único do ambiente.
- **Administrador único configurável:** só o e-mail de
  `VITE_SOLE_ADMIN_EMAIL` (confirmado) tem todas as funções; em
  produção é o e-mail próprio do cliente. No `npm run dev` local, sem
  essa variável, o padrão é a conta de suporte simulando o cliente
  (`suporte@duqueloterias.com`) — esse padrão **não** existe em build
  de produção/preview. Para as queries passarem no RLS, rode uma vez o
  seed `drizzle/seeds/dev_admin_allowlist.sql` no SQL Editor do
  Supabase de **desenvolvimento** (idempotente, funciona antes/depois
  da migration `0005`) e entre de novo. Linha `ADMIN` de outro e-mail é
  ignorada. Senha nunca vai para código/`.env`/documento. Troca completa
  em `docs/SECURITY.md`.
- Guard de rota (`src/lib/require-staff.ts`, `beforeLoad`) bloqueia telas sem
  sessão/permissão no cliente; `AppShell` não renderiza conteúdo sem sessão
  de equipe; queries das telas só disparam com permissão.
- O frontend apenas reflete permissões: **RLS e RPCs no servidor são a
  autoridade**. Não confie em checagem só de interface.

## Impressão

Não há impressão operacional neste portal. A pré-visualização de bobina em
`Configurações` é **amostra DEMO** (marcada na tela, sem valor de bilhete).
`src/driverMaquina.ts` é simulação de desenvolvimento e está **desativada em
produção** (sempre falha, nada é enviado/impresso). Sem impressora do
terminal, a tela informa que nada foi impresso — sem sucesso simulado.

## Dados sensíveis

- O frontend nunca lê nem exibe `senha_texto` de operadores.
- Pendência conhecida (backend/schema): a coluna legada `senha_texto` ainda
  guarda a senha do operador sem hash no cadastro. A migração para
  credencial com hash deve ser feita no servidor; até lá, trate o cadastro
  de operadores como área sensível restrita a administradores.

## Comandos

```bash
npm run dev        # desenvolvimento (Vite)
npm run build      # build de produção
npm run typecheck  # tsc --noEmit
npm run lint       # eslint
```

## Estrutura principal

```
src/
  routes/        # telas do portal (auth, painel, concursos, terminais,
                 # bilhetes, resultados, auditoria, financeiro, settings;
                 # pdv/verify = páginas bloqueadas)
  components/    # AppShell, BlockedRoute, ReceiptPreview, ui/
  lib/           # auth (sessão/papéis), require-staff (guard), printers/
  integrations/supabase/  # client (env), tipos gerados, middleware server
```
