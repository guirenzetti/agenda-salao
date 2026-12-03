-- ============================================================
-- desfazer_20261202.sql
-- Reverte as migrations 20261202000001 a 20261202000005, na ordem inversa,
-- devolvendo o banco ao estado de 20260602000000_estado_inicial.sql.
--
-- Não apaga agendamentos nem perfis. Remove apenas o que as migrations criaram
-- (tabela servicos, colunas duracao_min e avisos_enviados, funções, triggers,
-- restrições e índices) e recria as políticas originais.
-- Usar somente se for necessário voltar atrás.
-- ============================================================

begin;

-- 5) avisos
drop function if exists public.marcar_aviso(uuid, text);

-- 4) perfil automático
drop trigger if exists ao_criar_usuario on auth.users;
drop function if exists public.criar_perfil_cliente();

-- 3) privacidade / políticas
drop function if exists public.horarios_ocupados(date, uuid);

drop policy if exists agendamentos_leitura      on public.agendamentos;
drop policy if exists agendamentos_insercao     on public.agendamentos;
drop policy if exists agendamentos_atualizacao  on public.agendamentos;
drop policy if exists agendamentos_delete_admin on public.agendamentos;
create policy agendamentos_delete_admin on public.agendamentos for delete using (auth.email() = 'jrrenzetti@gmail.com');
create policy agendamentos_insercao     on public.agendamentos for insert with check (auth.uid() = cliente_id);
create policy cliente_criar_agendamento on public.agendamentos for insert with check (auth.uid() = cliente_id);
create policy agendamentos_leitura      on public.agendamentos for select using (auth.role() = 'authenticated');
create policy agendamentos_atualizacao  on public.agendamentos for update using ((auth.uid() = cliente_id) or (auth.email() = 'jrrenzetti@gmail.com'));

drop policy if exists clientes_leitura      on public.clientes;
drop policy if exists clientes_insercao     on public.clientes;
drop policy if exists clientes_atualizacao  on public.clientes;
drop policy if exists clientes_delete_admin on public.clientes;
create policy clientes_delete_admin on public.clientes for delete using (auth.email() = 'jrrenzetti@gmail.com');
create policy clientes_insercao     on public.clientes for insert with check (auth.uid() = id);
create policy cliente_ver_perfil    on public.clientes for select using (auth.uid() = id);
create policy clientes_leitura      on public.clientes for select using ((auth.uid() = id) or (auth.email() = 'jrrenzetti@gmail.com'));
create policy clientes_atualizacao  on public.clientes for update using ((auth.uid() = id) or (auth.email() = 'jrrenzetti@gmail.com'));

drop policy if exists bloqueios_insercao    on public.horarios_bloqueados;
drop policy if exists bloqueios_atualizacao on public.horarios_bloqueados;
drop policy if exists bloqueios_delete      on public.horarios_bloqueados;
create policy bloqueios_delete      on public.horarios_bloqueados for delete using (auth.email() = 'jrrenzetti@gmail.com');
create policy bloqueios_insercao    on public.horarios_bloqueados for insert with check (auth.email() = 'jrrenzetti@gmail.com');
create policy publico_ver_bloqueios on public.horarios_bloqueados for select using (true);
create policy bloqueios_atualizacao on public.horarios_bloqueados for update using (auth.email() = 'jrrenzetti@gmail.com');

-- 2) validação
drop trigger if exists validar_agendamento on public.agendamentos;
drop function if exists public.validar_agendamento();
drop index if exists public.agendamentos_data_idx;
drop index if exists public.agendamentos_cliente_id_idx;
alter table public.agendamentos drop constraint if exists agendamentos_sem_sobreposicao;
alter table public.agendamentos drop constraint if exists agendamentos_duracao_positiva;
alter table public.agendamentos drop column if exists duracao_min;
alter table public.agendamentos drop column if exists avisos_enviados;
alter table public.clientes drop constraint if exists clientes_nome_preenchido;
alter table public.clientes drop constraint if exists clientes_whatsapp_valido;
drop function if exists public.whatsapp_valido(text);
drop function if exists public.eh_admin();

-- 1) catálogo
drop table if exists public.servicos;

commit;
