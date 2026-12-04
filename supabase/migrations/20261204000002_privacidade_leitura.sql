-- ============================================================
-- 20261204000002_privacidade_leitura.sql
-- C1 (parte 2 de 2): cada cliente lê só os PRÓPRIOS agendamentos;
-- a Ju (admin) continua lendo todos. Antes, qualquer pessoa logada
-- conseguia ler nome, WhatsApp e horário de todas as clientes.
--
-- Aplicar SÓ DEPOIS que o site que usa horarios_ocupados() estiver no ar
-- (senão a versão antiga deixaria de enxergar os horários ocupados).
-- ============================================================

drop policy agendamentos_leitura on public.agendamentos;

create policy agendamentos_leitura on public.agendamentos
  for select to authenticated
  using (auth.uid() = cliente_id or auth.email() = 'jrrenzetti@gmail.com');
