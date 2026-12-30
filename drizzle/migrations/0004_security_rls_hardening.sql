-- =========================================================
-- 0004 — Hardening de segurança (ADITIVA, NÃO aplicada por este arquivo)
-- =========================================================
-- Escopo: revogar acesso anon/PUBLIC, remover o bootstrap do primeiro
-- admin, forçar RLS com policies mínimas admin/auditor (e leitura staff
-- onde a operação exige), proteger banca_cambistas.senha_texto sem
-- destruir dados e criar SOMENTE objetos deriváveis com segurança do
-- código/tipos existentes. Lacunas não deriváveis (banca_daily_ledger,
-- banca_audit_logs, force_save_result, corpo de create_ticket_v2) NÃO
-- são inventadas aqui; ver docs/DATABASE.md e docs/SECURITY.md.
--
-- Pré-condições (verificar ANTES de aplicar em qualquer ambiente):
--   1. Migrations 0000–0003 aplicadas (schema auth do Supabase presente).
--   2. Existe ao menos um ADMIN/SUPER_ADMIN em public.user_roles, ou um
--      operador com acesso service_role/SQL para provisionar o primeiro
--      admin manualmente — esta migration remove o bootstrap automático.
--   3. Inventário do banco remoto feito (o remoto diverge das migrations:
--      tipos gerados mostram banca_cambistas, colunas extras em tickets
--      e create_ticket_v2 que não estão em 0000–0003). Conferir com
--      pg_get_functiondef o corpo de create_ticket_v2/force_save_result
--      se existirem; esta migration não os redefine.
--   4. Backup lógico validado + restore testado (docs/BACKUP.md).
--   5. A aplicação precisa de autenticação real: após esta migration,
--      anon não lê draws/lottery_types nem executa verify_ticket, e o
--      login de cambista por comparação de senha_texto deixa de
--      funcionar (usar public.verify_cambista_login com sessão
--      autenticada). Ver docs/SECURITY.md, seção "Impacto na aplicação".
--
-- Idempotência: objetos usam IF EXISTS/IF NOT EXISTS e policies são
-- recriadas por nome; reaplicar não duplica dados nem apaga colunas.
-- Nenhum DROP TABLE/DROP COLUMN/DELETE é executado.
-- =========================================================

-- ---------- 0. Aviso de lockout (não bloqueia; service_role provisiona) ----------
DO $$
BEGIN
  IF to_regclass('public.user_roles') IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM public.user_roles WHERE role IN ('ADMIN','SUPER_ADMIN')
     ) THEN
    RAISE WARNING '0004: nenhum ADMIN/SUPER_ADMIN em user_roles. '
      'O bootstrap automático será removido; provisione o primeiro admin '
      'via service_role/SQL controlado (docs/SECURITY.md).';
  END IF;
END $$;

-- ---------- 1. Helper admin/auditor (base das policies mínimas) ----------
CREATE OR REPLACE FUNCTION public.is_auditor_or_admin(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id
      AND role IN ('ADMIN','SUPER_ADMIN','AUDITOR')
  );
$$;
REVOKE EXECUTE ON FUNCTION public.is_auditor_or_admin(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_auditor_or_admin(UUID) TO authenticated;
COMMENT ON FUNCTION public.is_auditor_or_admin(UUID) IS
  'Leitura administrativa/auditoria. Não concede escrita.';

-- ---------- 2. Remover bootstrap do primeiro admin ----------
-- 0000/0003: primeiro usuário virava SUPER_ADMIN e os demais recebiam
-- papel automaticamente (com corrida entre cadastros simultâneos).
-- A partir daqui, cadastro novo NÃO recebe papel nem profile automático;
-- provisionamento é ato administrativo explícito (service_role/SQL).
-- Papéis já concedidos NÃO são revogados aqui (revisar manualmente,
-- ver docs/SECURITY.md) para não travar operadores existentes.
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user();

-- ---------- 3. Tabelas faltantes deriváveis com segurança ----------
-- Derivadas das rotas (src/routes/recolhes-linhas.tsx, settings.tsx) e
-- dos tipos gerados (src/integrations/supabase/types.ts). Se já existirem
-- no remoto com outra forma, CREATE é no-op e só colunas faltantes são
-- acrescentadas; divergências devem ser resolvidas no inventário.

CREATE TABLE IF NOT EXISTS public.recolhes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.linhas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  recolhe_id UUID NOT NULL REFERENCES public.recolhes(id) ON DELETE RESTRICT,
  tipo_comissao TEXT NOT NULL DEFAULT 'PORCENTAGEM'
    CHECK (tipo_comissao IN ('PORCENTAGEM','FIXO')),
  comissao_linha NUMERIC CHECK (comissao_linha IS NULL OR comissao_linha >= 0),
  valor_fixo_linha NUMERIC(14,2) CHECK (valor_fixo_linha IS NULL OR valor_fixo_linha >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT linhas_comissao_coerente CHECK (
    (tipo_comissao = 'PORCENTAGEM' AND comissao_linha IS NOT NULL AND valor_fixo_linha IS NULL)
    OR (tipo_comissao = 'FIXO' AND valor_fixo_linha IS NOT NULL AND comissao_linha IS NULL)
  )
);

-- upsert(onConflict: terminal_id) em settings.tsx implica unicidade por terminal.
CREATE TABLE IF NOT EXISTS public.terminal_commissions (
  terminal_id UUID PRIMARY KEY REFERENCES public.terminals(id) ON DELETE CASCADE,
  commission_rate NUMERIC NOT NULL CHECK (commission_rate >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.terminal_commissions IS
  'Taxa de comissão por terminal. Semântica (% vs fração) e teto NÃO '
  'deriváveis do código: confirmar regra de negócio antes de usar em cálculo.';

-- Forma conforme tipos gerados + terminal_id usado em settings.tsx.
-- senha_texto nasce NULLABLE aqui: o trigger da seção 5 grava apenas o
-- hash. Em tabela pré-existente, a seção 5 remove o NOT NULL se houver.
CREATE TABLE IF NOT EXISTS public.banca_cambistas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario TEXT NOT NULL,
  nome_completo TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ATIVO' CHECK (status IN ('ATIVO','BLOQUEADO')),
  senha_texto TEXT,
  senha_hash TEXT,
  terminal_id UUID REFERENCES public.terminals(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Colunas esperadas caso as tabelas acima já existam no remoto sem elas.
ALTER TABLE public.recolhes ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE public.linhas ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE public.linhas ADD COLUMN IF NOT EXISTS recolhe_id UUID;
ALTER TABLE public.linhas ADD COLUMN IF NOT EXISTS tipo_comissao TEXT DEFAULT 'PORCENTAGEM';
ALTER TABLE public.linhas ADD COLUMN IF NOT EXISTS comissao_linha NUMERIC;
ALTER TABLE public.linhas ADD COLUMN IF NOT EXISTS valor_fixo_linha NUMERIC(14,2);
ALTER TABLE public.terminal_commissions ADD COLUMN IF NOT EXISTS commission_rate NUMERIC;
ALTER TABLE public.banca_cambistas ADD COLUMN IF NOT EXISTS usuario TEXT;
ALTER TABLE public.banca_cambistas ADD COLUMN IF NOT EXISTS nome_completo TEXT;
ALTER TABLE public.banca_cambistas ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'ATIVO';
ALTER TABLE public.banca_cambistas ADD COLUMN IF NOT EXISTS senha_texto TEXT;
ALTER TABLE public.banca_cambistas ADD COLUMN IF NOT EXISTS senha_hash TEXT;
ALTER TABLE public.banca_cambistas ADD COLUMN IF NOT EXISTS terminal_id UUID;
ALTER TABLE public.banca_cambistas ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now();

-- ---------- 4. Colunas faltantes em tabelas existentes ----------
-- terminals: recolhes-linhas.tsx (linha_id, cambista_atual),
-- settings.tsx (max_cash_limit), index.tsx (serial_number, model_name,
-- hardware_status). activation_key NÃO é criada: chave de ativação não
-- deve ser armazenada em texto puro; exige desenho próprio (hash +
-- provisionamento), ver docs/DATABASE.md.
ALTER TABLE public.terminals ADD COLUMN IF NOT EXISTS linha_id UUID;
ALTER TABLE public.terminals ADD COLUMN IF NOT EXISTS cambista_atual TEXT;
ALTER TABLE public.terminals ADD COLUMN IF NOT EXISTS max_cash_limit NUMERIC(14,2)
  CHECK (max_cash_limit IS NULL OR max_cash_limit >= 0);
ALTER TABLE public.terminals ADD COLUMN IF NOT EXISTS serial_number TEXT;
ALTER TABLE public.terminals ADD COLUMN IF NOT EXISTS model_name TEXT;
ALTER TABLE public.terminals ADD COLUMN IF NOT EXISTS hardware_status TEXT;

-- lottery_types.state_uf: filtro em pdv.tsx. Sem CHECK de formato para
-- não falhar sobre dados remotos desconhecidos; validar no inventário.
ALTER TABLE public.lottery_types ADD COLUMN IF NOT EXISTS state_uf TEXT;

-- tickets: colunas presentes nos tipos gerados e/ou nas rotas
-- (fechamento-caixa.tsx usa cambista_usuario; tipos trazem cambista_id,
-- commission_amount, net_amount, dados_aposta, prize_won). Todas
-- nullable e sem default financeiro inventado: quem calcula comissão/
-- prêmio continua sendo lacuna documentada (create_ticket_v2 remoto).
ALTER TABLE public.tickets ADD COLUMN IF NOT EXISTS cambista_id UUID;
ALTER TABLE public.tickets ADD COLUMN IF NOT EXISTS cambista_usuario TEXT;
ALTER TABLE public.tickets ADD COLUMN IF NOT EXISTS commission_amount NUMERIC(14,2);
ALTER TABLE public.tickets ADD COLUMN IF NOT EXISTS net_amount NUMERIC(14,2);
ALTER TABLE public.tickets ADD COLUMN IF NOT EXISTS dados_aposta JSONB;
ALTER TABLE public.tickets ADD COLUMN IF NOT EXISTS prize_won NUMERIC(14,2);

-- FKs guardadas: se houver órfãos no remoto, avisa e segue sem a FK
-- (corrigir dados e adicionar em migration posterior), sem abortar tudo.
DO $$
BEGIN
  BEGIN
    ALTER TABLE public.terminals
      ADD CONSTRAINT terminals_linha_id_fkey
      FOREIGN KEY (linha_id) REFERENCES public.linhas(id) ON DELETE SET NULL;
  EXCEPTION WHEN duplicate_object THEN NULL;
            WHEN others THEN
              RAISE WARNING '0004: FK terminals.linha_id não criada (%).', SQLERRM;
  END;
  BEGIN
    ALTER TABLE public.tickets
      ADD CONSTRAINT tickets_cambista_id_fkey
      FOREIGN KEY (cambista_id) REFERENCES public.banca_cambistas(id) ON DELETE SET NULL;
  EXCEPTION WHEN duplicate_object THEN NULL;
            WHEN others THEN
              RAISE WARNING '0004: FK tickets.cambista_id não criada (%).', SQLERRM;
  END;
  BEGIN
    ALTER TABLE public.banca_cambistas
      ADD CONSTRAINT banca_cambistas_terminal_id_fkey
      FOREIGN KEY (terminal_id) REFERENCES public.terminals(id) ON DELETE SET NULL;
  EXCEPTION WHEN duplicate_object THEN NULL;
            WHEN others THEN
              RAISE WARNING '0004: FK banca_cambistas.terminal_id não criada (%).', SQLERRM;
  END;
END $$;

CREATE INDEX IF NOT EXISTS idx_terminals_linha ON public.terminals(linha_id);
CREATE INDEX IF NOT EXISTS idx_tickets_cambista ON public.tickets(cambista_id);
CREATE INDEX IF NOT EXISTS idx_linhas_recolhe ON public.linhas(recolhe_id);

-- usuario de cambista é chave de login nas rotas: unicidade case-insensitive
-- só se não houver duplicados hoje (senão, resolver dados antes).
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.banca_cambistas
    WHERE usuario IS NOT NULL
    GROUP BY lower(usuario) HAVING count(*) > 1
  ) THEN
    RAISE WARNING '0004: banca_cambistas.usuario duplicado (lower); '
      'índice único NÃO criado. Resolver duplicados e criar depois.';
  ELSE
    CREATE UNIQUE INDEX IF NOT EXISTS uq_banca_cambistas_usuario_lower
      ON public.banca_cambistas (lower(usuario));
  END IF;
END $$;

-- ---------- 5. senha_texto: preparar migração sem destruir dados ----------
-- Estratégia: (a) backfill de senha_hash (bcrypt via pgcrypto) a partir
-- do texto puro existente, SEM apagar senha_texto nesta migration;
-- (b) trigger que, em INSERT/UPDATE de senha_texto, grava só o hash e
-- anula o texto puro da linha nova/alterada; (c) revogação de acesso à
-- coluna (seção 6); (d) RPC de verificação para a aplicação parar de
-- comparar texto puro. A remoção definitiva da coluna e a rotação de
-- TODAS as senhas de cambista ficam para migration posterior, após a
-- aplicação migrar — as senhas atuais já estiveram legíveis em texto
-- puro e devem ser consideradas expostas (docs/SECURITY.md).
DO $$
DECLARE
  v_schema TEXT;
BEGIN
  SELECT n.nspname INTO v_schema
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE p.proname = 'crypt'
  ORDER BY CASE n.nspname WHEN 'extensions' THEN 0 WHEN 'public' THEN 1 ELSE 2 END
  LIMIT 1;

  IF v_schema IS NULL THEN
    RAISE WARNING '0004: pgcrypto (crypt) não encontrado; backfill de '
      'senha_hash, trigger e verify_cambista_login NÃO criados. '
      'Instalar pgcrypto e reaplicar esta seção antes de usar cambistas.';
    RETURN;
  END IF;

  -- senha_texto precisa aceitar NULL para o trigger não persistir texto puro.
  EXECUTE 'ALTER TABLE public.banca_cambistas ALTER COLUMN senha_texto DROP NOT NULL';

  EXECUTE format(
    'UPDATE public.banca_cambistas
        SET senha_hash = %I.crypt(senha_texto, %I.gen_salt(''bf'', 10))
      WHERE senha_hash IS NULL
        AND senha_texto IS NOT NULL AND senha_texto <> ''''',
    v_schema, v_schema);

  EXECUTE format($f$
    CREATE OR REPLACE FUNCTION public.hash_cambista_password()
    RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
    SET search_path = public, %I AS $body$
    BEGIN
      IF NEW.senha_texto IS NOT NULL AND NEW.senha_texto <> '' THEN
        NEW.senha_hash := %I.crypt(NEW.senha_texto, %I.gen_salt('bf', 10));
        NEW.senha_texto := NULL;
      END IF;
      RETURN NEW;
    END;
    $body$;
  $f$, v_schema, v_schema, v_schema);

  DROP TRIGGER IF EXISTS trg_banca_cambistas_hash_senha ON public.banca_cambistas;
  CREATE TRIGGER trg_banca_cambistas_hash_senha
    BEFORE INSERT OR UPDATE OF senha_texto ON public.banca_cambistas
    FOR EACH ROW EXECUTE FUNCTION public.hash_cambista_password();

  -- Login de cambista sem expor hash/texto: retorno vazio genérico em
  -- qualquer falha (usuário inexistente, bloqueado ou senha errada).
  -- Exige sessão authenticated; rate-limit é responsabilidade da camada
  -- de API (docs/SECURITY.md). Só cria se ainda não existir.
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'verify_cambista_login'
  ) THEN
    EXECUTE format($f$
      CREATE FUNCTION public.verify_cambista_login(_usuario TEXT, _senha TEXT)
      RETURNS TABLE (usuario TEXT, nome_completo TEXT, status TEXT)
      LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path = public, %I AS $body$
        SELECT c.usuario, c.nome_completo, c.status
        FROM public.banca_cambistas c
        WHERE lower(c.usuario) = lower(_usuario)
          AND c.status = 'ATIVO'
          AND c.senha_hash IS NOT NULL
          AND c.senha_hash = %I.crypt(_senha, c.senha_hash);
      $body$;
    $f$, v_schema, v_schema);
  END IF;
END $$;

COMMENT ON COLUMN public.banca_cambistas.senha_texto IS
  'LEGADO EXPOSTO: não ler nem comparar. Acesso revogado em 0004; '
  'novas senhas viram senha_hash via trigger. Rotacionar e dropar depois.';
COMMENT ON COLUMN public.banca_cambistas.senha_hash IS
  'bcrypt (pgcrypto). Verificação somente via verify_cambista_login.';

-- ---------- 6. Integridade adicional derivável ----------
-- Resultado publicado também não pode regredir de status.
CREATE OR REPLACE FUNCTION public.protect_published_result()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'DRAWN' AND (
       NEW.status <> 'DRAWN'
       OR NEW.result IS DISTINCT FROM OLD.result
       OR NEW.result_hash IS DISTINCT FROM OLD.result_hash
       OR NEW.tickets_hash IS DISTINCT FROM OLD.tickets_hash) THEN
    RAISE EXCEPTION 'RESULT_IMMUTABLE: resultado publicado não pode ser alterado';
  END IF;
  RETURN NEW;
END; $$;

-- Bilhete: campos de emissão imutáveis; status/prêmio podem ser
-- apurados depois (por isso não é bloqueio total de UPDATE como em
-- audit_logs). DELETE já era bloqueado em 0000.
CREATE OR REPLACE FUNCTION public.protect_ticket_core()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.draw_id IS DISTINCT FROM OLD.draw_id
     OR NEW.terminal_id IS DISTINCT FROM OLD.terminal_id
     OR NEW.retailer_id IS DISTINCT FROM OLD.retailer_id
     OR NEW.operator_id IS DISTINCT FROM OLD.operator_id
     OR NEW.ticket_number IS DISTINCT FROM OLD.ticket_number
     OR NEW.verification_code IS DISTINCT FROM OLD.verification_code
     OR NEW.client_request_id IS DISTINCT FROM OLD.client_request_id
     OR NEW.amount IS DISTINCT FROM OLD.amount
     OR NEW.currency IS DISTINCT FROM OLD.currency
     OR NEW.bet_data IS DISTINCT FROM OLD.bet_data
     OR NEW.security_hash IS DISTINCT FROM OLD.security_hash
     OR NEW.issued_at IS DISTINCT FROM OLD.issued_at THEN
    RAISE EXCEPTION 'TICKET_CORE_IMMUTABLE: campos de emissão do bilhete não podem ser alterados';
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_tickets_protect_core ON public.tickets;
CREATE TRIGGER trg_tickets_protect_core BEFORE UPDATE ON public.tickets
  FOR EACH ROW EXECUTE FUNCTION public.protect_ticket_core();

-- verify_ticket deixa de ser público: exige staff autenticado.
-- (Redesenho público futuro: token assinado no QR + rate-limit;
-- código de 12 hex sem limite é enumerável. Ver docs/SECURITY.md.)
CREATE OR REPLACE FUNCTION public.verify_ticket(_verification_code TEXT)
RETURNS TABLE (
  ticket_number TEXT, draw_code TEXT, lottery TEXT, status public.ticket_status,
  amount NUMERIC, issued_at TIMESTAMPTZ, security_hash TEXT,
  draw_status public.draw_status, result JSONB
) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT t.ticket_number, d.code, lt.code, t.status, t.amount, t.issued_at,
         t.security_hash, d.status, d.result
    FROM public.tickets t
    JOIN public.draws d ON d.id = t.draw_id
    JOIN public.lottery_types lt ON lt.id = d.lottery_type_id
   WHERE upper(t.verification_code) = upper(_verification_code)
     AND public.is_staff(auth.uid());
$$;

-- auto_close_draws não tinha checagem alguma e era executável por
-- PUBLIC: qualquer anon podia fechar concursos. Agora: admin
-- autenticado, ou execução direta no banco (cron/pg_cron, sem uid).
CREATE OR REPLACE FUNCTION public.auto_close_draws()
RETURNS INT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n INT;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;
  WITH upd AS (
    UPDATE public.draws SET status = 'CLOSING'
     WHERE status = 'OPEN' AND now() >= close_at RETURNING id
  ) SELECT count(*) INTO n FROM upd;
  RETURN n;
END; $$;

-- ---------- 7. RLS forçada + revogações + policies mínimas ----------
-- FORCE RLS sujeita também o dono das tabelas; as funções SECURITY
-- DEFINER (create_ticket, lock_draw, ...) escrevem como dono, por isso
-- cada tabela ganha policy explícita para o papel dono das funções.
-- Isso não abre acesso via PostgREST (dono não é anon/authenticated);
-- a proteção alvo é anon/authenticated. service_role (BYPASSRLS no
-- Supabase) continua fora da RLS por desenho da plataforma.
DO $$
DECLARE
  r RECORD;
  v_owner TEXT;
  v_handled TEXT[] := ARRAY[
    'profiles','user_roles','retailers','terminals','terminal_heartbeats',
    'lottery_types','draws','tickets','audit_logs','system_settings',
    'recolhes','linhas','terminal_commissions','banca_cambistas'
  ];
BEGIN
  SELECT pg_get_userbyid(p.proowner) INTO v_owner
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'create_ticket'
  LIMIT 1;
  v_owner := COALESCE(v_owner, current_user);

  FOR r IN
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> 'spatial_ref_sys'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.tablename);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', r.tablename);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon', r.tablename);

    EXECUTE format('DROP POLICY IF EXISTS "0004_owner_definer_access" ON public.%I', r.tablename);
    EXECUTE format(
      'CREATE POLICY "0004_owner_definer_access" ON public.%I '
      'FOR ALL TO %I USING (true) WITH CHECK (true)',
      r.tablename, v_owner);

    -- Tabela real existente mas fora da matriz conhecida (ex.:
    -- banca_daily_ledger/banca_audit_logs se existirem no remoto):
    -- leitura mínima admin/auditor, nenhuma escrita direta.
    IF NOT (r.tablename = ANY (v_handled)) THEN
      EXECUTE format('DROP POLICY IF EXISTS "0004_admin_auditor_select" ON public.%I', r.tablename);
      EXECUTE format(
        'CREATE POLICY "0004_admin_auditor_select" ON public.%I '
        'FOR SELECT TO authenticated '
        'USING (public.is_auditor_or_admin(auth.uid()))', r.tablename);
      EXECUTE format('GRANT SELECT ON TABLE public.%I TO authenticated', r.tablename);
      RAISE NOTICE '0004: tabela % fora da matriz conhecida; '
        'aplicada leitura admin/auditor e RLS forçada. Revisar no inventário.',
        r.tablename;
    END IF;
  END LOOP;
END $$;

-- Remove policies públicas/amplas de 0000 (substituídas abaixo).
DROP POLICY IF EXISTS "public read draws" ON public.draws;
DROP POLICY IF EXISTS "public read lottery types" ON public.lottery_types;
DROP POLICY IF EXISTS "staff read tickets" ON public.tickets;
DROP POLICY IF EXISTS "staff read audit" ON public.audit_logs;
DROP POLICY IF EXISTS "staff read settings" ON public.system_settings;
DROP POLICY IF EXISTS "staff read retailers" ON public.retailers;
DROP POLICY IF EXISTS "staff read terminals" ON public.terminals;
DROP POLICY IF EXISTS "staff read heartbeats" ON public.terminal_heartbeats;
DROP POLICY IF EXISTS "own profile read" ON public.profiles;
DROP POLICY IF EXISTS "own profile write" ON public.profiles;
DROP POLICY IF EXISTS "own roles read" ON public.user_roles;

-- Matriz mínima (ver docs/DATABASE.md para a tabela completa):
--  * staff (OPERATOR/RETAILER/AUDITOR/ADMIN/SUPER_ADMIN) lê o operacional;
--  * admin/auditor lê o sensível; auditor nunca escreve;
--  * admin escreve configuração; bilhete/auditoria/concurso só via RPC;
--  * papéis só SUPER_ADMIN altera.
DO $$
DECLARE
  t TEXT;
  staff_read TEXT[] := ARRAY['retailers','terminals','lottery_types','draws'];
  admin_auditor_read TEXT[] := ARRAY[
    'terminal_heartbeats','audit_logs','system_settings',
    'terminal_commissions','recolhes','linhas'
  ];
  admin_write TEXT[] := ARRAY[
    'retailers','terminals','lottery_types','system_settings',
    'terminal_commissions','recolhes','linhas'
  ];
BEGIN
  FOREACH t IN ARRAY staff_read LOOP
    EXECUTE format('DROP POLICY IF EXISTS "0004_staff_select" ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY "0004_staff_select" ON public.%I FOR SELECT '
      'TO authenticated USING (public.is_staff(auth.uid()))', t);
    EXECUTE format('GRANT SELECT ON TABLE public.%I TO authenticated', t);
  END LOOP;

  FOREACH t IN ARRAY admin_auditor_read LOOP
    EXECUTE format('DROP POLICY IF EXISTS "0004_admin_auditor_select" ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY "0004_admin_auditor_select" ON public.%I FOR SELECT '
      'TO authenticated USING (public.is_auditor_or_admin(auth.uid()))', t);
    EXECUTE format('GRANT SELECT ON TABLE public.%I TO authenticated', t);
  END LOOP;

  FOREACH t IN ARRAY admin_write LOOP
    EXECUTE format('DROP POLICY IF EXISTS "0004_admin_insert" ON public.%I', t);
    EXECUTE format('DROP POLICY IF EXISTS "0004_admin_update" ON public.%I', t);
    EXECUTE format('DROP POLICY IF EXISTS "0004_admin_delete" ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY "0004_admin_insert" ON public.%I FOR INSERT '
      'TO authenticated WITH CHECK (public.is_admin(auth.uid()))', t);
    EXECUTE format(
      'CREATE POLICY "0004_admin_update" ON public.%I FOR UPDATE '
      'TO authenticated USING (public.is_admin(auth.uid())) '
      'WITH CHECK (public.is_admin(auth.uid()))', t);
    EXECUTE format(
      'CREATE POLICY "0004_admin_delete" ON public.%I FOR DELETE '
      'TO authenticated USING (public.is_admin(auth.uid()))', t);
    EXECUTE format(
      'GRANT INSERT, UPDATE, DELETE ON TABLE public.%I TO authenticated', t);
  END LOOP;
END $$;

-- profiles: próprio ou admin/auditor lê; próprio ou admin atualiza;
-- criar/apagar é ato administrativo.
DROP POLICY IF EXISTS "0004_profiles_select" ON public.profiles;
CREATE POLICY "0004_profiles_select" ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_auditor_or_admin(auth.uid()));
DROP POLICY IF EXISTS "0004_profiles_insert" ON public.profiles;
CREATE POLICY "0004_profiles_insert" ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (public.is_admin(auth.uid()));
DROP POLICY IF EXISTS "0004_profiles_update_own" ON public.profiles;
CREATE POLICY "0004_profiles_update_own" ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());
DROP POLICY IF EXISTS "0004_profiles_update_admin" ON public.profiles;
CREATE POLICY "0004_profiles_update_admin" ON public.profiles FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
DROP POLICY IF EXISTS "0004_profiles_delete" ON public.profiles;
CREATE POLICY "0004_profiles_delete" ON public.profiles FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;

-- user_roles: leitura própria ou admin/auditor; escrita só SUPER_ADMIN
-- (ADMIN não se autopromove nem promove terceiros).
DROP POLICY IF EXISTS "0004_user_roles_select" ON public.user_roles;
CREATE POLICY "0004_user_roles_select" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_auditor_or_admin(auth.uid()));
DROP POLICY IF EXISTS "0004_user_roles_insert" ON public.user_roles;
CREATE POLICY "0004_user_roles_insert" ON public.user_roles FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'SUPER_ADMIN'));
DROP POLICY IF EXISTS "0004_user_roles_update" ON public.user_roles;
CREATE POLICY "0004_user_roles_update" ON public.user_roles FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'SUPER_ADMIN'))
  WITH CHECK (public.has_role(auth.uid(), 'SUPER_ADMIN'));
DROP POLICY IF EXISTS "0004_user_roles_delete" ON public.user_roles;
CREATE POLICY "0004_user_roles_delete" ON public.user_roles FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'SUPER_ADMIN'));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_roles TO authenticated;

-- tickets: admin/auditor lê tudo; operador lê os próprios. Sem escrita
-- direta para ninguém (emissão/apuração só via função SECURITY DEFINER).
DROP POLICY IF EXISTS "0004_tickets_select" ON public.tickets;
CREATE POLICY "0004_tickets_select" ON public.tickets FOR SELECT TO authenticated
  USING (public.is_auditor_or_admin(auth.uid()) OR operator_id = auth.uid());
REVOKE INSERT, UPDATE, DELETE ON public.tickets FROM authenticated;
GRANT SELECT ON public.tickets TO authenticated;

-- draws/audit_logs/terminal_heartbeats: sem escrita direta.
REVOKE INSERT, UPDATE, DELETE ON public.draws FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.audit_logs FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.terminal_heartbeats FROM authenticated;

-- banca_cambistas: admin/auditor lê (só colunas seguras), admin escreve.
-- senha_texto/senha_hash: nenhum privilégio de coluna para
-- anon/authenticated/PUBLIC. INSERT/UPDATE de senha_texto é permitido
-- apenas como entrada para o trigger hashear (nunca leitura).
DROP POLICY IF EXISTS "0004_cambistas_select" ON public.banca_cambistas;
CREATE POLICY "0004_cambistas_select" ON public.banca_cambistas FOR SELECT TO authenticated
  USING (public.is_auditor_or_admin(auth.uid()));
DROP POLICY IF EXISTS "0004_cambistas_insert" ON public.banca_cambistas;
CREATE POLICY "0004_cambistas_insert" ON public.banca_cambistas FOR INSERT TO authenticated
  WITH CHECK (public.is_admin(auth.uid()));
DROP POLICY IF EXISTS "0004_cambistas_update" ON public.banca_cambistas;
CREATE POLICY "0004_cambistas_update" ON public.banca_cambistas FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
DROP POLICY IF EXISTS "0004_cambistas_delete" ON public.banca_cambistas;
CREATE POLICY "0004_cambistas_delete" ON public.banca_cambistas FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()));
REVOKE ALL ON TABLE public.banca_cambistas FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, usuario, nome_completo, status, terminal_id, created_at)
  ON public.banca_cambistas TO authenticated;
GRANT INSERT (usuario, nome_completo, status, senha_texto, terminal_id)
  ON public.banca_cambistas TO authenticated;
GRANT UPDATE (usuario, nome_completo, status, senha_texto, terminal_id)
  ON public.banca_cambistas TO authenticated;
GRANT DELETE ON public.banca_cambistas TO authenticated;

-- Sequências: nenhum acesso anon/PUBLIC (inserts são via definer/dono).
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN
    SELECT sequence_name FROM information_schema.sequences
    WHERE sequence_schema = 'public'
  LOOP
    EXECUTE format('REVOKE ALL ON SEQUENCE public.%I FROM PUBLIC, anon',
                   r.sequence_name);
  END LOOP;
END $$;

-- Privilégios de coluna concedidos a anon/PUBLIC no remoto (drift)
-- sobrevivem ao REVOKE de tabela; remover explicitamente.
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN
    SELECT table_name, column_name, privilege_type
    FROM information_schema.column_privileges
    WHERE table_schema = 'public' AND grantee IN ('anon', 'PUBLIC')
  LOOP
    EXECUTE format('REVOKE %s (%I) ON TABLE public.%I FROM PUBLIC, anon',
                   r.privilege_type, r.column_name, r.table_name);
  END LOOP;
END $$;

-- ---------- 8. Funções: revogar PUBLIC/anon, liberar só o necessário ----------
-- Em 0000/0001 nenhuma função revogou o EXECUTE padrão de PUBLIC:
-- anon executava inclusive auto_close_draws e as funções de sorteio
-- (mitigado só pelas checagens internas de papel, quando existiam).
DO $$
DECLARE
  r RECORD;
  v_allow TEXT[] := ARRAY[
    'has_role','is_admin','is_staff','is_auditor_or_admin',
    'create_ticket','create_ticket_v2','lock_draw','execute_draw',
    'terminal_heartbeat','set_printer_sdk','set_terminal_status',
    'create_draw','auto_close_draws','verify_ticket',
    'verify_cambista_login'
  ];
BEGIN
  FOR r IN
    SELECT p.oid, p.proname
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prokind IN ('f','p')
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon',
                   r.oid::regprocedure);
    IF r.proname = ANY (v_allow) THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated',
                     r.oid::regprocedure);
    ELSE
      -- Internas (validate_bet, sha256_hex, secure_rand_int, triggers)
      -- e não auditadas (ex.: force_save_result, se existir no remoto:
      -- "forçar resultado" ignora a máquina de estados e fica restrito
      -- ao dono/service_role até auditoria do corpo — docs/DATABASE.md).
      EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM authenticated',
                     r.oid::regprocedure);
      RAISE NOTICE '0004: EXECUTE revogado de authenticated em % '
        '(função interna ou não auditada).', r.oid::regprocedure;
    END IF;
  END LOOP;
END $$;

-- Objetos futuros criados pelo papel da migration não nascem públicos.
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon;

-- ---------- 9. Pós-condições esperadas (conferir após aplicar) ----------
--   * anon: sem SELECT em draws/lottery_types/tickets/... e sem
--     EXECUTE em verify_ticket/create_ticket/lock_draw/execute_draw.
--   * authenticated sem papel: não lê tabelas operacionais/sensíveis.
--   * AUDITOR: lê sensível, não escreve nada.
--   * ADMIN: escreve configuração, não altera user_roles nem bilhetes.
--   * Novo cadastro auth: sem profile/papel automáticos.
--   * banca_cambistas: senha_texto ilegível; novas senhas só em hash.
-- Consultas de verificação prontas em docs/DATABASE.md.
DO $$
BEGIN
  RAISE NOTICE '0004 aplicada: revisar avisos acima (tabelas fora da '
    'matriz, funções revogadas, FKs/índices não criados) e rodar as '
    'consultas de verificação de docs/DATABASE.md.';
END $$;
