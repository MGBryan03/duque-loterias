-- =========================================================
-- FASE 1 + 2: base, RBAC, revendedores, terminais,
-- modalidades, concursos, bilhetes, auditoria
-- Todos os timestamps em UTC (timestamptz).
-- =========================================================

CREATE TYPE public.app_role AS ENUM ('SUPER_ADMIN','ADMIN','OPERATOR','RETAILER','AUDITOR','USER');
CREATE TYPE public.draw_status AS ENUM ('OPEN','CLOSING','CLOSED','DRAWING','DRAWN','CANCELLED');
CREATE TYPE public.terminal_status AS ENUM ('ONLINE','OFFLINE','DEGRADED','BLOCKED');
CREATE TYPE public.ticket_status AS ENUM ('ISSUED','CANCELLED','WINNER','LOSER');

-- ---------- updated_at helper ----------
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

-- ---------- profiles ----------
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY,
  email TEXT,
  display_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ---------- user_roles ----------
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role);
$$;

CREATE OR REPLACE FUNCTION public.is_admin(_user_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles
                 WHERE user_id = _user_id AND role IN ('ADMIN','SUPER_ADMIN'));
$$;

CREATE OR REPLACE FUNCTION public.is_staff(_user_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles
                 WHERE user_id = _user_id
                   AND role IN ('ADMIN','SUPER_ADMIN','OPERATOR','AUDITOR','RETAILER'));
$$;

CREATE POLICY "own profile read" ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY "own profile write" ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid());
CREATE POLICY "own roles read" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()));

-- primeiro usuário vira SUPER_ADMIN; demais viram OPERATOR
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_count INT;
BEGIN
  INSERT INTO public.profiles (id, email, display_name)
  VALUES (NEW.id, NEW.email, COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email,'@',1)))
  ON CONFLICT (id) DO NOTHING;

  SELECT count(*) INTO v_count FROM public.user_roles;
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, CASE WHEN v_count = 0 THEN 'SUPER_ADMIN'::public.app_role ELSE 'OPERATOR'::public.app_role END)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END; $$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ---------- retailers ----------
CREATE TABLE public.retailers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  document TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','SUSPENDED','INACTIVE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.retailers TO authenticated;
GRANT ALL ON public.retailers TO service_role;
ALTER TABLE public.retailers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read retailers" ON public.retailers FOR SELECT TO authenticated
  USING (public.is_staff(auth.uid()));
CREATE TRIGGER trg_retailers_updated BEFORE UPDATE ON public.retailers
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ---------- terminals ----------
CREATE TABLE public.terminals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  retailer_id UUID NOT NULL REFERENCES public.retailers(id) ON DELETE RESTRICT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  device_id TEXT UNIQUE,
  status public.terminal_status NOT NULL DEFAULT 'OFFLINE',
  last_seen_at TIMESTAMPTZ,
  last_sale_at TIMESTAMPTZ,
  latency_ms INTEGER,
  firmware_version TEXT,
  app_version TEXT,
  sdk_code TEXT NOT NULL DEFAULT 'COMPROVANTE_PADRAO',
  printer_status TEXT NOT NULL DEFAULT 'UNKNOWN',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_terminals_retailer ON public.terminals(retailer_id);
CREATE INDEX idx_terminals_status ON public.terminals(status);
GRANT SELECT ON public.terminals TO authenticated;
GRANT ALL ON public.terminals TO service_role;
ALTER TABLE public.terminals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read terminals" ON public.terminals FOR SELECT TO authenticated
  USING (public.is_staff(auth.uid()));
CREATE TRIGGER trg_terminals_updated BEFORE UPDATE ON public.terminals
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.terminal_heartbeats (
  id BIGSERIAL PRIMARY KEY,
  terminal_id UUID NOT NULL REFERENCES public.terminals(id) ON DELETE CASCADE,
  latency_ms INTEGER,
  printer_status TEXT,
  app_version TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_heartbeats_terminal_time ON public.terminal_heartbeats(terminal_id, created_at DESC);
GRANT SELECT ON public.terminal_heartbeats TO authenticated;
GRANT ALL ON public.terminal_heartbeats TO service_role;
ALTER TABLE public.terminal_heartbeats ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read heartbeats" ON public.terminal_heartbeats FOR SELECT TO authenticated
  USING (public.is_staff(auth.uid()));

-- ---------- lottery_types (modalidades configuráveis) ----------
CREATE TABLE public.lottery_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  engine TEXT NOT NULL CHECK (engine IN ('NUMERIC_SELECT','TRADITIONAL')),
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  min_amount NUMERIC(14,2) NOT NULL DEFAULT 1.00,
  max_amount NUMERIC(14,2) NOT NULL DEFAULT 1000.00,
  active BOOLEAN NOT NULL DEFAULT true,
  legally_authorized BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.lottery_types TO authenticated;
GRANT SELECT ON public.lottery_types TO anon;
GRANT ALL ON public.lottery_types TO service_role;
ALTER TABLE public.lottery_types ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read lottery types" ON public.lottery_types FOR SELECT TO anon, authenticated
  USING (active);
CREATE TRIGGER trg_lottery_types_updated BEFORE UPDATE ON public.lottery_types
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ---------- draws ----------
CREATE TABLE public.draws (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lottery_type_id UUID NOT NULL REFERENCES public.lottery_types(id) ON DELETE RESTRICT,
  code TEXT NOT NULL UNIQUE,
  start_at TIMESTAMPTZ NOT NULL,
  close_at TIMESTAMPTZ NOT NULL,
  draw_at TIMESTAMPTZ NOT NULL,
  status public.draw_status NOT NULL DEFAULT 'OPEN',
  result JSONB,
  result_hash TEXT,
  tickets_hash TEXT,
  locked_at TIMESTAMPTZ,
  drawn_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT draw_window CHECK (start_at < close_at AND close_at <= draw_at),
  CONSTRAINT drawn_requires_result CHECK (status <> 'DRAWN' OR (result IS NOT NULL AND result_hash IS NOT NULL))
);
CREATE INDEX idx_draws_status_drawat ON public.draws(status, draw_at);
CREATE INDEX idx_draws_type_drawat ON public.draws(lottery_type_id, draw_at);
GRANT SELECT ON public.draws TO authenticated;
GRANT SELECT ON public.draws TO anon;
GRANT ALL ON public.draws TO service_role;
ALTER TABLE public.draws ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read draws" ON public.draws FOR SELECT TO anon, authenticated USING (true);
CREATE TRIGGER trg_draws_updated BEFORE UPDATE ON public.draws
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- resultado publicado é imutável (sem novo evento de auditoria)
CREATE OR REPLACE FUNCTION public.protect_published_result()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'DRAWN' AND (NEW.result IS DISTINCT FROM OLD.result
      OR NEW.result_hash IS DISTINCT FROM OLD.result_hash
      OR NEW.tickets_hash IS DISTINCT FROM OLD.tickets_hash) THEN
    RAISE EXCEPTION 'RESULT_IMMUTABLE: resultado publicado não pode ser alterado';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_draws_protect BEFORE UPDATE ON public.draws
  FOR EACH ROW EXECUTE FUNCTION public.protect_published_result();

-- ---------- tickets ----------
CREATE TABLE public.tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  draw_id UUID NOT NULL REFERENCES public.draws(id) ON DELETE RESTRICT,
  terminal_id UUID REFERENCES public.terminals(id) ON DELETE SET NULL,
  retailer_id UUID REFERENCES public.retailers(id) ON DELETE SET NULL,
  operator_id UUID,
  ticket_number TEXT NOT NULL UNIQUE,
  verification_code TEXT NOT NULL UNIQUE,
  client_request_id TEXT NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'BRL',
  bet_data JSONB NOT NULL,
  security_hash TEXT NOT NULL,
  status public.ticket_status NOT NULL DEFAULT 'ISSUED',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uniq_idempotency UNIQUE (draw_id, client_request_id)
);
CREATE INDEX idx_tickets_draw ON public.tickets(draw_id);
CREATE INDEX idx_tickets_terminal ON public.tickets(terminal_id);
CREATE INDEX idx_tickets_created ON public.tickets(created_at DESC);
CREATE INDEX idx_tickets_hash ON public.tickets(security_hash);
GRANT SELECT ON public.tickets TO authenticated;
GRANT ALL ON public.tickets TO service_role;
ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read tickets" ON public.tickets FOR SELECT TO authenticated
  USING (public.is_staff(auth.uid()));

-- bilhetes são append-only
CREATE OR REPLACE FUNCTION public.block_ticket_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'TICKETS_APPEND_ONLY: bilhetes não podem ser alterados ou removidos diretamente';
END; $$;
CREATE TRIGGER trg_tickets_no_delete BEFORE DELETE ON public.tickets
  FOR EACH ROW EXECUTE FUNCTION public.block_ticket_mutation();

-- ---------- audit_logs (append-only) ----------
CREATE TABLE public.audit_logs (
  id BIGSERIAL PRIMARY KEY,
  event_type TEXT NOT NULL,
  actor_id UUID,
  terminal_id UUID,
  draw_id UUID,
  ticket_id UUID,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_created ON public.audit_logs(created_at DESC);
CREATE INDEX idx_audit_event ON public.audit_logs(event_type);
GRANT SELECT ON public.audit_logs TO authenticated;
GRANT ALL ON public.audit_logs TO service_role;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read audit" ON public.audit_logs FOR SELECT TO authenticated
  USING (public.is_staff(auth.uid()));
CREATE OR REPLACE FUNCTION public.block_audit_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'AUDIT_APPEND_ONLY'; END; $$;
CREATE TRIGGER trg_audit_no_update BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.block_audit_mutation();

-- ---------- system_settings ----------
CREATE TABLE public.system_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_by UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.system_settings TO authenticated;
GRANT ALL ON public.system_settings TO service_role;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read settings" ON public.system_settings FOR SELECT TO authenticated
  USING (public.is_staff(auth.uid()));

INSERT INTO public.system_settings (key, value) VALUES
  ('printer', '{"sdk_code":"COMPROVANTE_PADRAO"}'::jsonb),
  ('jurisdiction', '{"authorized":false,"notes":"Modalidades reguladas exigem autorização legal na jurisdição de implantação."}'::jsonb);
