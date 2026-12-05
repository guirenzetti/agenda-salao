-- ============================================================
-- supabase/tests/verificar_rls.sql — confere as regras de leitura
-- da tabela agendamentos NO BANCO REAL, sem alterar nada.
-- Cada bloco abre uma transação somente leitura, finge ser uma
-- pessoa logada (role authenticated + JWT) e desfaz no final.
-- Rodar no SQL Editor do Supabase. Resultado esperado:
--   1) cliente com agendamento → vistos = os dela, de_outras = 0
--   2) conta qualquer          → vistos = 0
--   3) Ju (admin)              → vistos = total da tabela
--      e horarios_ocupados()   → funciona (devolve linhas ou 0)
-- ============================================================

-- 1) Uma cliente que tenha agendamento
begin read only;
select set_config('request.jwt.claims', json_build_object(
  'sub', (select cliente_id from public.agendamentos where cliente_id is not null limit 1),
  'email', 'cliente@exemplo', 'role', 'authenticated')::text, true);
select current_setting('request.jwt.claims', true)::json ->> 'sub' as cliente_simulada;
set local role authenticated;
select '1) cliente' as quem, count(*) as vistos,
       count(*) filter (where cliente_id::text <> current_setting('request.jwt.claims', true)::json ->> 'sub') as de_outras
from public.agendamentos;
rollback;

-- 2) Uma conta qualquer, sem agendamentos
begin read only;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","email":"qualquer@exemplo.com","role":"authenticated"}', true);
set local role authenticated;
select '2) conta qualquer' as quem, count(*) as vistos from public.agendamentos;
rollback;

-- 3) A Ju
begin read only;
select set_config('request.jwt.claims', json_build_object(
  'sub', (select id from auth.users where email = 'jrrenzetti@gmail.com'),
  'email', 'jrrenzetti@gmail.com', 'role', 'authenticated')::text, true);
set local role authenticated;
select '3) Ju' as quem, count(*) as vistos,
       (select count(*) from public.horarios_ocupados(current_date + 1, null)) as horarios_ocupados_amanha
from public.agendamentos;
rollback;

-- Total real, para comparar com o bloco 3
select 'total na tabela' as quem, count(*) from public.agendamentos;
