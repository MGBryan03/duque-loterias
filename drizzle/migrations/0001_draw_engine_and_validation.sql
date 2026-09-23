CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- =========================================================
-- Utilidades de hash (SHA-256 canônico)
-- =========================================================
CREATE OR REPLACE FUNCTION public.sha256_hex(_input TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public, extensions AS $$
  SELECT encode(extensions.digest(_input, 'sha256'), 'hex');
$$;

-- CSPRNG: inteiro uniforme em [0, _bound) via rejection sampling
CREATE OR REPLACE FUNCTION public.secure_rand_int(_bound INT)
RETURNS INT LANGUAGE plpgsql VOLATILE SET search_path = public, extensions AS $$
DECLARE v BIGINT; limit_v BIGINT;
BEGIN
  IF _bound <= 0 THEN RAISE EXCEPTION 'INVALID_BOUND'; END IF;
  limit_v := (4294967296 / _bound) * _bound;
  LOOP
    v := ('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint;
    IF v < limit_v THEN RETURN (v % _bound)::INT; END IF;
  END LOOP;
END; $$;

-- =========================================================
-- Validação de aposta por modalidade (autoridade: backend)
-- Lança exceção com código estável em caso de recusa.
-- =========================================================
CREATE OR REPLACE FUNCTION public.validate_bet(_lottery public.lottery_types, _bet JSONB, _amount NUMERIC)
RETURNS VOID LANGUAGE plpgsql STABLE SET search_path = public AS $$
DECLARE
  cfg JSONB := _lottery.config;
  nums JSONB; n INT; cnt INT; distinct_cnt INT;
  btype TEXT; digits INT; num_txt TEXT; pos INT;
  tcfg JSONB;
BEGIN
  IF _amount < _lottery.min_amount OR _amount > _lottery.max_amount THEN
    RAISE EXCEPTION 'AMOUNT_OUT_OF_RANGE: valor fora dos limites da modalidade';
  END IF;

  IF _lottery.engine = 'NUMERIC_SELECT' THEN
    nums := _bet->'numbers';
    IF nums IS NULL OR jsonb_typeof(nums) <> 'array' THEN
      RAISE EXCEPTION 'INVALID_BET_SCHEMA: campo numbers ausente';
    END IF;
    SELECT count(*) INTO cnt FROM jsonb_array_elements(nums);
    SELECT count(DISTINCT value::text) INTO distinct_cnt FROM jsonb_array_elements(nums);
    IF cnt <> (cfg->>'select')::INT THEN
      RAISE EXCEPTION 'INVALID_SELECTION_COUNT: quantidade de dezenas incorreta';
    END IF;
    IF cnt <> distinct_cnt THEN
      RAISE EXCEPTION 'DUPLICATE_NUMBERS: dezenas duplicadas';
    END IF;
    FOR n IN SELECT (value#>>'{}')::INT FROM jsonb_array_elements(nums) LOOP
      IF n < (cfg->>'min')::INT OR n > (cfg->>'max')::INT THEN
        RAISE EXCEPTION 'NUMBER_OUT_OF_RANGE: dezena fora do intervalo permitido';
      END IF;
    END LOOP;

  ELSIF _lottery.engine = 'TRADITIONAL' THEN
    IF NOT COALESCE(_lottery.legally_authorized, false) THEN
      RAISE EXCEPTION 'MODALITY_NOT_AUTHORIZED: modalidade não habilitada para esta jurisdição';
    END IF;
    btype := _bet->>'type';
    tcfg := cfg->'types'->btype;
    IF tcfg IS NULL THEN
      RAISE EXCEPTION 'INVALID_BET_TYPE: tipo de aposta não configurado';
    END IF;
    pos := COALESCE((_bet->>'position')::INT, 1);
    IF pos < (cfg->'positions'->>'min')::INT OR pos > (cfg->'positions'->>'max')::INT THEN
      RAISE EXCEPTION 'INVALID_POSITION: posição fora do intervalo configurado';
    END IF;

    IF btype = 'GRUPO' THEN
      n := COALESCE((_bet->>'group')::INT, -1);
      IF n < (tcfg->>'min')::INT OR n > (tcfg->>'max')::INT THEN
        RAISE EXCEPTION 'INVALID_GROUP: grupo fora do intervalo configurado';
      END IF;
    ELSE
      digits := (tcfg->>'digits')::INT;
      num_txt := _bet->>'number';
      IF num_txt IS NULL OR num_txt !~ ('^[0-9]{' || digits || '}$') THEN
        RAISE EXCEPTION 'INVALID_NUMBER_FORMAT: número deve conter % dígitos', digits;
      END IF;
    END IF;
  ELSE
    RAISE EXCEPTION 'UNKNOWN_ENGINE';
  END IF;
END; $$;

-- =========================================================
-- Emissão transacional de bilhete (atômica + idempotente)
-- =========================================================
CREATE OR REPLACE FUNCTION public.create_ticket(
  _draw_id UUID,
  _terminal_id UUID,
  _bet_data JSONB,
  _amount NUMERIC,
  _client_request_id TEXT
) RETURNS public.tickets
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  d public.draws;
  lt public.lottery_types;
  term public.terminals;
  existing public.tickets;
  t public.tickets;
  new_id UUID := gen_random_uuid();
  tnum TEXT;
  vcode TEXT;
  canonical TEXT;
  hash TEXT;
  actor UUID := auth.uid();
BEGIN
  IF actor IS NULL OR NOT public.is_staff(actor) THEN
    RAISE EXCEPTION 'FORBIDDEN: usuário sem permissão de operação';
  END IF;
  IF _client_request_id IS NULL OR length(_client_request_id) < 8 THEN
    RAISE EXCEPTION 'MISSING_CLIENT_REQUEST_ID';
  END IF;

  -- idempotência
  SELECT * INTO existing FROM public.tickets
   WHERE draw_id = _draw_id AND client_request_id = _client_request_id;
  IF FOUND THEN RETURN existing; END IF;

  -- trava o concurso: o banco é a autoridade final
  SELECT * INTO d FROM public.draws WHERE id = _draw_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'DRAW_NOT_FOUND'; END IF;
  IF d.status <> 'OPEN' THEN RAISE EXCEPTION 'DRAW_CLOSED: o concurso está encerrado'; END IF;
  IF now() < d.start_at THEN RAISE EXCEPTION 'DRAW_NOT_STARTED: concurso ainda não iniciou'; END IF;
  IF now() >= d.close_at THEN RAISE EXCEPTION 'DRAW_CLOSED: o concurso está encerrado'; END IF;

  SELECT * INTO lt FROM public.lottery_types WHERE id = d.lottery_type_id;
  IF NOT lt.active THEN RAISE EXCEPTION 'MODALITY_INACTIVE'; END IF;

  SELECT * INTO term FROM public.terminals WHERE id = _terminal_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'TERMINAL_NOT_FOUND'; END IF;
  IF term.status = 'BLOCKED' THEN RAISE EXCEPTION 'TERMINAL_BLOCKED'; END IF;

  PERFORM public.validate_bet(lt, _bet_data, _amount);

  tnum := to_char(now() AT TIME ZONE 'UTC','YYYYMMDD') || '-' || upper(substr(replace(new_id::text,'-',''),1,10));
  vcode := upper(substr(encode(extensions.gen_random_bytes(6),'hex'),1,12));

  canonical := new_id::text || '|' || _draw_id::text || '|' || tnum || '|' ||
               _bet_data::text || '|' || to_char(_amount,'FM9999999990.00') || '|' ||
               COALESCE(_terminal_id::text,'') || '|' || to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  hash := public.sha256_hex(canonical);

  INSERT INTO public.tickets (id, draw_id, terminal_id, retailer_id, operator_id, ticket_number,
                              verification_code, client_request_id, amount, bet_data, security_hash, metadata)
  VALUES (new_id, _draw_id, _terminal_id, term.retailer_id, actor, tnum, vcode, _client_request_id,
          _amount, _bet_data, hash, jsonb_build_object('lottery_code', lt.code, 'sdk_code', term.sdk_code))
  RETURNING * INTO t;

  UPDATE public.terminals SET last_sale_at = now() WHERE id = _terminal_id;

  INSERT INTO public.audit_logs (event_type, actor_id, terminal_id, draw_id, ticket_id, payload)
  VALUES ('TICKET_CREATED', actor, _terminal_id, _draw_id, t.id,
          jsonb_build_object('amount', _amount, 'security_hash', hash, 'bet_data', _bet_data));

  RETURN t;
EXCEPTION WHEN unique_violation THEN
  SELECT * INTO existing FROM public.tickets
   WHERE draw_id = _draw_id AND client_request_id = _client_request_id;
  IF FOUND THEN RETURN existing; END IF;
  RAISE;
END; $$;
GRANT EXECUTE ON FUNCTION public.create_ticket(UUID,UUID,JSONB,NUMERIC,TEXT) TO authenticated;

-- =========================================================
-- Verificação pública de bilhete (dados não sensíveis)
-- =========================================================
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
   WHERE upper(t.verification_code) = upper(_verification_code);
$$;
GRANT EXECUTE ON FUNCTION public.verify_ticket(TEXT) TO anon, authenticated;

-- =========================================================
-- Motor de sorteio: travar -> hash -> sortear -> publicar
-- =========================================================
CREATE OR REPLACE FUNCTION public.lock_draw(_draw_id UUID)
RETURNS public.draws LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d public.draws; concat_hash TEXT; actor UUID := auth.uid();
BEGIN
  IF NOT public.is_admin(actor) THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  SELECT * INTO d FROM public.draws WHERE id = _draw_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'DRAW_NOT_FOUND'; END IF;
  IF d.status NOT IN ('OPEN','CLOSING') THEN RAISE EXCEPTION 'INVALID_STATE: concurso não pode ser travado'; END IF;

  SELECT COALESCE(string_agg(x.security_hash, ':' ORDER BY x.ticket_number), '')
    INTO concat_hash FROM public.tickets x WHERE x.draw_id = _draw_id AND x.status <> 'CANCELLED';

  UPDATE public.draws
     SET status = 'CLOSED', locked_at = now(),
         tickets_hash = public.sha256_hex(_draw_id::text || '|' || concat_hash)
   WHERE id = _draw_id RETURNING * INTO d;

  INSERT INTO public.audit_logs (event_type, actor_id, draw_id, payload)
  VALUES ('DRAW_LOCKED', actor, _draw_id, jsonb_build_object('tickets_hash', d.tickets_hash));
  INSERT INTO public.audit_logs (event_type, actor_id, draw_id, payload)
  VALUES ('TICKETS_HASH_CREATED', actor, _draw_id, jsonb_build_object('tickets_hash', d.tickets_hash));
  RETURN d;
END; $$;
GRANT EXECUTE ON FUNCTION public.lock_draw(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.execute_draw(_draw_id UUID)
RETURNS public.draws LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE
  d public.draws; lt public.lottery_types; actor UUID := auth.uid();
  res JSONB; picked INT[] := '{}'; k INT; c INT; total INT; sel INT; lo INT;
  prizes JSONB := '[]'::jsonb; i INT; milhar TEXT;
BEGIN
  IF NOT public.is_admin(actor) THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  SELECT * INTO d FROM public.draws WHERE id = _draw_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'DRAW_NOT_FOUND'; END IF;
  IF d.status <> 'CLOSED' THEN RAISE EXCEPTION 'INVALID_STATE: trave o concurso antes de sortear'; END IF;

  UPDATE public.draws SET status = 'DRAWING' WHERE id = _draw_id;
  INSERT INTO public.audit_logs (event_type, actor_id, draw_id, payload)
  VALUES ('DRAW_STARTED', actor, _draw_id, '{}'::jsonb);

  SELECT * INTO lt FROM public.lottery_types WHERE id = d.lottery_type_id;

  IF lt.engine = 'NUMERIC_SELECT' THEN
    lo := (lt.config->>'min')::INT;
    total := (lt.config->>'max')::INT - lo + 1;
    sel := (lt.config->>'select')::INT;
    WHILE array_length(picked,1) IS NULL OR array_length(picked,1) < sel LOOP
      k := lo + public.secure_rand_int(total);
      IF NOT (k = ANY(picked)) THEN picked := array_append(picked, k); END IF;
    END LOOP;
    SELECT array_agg(v ORDER BY v) INTO picked FROM unnest(picked) v;
    res := jsonb_build_object('game', lt.code, 'numbers', to_jsonb(picked));
  ELSE
    FOR i IN 1..(lt.config->'positions'->>'max')::INT LOOP
      milhar := lpad(public.secure_rand_int(10000)::text, 4, '0');
      prizes := prizes || jsonb_build_object(
        'position', i,
        'milhar', milhar,
        'centena', right(milhar,3),
        'dezena', right(milhar,2),
        'grupo', ((right(milhar,2)::INT + 24) % 25) + 1);
    END LOOP;
    res := jsonb_build_object('game', lt.code, 'prizes', prizes);
  END IF;

  UPDATE public.draws
     SET status = 'DRAWN', result = res, drawn_at = now(),
         result_hash = public.sha256_hex(_draw_id::text || '|' || res::text || '|' || COALESCE(tickets_hash,''))
   WHERE id = _draw_id RETURNING * INTO d;

  INSERT INTO public.audit_logs (event_type, actor_id, draw_id, payload)
  VALUES ('DRAW_GENERATED', actor, _draw_id, jsonb_build_object('result', res, 'result_hash', d.result_hash));
  INSERT INTO public.audit_logs (event_type, actor_id, draw_id, payload)
  VALUES ('RESULT_PUBLISHED', actor, _draw_id, jsonb_build_object('result_hash', d.result_hash));
  RETURN d;
END; $$;
GRANT EXECUTE ON FUNCTION public.execute_draw(UUID) TO authenticated;

-- =========================================================
-- Heartbeat de terminal
-- =========================================================
CREATE OR REPLACE FUNCTION public.terminal_heartbeat(_terminal_id UUID, _latency_ms INT, _printer_status TEXT, _app_version TEXT)
RETURNS public.terminals LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t public.terminals;
BEGIN
  IF NOT public.is_staff(auth.uid()) THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  INSERT INTO public.terminal_heartbeats (terminal_id, latency_ms, printer_status, app_version)
  VALUES (_terminal_id, _latency_ms, _printer_status, _app_version);
  UPDATE public.terminals
     SET last_seen_at = now(), latency_ms = _latency_ms,
         printer_status = COALESCE(_printer_status, printer_status),
         app_version = COALESCE(_app_version, app_version),
         status = CASE WHEN status = 'BLOCKED' THEN 'BLOCKED'
                       WHEN _latency_ms > 800 THEN 'DEGRADED' ELSE 'ONLINE' END
   WHERE id = _terminal_id RETURNING * INTO t;
  RETURN t;
END; $$;
GRANT EXECUTE ON FUNCTION public.terminal_heartbeat(UUID,INT,TEXT,TEXT) TO authenticated;

-- =========================================================
-- Configuração de SDK de impressora (somente administradores)
-- =========================================================
CREATE OR REPLACE FUNCTION public.set_printer_sdk(_terminal_id UUID, _sdk_code TEXT)
RETURNS public.terminals LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t public.terminals; actor UUID := auth.uid();
BEGIN
  IF NOT public.is_admin(actor) THEN RAISE EXCEPTION 'FORBIDDEN: apenas administradores'; END IF;
  IF _sdk_code NOT IN ('GERTEC10','SUNMI20','COMPROVANTE_PADRAO','NONE') THEN
    RAISE EXCEPTION 'INVALID_SDK_CODE';
  END IF;
  UPDATE public.terminals SET sdk_code = _sdk_code WHERE id = _terminal_id RETURNING * INTO t;
  INSERT INTO public.audit_logs (event_type, actor_id, terminal_id, payload)
  VALUES ('SDK_ACTIVATED', actor, _terminal_id, jsonb_build_object('sdk_code', _sdk_code));
  RETURN t;
END; $$;
GRANT EXECUTE ON FUNCTION public.set_printer_sdk(UUID,TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_terminal_status(_terminal_id UUID, _status public.terminal_status)
RETURNS public.terminals LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t public.terminals; actor UUID := auth.uid();
BEGIN
  IF NOT public.is_admin(actor) THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  UPDATE public.terminals SET status = _status WHERE id = _terminal_id RETURNING * INTO t;
  INSERT INTO public.audit_logs (event_type, actor_id, terminal_id, payload)
  VALUES ('CONFIG_CHANGED', actor, _terminal_id, jsonb_build_object('status', _status));
  RETURN t;
END; $$;
GRANT EXECUTE ON FUNCTION public.set_terminal_status(UUID,public.terminal_status) TO authenticated;

-- =========================================================
-- Criação de concurso (admin)
-- =========================================================
CREATE OR REPLACE FUNCTION public.create_draw(_lottery_type_id UUID, _code TEXT, _start_at TIMESTAMPTZ, _close_at TIMESTAMPTZ, _draw_at TIMESTAMPTZ)
RETURNS public.draws LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d public.draws; actor UUID := auth.uid();
BEGIN
  IF NOT public.is_admin(actor) THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  INSERT INTO public.draws (lottery_type_id, code, start_at, close_at, draw_at)
  VALUES (_lottery_type_id, _code, _start_at, _close_at, _draw_at) RETURNING * INTO d;
  INSERT INTO public.audit_logs (event_type, actor_id, draw_id, payload)
  VALUES ('CONFIG_CHANGED', actor, d.id, jsonb_build_object('action','DRAW_CREATED','code',_code));
  RETURN d;
END; $$;
GRANT EXECUTE ON FUNCTION public.create_draw(UUID,TEXT,TIMESTAMPTZ,TIMESTAMPTZ,TIMESTAMPTZ) TO authenticated;

-- fechamento automático por horário (worker/scheduler complementar)
CREATE OR REPLACE FUNCTION public.auto_close_draws()
RETURNS INT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n INT;
BEGIN
  WITH upd AS (
    UPDATE public.draws SET status = 'CLOSING'
     WHERE status = 'OPEN' AND now() >= close_at RETURNING id
  ) SELECT count(*) INTO n FROM upd;
  RETURN n;
END; $$;
GRANT EXECUTE ON FUNCTION public.auto_close_draws() TO authenticated;
