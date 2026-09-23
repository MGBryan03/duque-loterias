-- Dados de desenvolvimento (fictícios)
INSERT INTO public.retailers (id, name, document, status) VALUES
  ('11111111-1111-4111-8111-111111111111', 'Rede Demo Centro (FICTÍCIO)', '00.000.000/0001-00', 'ACTIVE'),
  ('22222222-2222-4222-8222-222222222222', 'Rede Demo Norte (FICTÍCIO)', '00.000.000/0002-00', 'ACTIVE');

INSERT INTO public.terminals (retailer_id, code, name, device_id, status, last_seen_at, latency_ms, firmware_version, app_version, sdk_code, printer_status)
SELECT
  CASE WHEN i <= 12 THEN '11111111-1111-4111-8111-111111111111'::uuid ELSE '22222222-2222-4222-8222-222222222222'::uuid END,
  'POS-' || lpad(i::text, 2, '0'),
  'Terminal ' || lpad(i::text, 2, '0'),
  'DEV-DEMO-' || lpad(i::text, 4, '0'),
  (CASE WHEN i % 9 = 0 THEN 'OFFLINE' WHEN i % 7 = 0 THEN 'DEGRADED' WHEN i = 13 THEN 'BLOCKED' ELSE 'ONLINE' END)::public.terminal_status,
  now() - (i || ' seconds')::interval,
  60 + (i * 37) % 900,
  '1.4.2',
  '2.0.0',
  CASE WHEN i % 3 = 0 THEN 'GERTEC10' WHEN i % 3 = 1 THEN 'SUNMI20' ELSE 'COMPROVANTE_PADRAO' END,
  CASE WHEN i % 11 = 0 THEN 'PAPER_LOW' ELSE 'READY' END
FROM generate_series(1, 20) AS i;

INSERT INTO public.lottery_types (id, code, name, engine, config, min_amount, max_amount, active, legally_authorized) VALUES
  ('aaaaaaaa-0000-4000-8000-000000000001', 'MEGA', 'Mega — 6 dezenas de 1 a 60', 'NUMERIC_SELECT',
   '{"min":1,"max":60,"select":6}'::jsonb, 2.50, 500.00, true, true),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'QUINA10', 'Quina Demo — 5 dezenas de 1 a 50', 'NUMERIC_SELECT',
   '{"min":1,"max":50,"select":5}'::jsonb, 1.50, 300.00, true, true),
  ('aaaaaaaa-0000-4000-8000-000000000003', 'BICHO', 'Modalidade Tradicional Configurável', 'TRADITIONAL',
   '{"positions":{"min":1,"max":5},"types":{"GRUPO":{"min":1,"max":25},"DEZENA":{"digits":2},"CENTENA":{"digits":3},"MILHAR":{"digits":4}}}'::jsonb,
   1.00, 200.00, true, false);

INSERT INTO public.draws (lottery_type_id, code, start_at, close_at, draw_at, status) VALUES
  ('aaaaaaaa-0000-4000-8000-000000000001', 'MEGA-' || to_char(now(),'YYYYMMDD') || '-01', now() - interval '2 hours', now() + interval '3 hours', now() + interval '3 hours 5 minutes', 'OPEN'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'QUINA10-' || to_char(now(),'YYYYMMDD') || '-01', now() - interval '1 hour', now() + interval '45 minutes', now() + interval '50 minutes', 'OPEN'),
  ('aaaaaaaa-0000-4000-8000-000000000003', 'BICHO-' || to_char(now(),'YYYYMMDD') || '-01', now() - interval '3 hours', now() + interval '90 minutes', now() + interval '95 minutes', 'OPEN'),
  ('aaaaaaaa-0000-4000-8000-000000000001', 'MEGA-' || to_char(now() - interval '1 day','YYYYMMDD') || '-01', now() - interval '26 hours', now() - interval '22 hours', now() - interval '21 hours', 'CLOSED');
