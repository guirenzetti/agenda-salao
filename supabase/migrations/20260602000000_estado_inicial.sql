-- ============================================================
-- 20260602000000_estado_inicial.sql
-- Estrutura do banco de produção ANTES das correções da auditoria
-- (levantada do banco real em 2026-12-02).
--
-- ATENÇÃO: NÃO aplicar em produção — lá esta estrutura já existe.
-- Serve para recriar o mesmo ponto de partida em ambientes novos
-- (ex.: o projeto de testes) e aplicar as migrations seguintes.
-- ============================================================

create table if not exists public.clientes (
  id         uuid primary key references auth.users(id) on delete cascade,
  nome       text not null,
  whatsapp   text not null,
  created_at timestamptz default now()
);

create table if not exists public.agendamentos (
  id               uuid primary key default gen_random_uuid(),
  cliente_id       uuid references public.clientes(id),
  nome_cliente     text not null,
  whatsapp         text not null,
  servico_nome     text not null,
  data             date not null,
  horario          time not null,
  status           text default 'confirmado'
                   constraint agendamentos_status_check
                   check (status = any (array['pendente', 'confirmado', 'cancelado'])),
  observacoes      text,
  created_at       timestamptz default now(),
  data_original    date,
  horario_original time
);

-- Impede dois agendamentos ativos com o mesmo horário de início
create unique index if not exists agendamentos_horario_unico
  on public.agendamentos (data, horario)
  where status <> 'cancelado';

create table if not exists public.horarios_bloqueados (
  id          uuid primary key default gen_random_uuid(),
  data        date not null,
  horario     time,
  dia_inteiro boolean default false,
  motivo      text,
  created_at  timestamptz default now()
);

alter table public.clientes            enable row level security;
alter table public.agendamentos        enable row level security;
alter table public.horarios_bloqueados enable row level security;

-- Políticas exatamente como estavam em produção (inclusive as duplicadas)
create policy agendamentos_delete_admin on public.agendamentos
  for delete using (auth.email() = 'jrrenzetti@gmail.com');
create policy agendamentos_insercao on public.agendamentos
  for insert with check (auth.uid() = cliente_id);
create policy cliente_criar_agendamento on public.agendamentos
  for insert with check (auth.uid() = cliente_id);
create policy agendamentos_leitura on public.agendamentos
  for select using (auth.role() = 'authenticated');
create policy agendamentos_atualizacao on public.agendamentos
  for update using ((auth.uid() = cliente_id) or (auth.email() = 'jrrenzetti@gmail.com'));

create policy clientes_delete_admin on public.clientes
  for delete using (auth.email() = 'jrrenzetti@gmail.com');
create policy clientes_insercao on public.clientes
  for insert with check (auth.uid() = id);
create policy cliente_ver_perfil on public.clientes
  for select using (auth.uid() = id);
create policy clientes_leitura on public.clientes
  for select using ((auth.uid() = id) or (auth.email() = 'jrrenzetti@gmail.com'));
create policy clientes_atualizacao on public.clientes
  for update using ((auth.uid() = id) or (auth.email() = 'jrrenzetti@gmail.com'));

create policy bloqueios_delete on public.horarios_bloqueados
  for delete using (auth.email() = 'jrrenzetti@gmail.com');
create policy bloqueios_insercao on public.horarios_bloqueados
  for insert with check (auth.email() = 'jrrenzetti@gmail.com');
create policy bloqueios_leitura on public.horarios_bloqueados
  for select using (true);
create policy publico_ver_bloqueios on public.horarios_bloqueados
  for select using (true);
create policy bloqueios_atualizacao on public.horarios_bloqueados
  for update using (auth.email() = 'jrrenzetti@gmail.com');
