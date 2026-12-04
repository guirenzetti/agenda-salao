-- ATENÇÃO (2026-12-04): a parte C1 já foi resolvida de forma independente por
-- 20261204000001_horarios_ocupados.sql e 20261204000002_privacidade_leitura.sql.
-- Antes de aplicar ESTE arquivo, troque o "create or replace function horarios_ocupados"
-- por "drop function public.horarios_ocupados(date, uuid);" seguido da nova versão
-- (o tipo de retorno muda: servico_nome → duracao_min).
-- ============================================================
-- 20261202000003_privacidade_rls.sql
-- C1: cada cliente lê só os próprios agendamentos; a Ju lê todos.
-- A disponibilidade passa a vir de uma função que não expõe dados pessoais.
-- Também remove políticas duplicadas (mesma permissão escrita duas vezes).
--
-- Observação: "(select auth.uid())" em vez de "auth.uid()" é recomendação do
-- Supabase — o valor é calculado uma vez por consulta, não uma vez por linha.
-- ============================================================

-- ── Horários ocupados, sem dados pessoais ───────────────────
-- SECURITY DEFINER: executa com permissão do dono para enxergar os agendamentos
-- de todas, mas devolve SOMENTE horário e duração (sem nome, WhatsApp, serviço ou id).
-- p_ignorar: no reagendamento, desconsidera o agendamento que está sendo movido —
-- e só funciona se ele pertencer a quem está consultando.
create or replace function public.horarios_ocupados(p_data date, p_ignorar uuid default null)
returns table (horario time, duracao_min integer)
language sql
stable
security definer
set search_path = ''
as $$
  select a.horario, a.duracao_min
    from public.agendamentos a
   where a.data = p_data
     and a.status <> 'cancelado'
     and not (p_ignorar is not null and a.id = p_ignorar and a.cliente_id = (select auth.uid()))
   order by a.horario;
$$;

revoke all on function public.horarios_ocupados(date, uuid) from public, anon;
grant execute on function public.horarios_ocupados(date, uuid) to authenticated;

-- ── agendamentos ────────────────────────────────────────────
drop policy agendamentos_leitura on public.agendamentos;
create policy agendamentos_leitura on public.agendamentos
  for select to authenticated
  using (cliente_id = (select auth.uid()) or (select public.eh_admin()));

-- cliente_criar_agendamento e agendamentos_insercao eram idênticas: fica uma
drop policy cliente_criar_agendamento on public.agendamentos;
drop policy agendamentos_insercao on public.agendamentos;
create policy agendamentos_insercao on public.agendamentos
  for insert to authenticated
  with check (cliente_id = (select auth.uid()));

drop policy agendamentos_atualizacao on public.agendamentos;
create policy agendamentos_atualizacao on public.agendamentos
  for update to authenticated
  using      (cliente_id = (select auth.uid()) or (select public.eh_admin()))
  with check (cliente_id = (select auth.uid()) or (select public.eh_admin()));

drop policy agendamentos_delete_admin on public.agendamentos;
create policy agendamentos_delete_admin on public.agendamentos
  for delete to authenticated
  using ((select public.eh_admin()));

-- ── clientes ────────────────────────────────────────────────
-- cliente_ver_perfil (uid = id) já estava contida em clientes_leitura: removida
drop policy cliente_ver_perfil on public.clientes;
drop policy clientes_leitura on public.clientes;
create policy clientes_leitura on public.clientes
  for select to authenticated
  using (id = (select auth.uid()) or (select public.eh_admin()));

drop policy clientes_insercao on public.clientes;
create policy clientes_insercao on public.clientes
  for insert to authenticated
  with check (id = (select auth.uid()));

drop policy clientes_atualizacao on public.clientes;
create policy clientes_atualizacao on public.clientes
  for update to authenticated
  using      (id = (select auth.uid()) or (select public.eh_admin()))
  with check (id = (select auth.uid()) or (select public.eh_admin()));

drop policy clientes_delete_admin on public.clientes;
create policy clientes_delete_admin on public.clientes
  for delete to authenticated
  using ((select public.eh_admin()));

-- ── horarios_bloqueados ─────────────────────────────────────
-- Leitura continua pública (só datas e horários, sem dados pessoais)
-- publico_ver_bloqueios era idêntica a bloqueios_leitura: removida
drop policy publico_ver_bloqueios on public.horarios_bloqueados;

drop policy bloqueios_insercao on public.horarios_bloqueados;
create policy bloqueios_insercao on public.horarios_bloqueados
  for insert to authenticated
  with check ((select public.eh_admin()));

drop policy bloqueios_atualizacao on public.horarios_bloqueados;
create policy bloqueios_atualizacao on public.horarios_bloqueados
  for update to authenticated
  using ((select public.eh_admin())) with check ((select public.eh_admin()));

drop policy bloqueios_delete on public.horarios_bloqueados;
create policy bloqueios_delete on public.horarios_bloqueados
  for delete to authenticated
  using ((select public.eh_admin()));
