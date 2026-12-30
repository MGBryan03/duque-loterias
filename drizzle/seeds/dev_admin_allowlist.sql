-- DESENVOLVIMENTO/TESTE SOMENTE — nunca aplicar em produção.
--
-- Vincula a conta de suporte (simulando o cliente) como único admin do
-- ambiente de desenvolvimento. Idempotente e compatível com o banco
-- ANTES e DEPOIS das migrations 0004/0005:
--   * sem 0005: grava SUPER_ADMIN/ADMIN direto em user_roles e revoga
--     admin de qualquer outra conta;
--   * com 0005: usa set_sole_admin_email (allowlist + sincronização).
--
-- Pré-requisito: a conta já existir no Supabase Auth de desenvolvimento
-- (Authentication > Users). A senha NÃO fica neste arquivo nem no
-- repositório: ela é definida/rotacionada somente no provedor de auth.
--
-- Como rodar (passo único): Supabase (projeto de DESENVOLVIMENTO) >
-- SQL Editor > colar este arquivo inteiro > Run. Depois sair e entrar
-- de novo no portal.
--
-- Produção: o cliente cria o próprio e-mail/senha e o operador define
-- esse e-mail com set_sole_admin_email('<email-do-cliente>'), alinhando
-- SOLE_ADMIN_EMAIL (backend Go) e VITE_SOLE_ADMIN_EMAIL (web).
-- Ver docs/SECURITY.md, seção "Administrador único por ambiente".
DO $$
DECLARE
  v_email TEXT := 'suporte@duqueloterias.com';
  v_user_id UUID;
BEGIN
  SELECT u.id INTO v_user_id
  FROM auth.users u
  WHERE lower(btrim(u.email)) = v_email
  ORDER BY u.created_at
  LIMIT 1;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION
      'Conta % não existe no Supabase Auth deste projeto. Crie-a em Authentication > Users (projeto de desenvolvimento) e rode este seed de novo.',
      v_email;
  END IF;

  -- Conta dev criada manualmente pode estar sem confirmação de e-mail;
  -- sem isso o portal nega o admin mesmo com papel gravado.
  UPDATE auth.users
  SET email_confirmed_at = COALESCE(email_confirmed_at, now())
  WHERE id = v_user_id;

  INSERT INTO public.profiles (id, email, display_name)
  VALUES (v_user_id, v_email, split_part(v_email, '@', 1))
  ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email;

  IF to_regprocedure('public.set_sole_admin_email(text)') IS NOT NULL THEN
    PERFORM public.set_sole_admin_email(v_email);
  ELSE
    DELETE FROM public.user_roles
    WHERE role IN ('ADMIN', 'SUPER_ADMIN')
      AND user_id <> v_user_id;

    INSERT INTO public.user_roles (user_id, role)
    VALUES (v_user_id, 'SUPER_ADMIN'), (v_user_id, 'ADMIN')
    ON CONFLICT (user_id, role) DO NOTHING;
  END IF;
END $$;

-- Conferência: deve devolver SUPER_ADMIN e ADMIN para a conta dev e
-- nenhum ADMIN/SUPER_ADMIN para outra conta.
SELECT u.email, r.role
FROM public.user_roles r
JOIN auth.users u ON u.id = r.user_id
WHERE r.role IN ('ADMIN', 'SUPER_ADMIN')
ORDER BY u.email, r.role;
