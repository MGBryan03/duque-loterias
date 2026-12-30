-- =========================================================
-- 0005 — Administrador único configurável por ambiente
-- =========================================================
-- NÃO aplicada em remoto/produção por este arquivo.
--
-- Regra: existe no máximo UM e-mail administrador por ambiente. Ele é
-- configurado em public.sole_admin_allowlist (singleton), nunca em
-- código e nunca com senha. Desenvolvimento/teste pode usar a conta
-- de suporte simulando o cliente (drizzle/seeds/dev_admin_allowlist.sql);
-- produção deve definir o e-mail próprio do cliente antes da abertura,
-- via public.set_sole_admin_email(...) executado por service_role/SQL
-- controlado ou pelo administrador único atual.
--
-- A migration nasce fail-closed: sem allowlist configurada, nenhum
-- usuário é ADMIN/SUPER_ADMIN e papéis administrativos antigos são
-- revogados. Configure a allowlist na mesma janela de manutenção da
-- aplicação (inventário + backup validados antes; ver docs/SECURITY.md).
-- Papéis não administrativos (OPERATOR/AUDITOR/RETAILER/USER) não são
-- apagados, mas nunca concedem função administrativa.
-- =========================================================

-- ---------- 1. Allowlist singleton (sem acesso direto do cliente) ----------
CREATE TABLE IF NOT EXISTS public.sole_admin_allowlist (
  id BOOLEAN PRIMARY KEY DEFAULT true CHECK (id),
  email TEXT NOT NULL UNIQUE
    CHECK (email = lower(btrim(email)))
    CHECK (email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  updated_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.sole_admin_allowlist ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sole_admin_allowlist FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sole_admin_allowlist FROM PUBLIC, anon, authenticated;

-- Funções SECURITY DEFINER abaixo rodam como dono; FORCE RLS exige policy
-- explícita para esse papel. Isso não abre PostgREST para anon/authenticated.
DO $$
BEGIN
  EXECUTE 'DROP POLICY IF EXISTS "0005_owner_definer_access" '
    || 'ON public.sole_admin_allowlist';
  EXECUTE format(
    'CREATE POLICY "0005_owner_definer_access" '
    || 'ON public.sole_admin_allowlist FOR ALL TO %I '
    || 'USING (true) WITH CHECK (true)', current_user);
END $$;

COMMENT ON TABLE public.sole_admin_allowlist IS
  'Singleton: único e-mail administrador do ambiente. Configurar por '
  'set_sole_admin_email; desenvolvimento e produção têm valores próprios.';

-- ---------- 2. Helpers de identidade administrativa ----------
CREATE OR REPLACE FUNCTION public.sole_admin_email()
RETURNS TEXT
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT email FROM public.sole_admin_allowlist WHERE id;
$$;

CREATE OR REPLACE FUNCTION public.is_sole_admin_user(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT _user_id IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.sole_admin_allowlist a
    JOIN auth.users u ON lower(btrim(u.email)) = a.email
    WHERE a.id
      AND u.id = _user_id
      AND u.email_confirmed_at IS NOT NULL
  );
$$;

-- Conta allowlist ainda não confirmada pode receber as linhas de papel,
-- mas só exerce admin depois da confirmação do e-mail (acima).
CREATE OR REPLACE FUNCTION public.is_allowlisted_admin_account(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT _user_id IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.sole_admin_allowlist a
    JOIN auth.users u ON lower(btrim(u.email)) = a.email
    WHERE a.id AND u.id = _user_id
  );
$$;

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE
    -- Administrador único confirmado tem todas as funções/papéis.
    WHEN public.is_sole_admin_user(_user_id) THEN true
    -- Linha antiga de ADMIN/SUPER_ADMIN de qualquer outra conta não vale.
    WHEN _role IN ('ADMIN', 'SUPER_ADMIN') THEN false
    ELSE EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = _user_id AND role = _role
    )
  END;
$$;

CREATE OR REPLACE FUNCTION public.is_admin(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT public.is_sole_admin_user(_user_id);
$$;

CREATE OR REPLACE FUNCTION public.is_staff(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT public.is_sole_admin_user(_user_id) OR EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id
      AND role IN ('OPERATOR', 'AUDITOR', 'RETAILER')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_auditor_or_admin(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT public.is_sole_admin_user(_user_id) OR EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = 'AUDITOR'
  );
$$;

REVOKE EXECUTE ON FUNCTION public.sole_admin_email() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_allowlisted_admin_account(UUID)
  FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_sole_admin_user(UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.has_role(UUID, public.app_role) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_admin(UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_staff(UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_auditor_or_admin(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_sole_admin_user(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(UUID, public.app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_staff(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_auditor_or_admin(UUID) TO authenticated;

-- ---------- 3. Sincronização de papéis com a allowlist ----------
CREATE OR REPLACE FUNCTION public.sync_sole_admin_roles()
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_email TEXT;
  v_display_name TEXT;
BEGIN
  -- Revoga admin de qualquer conta fora da allowlist (inclusive quando
  -- ela ainda está vazia: fail-closed até o ambiente ser configurado).
  DELETE FROM public.user_roles r
  WHERE r.role IN ('ADMIN', 'SUPER_ADMIN')
    AND NOT public.is_allowlisted_admin_account(r.user_id);

  SELECT u.id, lower(btrim(u.email)),
         COALESCE(u.raw_user_meta_data ->> 'display_name',
                  split_part(u.email, '@', 1))
    INTO v_user_id, v_email, v_display_name
  FROM public.sole_admin_allowlist a
  JOIN auth.users u ON lower(btrim(u.email)) = a.email
  WHERE a.id
  LIMIT 1;

  -- Conta ainda não existe: nada a vincular agora. O trigger em
  -- auth.users vincula quando ela for criada/confirmada.
  IF v_user_id IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.profiles (id, email, display_name)
  VALUES (v_user_id, v_email, v_display_name)
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        display_name = COALESCE(public.profiles.display_name,
                                EXCLUDED.display_name);

  INSERT INTO public.user_roles (user_id, role)
  VALUES (v_user_id, 'SUPER_ADMIN'), (v_user_id, 'ADMIN')
  ON CONFLICT (user_id, role) DO NOTHING;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.sync_sole_admin_roles()
  FROM PUBLIC, anon, authenticated;

-- Troca segura do administrador único. Quem pode chamar:
--   * service_role / SQL direto controlado (provisionamento e produção);
--   * o administrador único atual confirmado (rotação assistida).
-- Usuário comum, anon e admin antigo fora da allowlist: negado.
-- A senha da nova conta é definida pelo cliente no provedor de auth;
-- esta função nunca recebe, grava ou devolve senha.
CREATE OR REPLACE FUNCTION public.set_sole_admin_email(_email TEXT)
RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_email TEXT := lower(btrim(COALESCE(_email, '')));
BEGIN
  IF NOT (
    auth.role() = 'service_role'
    OR (auth.uid() IS NULL AND auth.role() IS NULL)
    OR public.is_sole_admin_user(auth.uid())
  ) THEN
    RAISE EXCEPTION 'FORBIDDEN: somente service_role/SQL controlado ou o administrador único atual';
  END IF;

  IF v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN
    RAISE EXCEPTION 'INVALID_EMAIL';
  END IF;

  INSERT INTO public.sole_admin_allowlist (id, email, updated_by)
  VALUES (true, v_email, auth.uid())
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        updated_by = EXCLUDED.updated_by,
        updated_at = now();

  PERFORM public.sync_sole_admin_roles();
  RETURN v_email;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.set_sole_admin_email(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_sole_admin_email(TEXT) TO authenticated;
COMMENT ON FUNCTION public.set_sole_admin_email(TEXT) IS
  'Define/roda o único e-mail administrador do ambiente. Produção: '
  'e-mail próprio do cliente, definido via service_role/SQL controlado '
  'ou pelo admin único atual. Nunca recebe senha.';

-- ---------- 4. Guard em user_roles ----------
-- Nem service_role desavisado nem o próprio admin criam um segundo
-- admin, removem o admin único ou o rebaixam. A rotação legítima passa
-- por set_sole_admin_email, que troca a allowlist antes de sincronizar.
CREATE OR REPLACE FUNCTION public.guard_sole_admin_roles()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.role IN ('ADMIN', 'SUPER_ADMIN')
       AND NOT public.is_allowlisted_admin_account(NEW.user_id) THEN
      RAISE EXCEPTION 'SOLE_ADMIN_ONLY: papel administrativo só para o e-mail da allowlist';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.role IN ('ADMIN', 'SUPER_ADMIN')
       AND NOT public.is_allowlisted_admin_account(NEW.user_id) THEN
      RAISE EXCEPTION 'SOLE_ADMIN_ONLY: papel administrativo só para o e-mail da allowlist';
    END IF;
    IF OLD.role IN ('ADMIN', 'SUPER_ADMIN')
       AND public.is_allowlisted_admin_account(OLD.user_id)
       AND NOT (
         NEW.user_id = OLD.user_id
         AND NEW.role IN ('ADMIN', 'SUPER_ADMIN')
       ) THEN
      RAISE EXCEPTION 'SOLE_ADMIN_PROTECTED: use set_sole_admin_email para rotacionar';
    END IF;
    RETURN NEW;
  END IF;

  -- DELETE
  IF OLD.role IN ('ADMIN', 'SUPER_ADMIN')
     AND public.is_allowlisted_admin_account(OLD.user_id) THEN
    RAISE EXCEPTION 'SOLE_ADMIN_PROTECTED: use set_sole_admin_email para rotacionar';
  END IF;
  RETURN OLD;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.guard_sole_admin_roles()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_user_roles_sole_admin_guard ON public.user_roles;
CREATE TRIGGER trg_user_roles_sole_admin_guard
  BEFORE INSERT OR UPDATE OR DELETE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.guard_sole_admin_roles();

-- ---------- 5. Vínculo automático da conta allowlist ----------
-- Sem bootstrap para ninguém: cadastro comum não ganha papel/profile.
-- Só a conta cujo e-mail confere com a allowlist do ambiente é vinculada
-- (criação, confirmação ou troca de e-mail para o endereço configurado).
-- Se a conta deixar de conferir, os papéis admin dela são revogados.
CREATE OR REPLACE FUNCTION public.sync_sole_admin_on_auth_user()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.user_roles WHERE user_id = OLD.id;
    RETURN OLD;
  END IF;

  IF lower(btrim(COALESCE(NEW.email, ''))) =
       COALESCE(public.sole_admin_email(), '') THEN
    PERFORM public.sync_sole_admin_roles();
  ELSIF TG_OP = 'UPDATE'
        AND lower(btrim(COALESCE(OLD.email, ''))) =
            COALESCE(public.sole_admin_email(), '') THEN
    DELETE FROM public.user_roles
    WHERE user_id = OLD.id AND role IN ('ADMIN', 'SUPER_ADMIN');
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.sync_sole_admin_on_auth_user()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP TRIGGER IF EXISTS trg_auth_user_sole_admin_sync ON auth.users;
CREATE TRIGGER trg_auth_user_sole_admin_sync
  AFTER INSERT OR UPDATE OF email, email_confirmed_at OR DELETE ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.sync_sole_admin_on_auth_user();

-- Aplica a regra aos papéis já existentes (revoga admins fora da
-- allowlist; vincula a conta configurada se ela já existir).
SELECT public.sync_sole_admin_roles();

-- ---------- 6. Pós-condições esperadas ----------
--   * Allowlist vazia: is_admin/has_role admin = false para todos.
--   * Allowlist configurada + conta confirmada: só ela é admin e tem
--     SUPER_ADMIN+ADMIN; qualquer outra linha admin é revogada/bloqueada.
--   * INSERT/DELETE manual de papel admin fora da rotação: exceção.
--   * Troca de ambiente: set_sole_admin_email + SOLE_ADMIN_EMAIL (Go) +
--     VITE_SOLE_ADMIN_EMAIL (web) sempre com o mesmo e-mail.
DO $$
BEGIN
  IF public.sole_admin_email() IS NULL THEN
    RAISE WARNING '0005: allowlist vazia (fail-closed). Configure o '
      'administrador do ambiente com set_sole_admin_email antes de abrir '
      'o portal. Desenvolvimento: drizzle/seeds/dev_admin_allowlist.sql.';
  END IF;
END $$;
