-- ============================================================
-- 20261202000005_avisos_whatsapp.sql
-- Apoio à Edge Function notificar-ju: registra, de forma atômica, que um aviso
-- foi enviado — assim o mesmo aviso nunca é mandado duas vezes, mesmo que a
-- função seja chamada repetidamente ou ao mesmo tempo.
-- Só o servidor (service_role) pode usar.
-- ============================================================

create or replace function public.marcar_aviso(p_agendamento uuid, p_evento text)
returns boolean
language sql
set search_path = ''
as $$
  with marcado as (
    update public.agendamentos
       set avisos_enviados = array_append(avisos_enviados, p_evento)
     where id = p_agendamento
       and not (p_evento = any (avisos_enviados))
    returning 1
  )
  select exists (select 1 from marcado);
$$;

revoke all on function public.marcar_aviso(uuid, text) from public, anon, authenticated;
grant execute on function public.marcar_aviso(uuid, text) to service_role;
