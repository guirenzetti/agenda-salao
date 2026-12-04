-- ============================================================
-- 20261204000001_horarios_ocupados.sql
-- C1 (parte 1 de 2): função que devolve os horários ocupados de um dia
-- SEM dados pessoais — só horário e serviço (que define a duração).
-- O site passa a calcular a disponibilidade por ela, em vez de ler a
-- tabela agendamentos inteira. Não muda nenhuma permissão existente:
-- pode ser aplicada antes de o site novo ir ao ar.
--
-- SECURITY DEFINER: roda com a permissão do dono da função para enxergar
-- os agendamentos de todas, mas devolve só (horario, servico_nome).
-- p_ignorar: no reagendamento, desconsidera o agendamento que está sendo
-- movido — e só se ele for de quem está consultando.
-- ============================================================

create or replace function public.horarios_ocupados(p_data date, p_ignorar uuid default null)
returns table (horario time, servico_nome text)
language sql
stable
security definer
set search_path = ''
as $$
  select a.horario, a.servico_nome
    from public.agendamentos a
   where a.data = p_data
     and a.status <> 'cancelado'
     and not (p_ignorar is not null and a.id = p_ignorar and a.cliente_id = (select auth.uid()))
   order by a.horario;
$$;

revoke all on function public.horarios_ocupados(date, uuid) from public, anon;
grant execute on function public.horarios_ocupados(date, uuid) to authenticated;
