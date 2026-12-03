-- ============================================================
-- 20261202000004_perfil_automatico.sql
-- A2: o perfil (tabela clientes) é criado pelo próprio banco junto com a conta.
-- Antes o navegador criava a conta e depois o perfil, em duas etapas: se a
-- segunda falhasse, ficava uma conta sem perfil (3 casos em produção).
--
-- O cadastro envia nome e WhatsApp em options.data do signUp, que o Supabase
-- grava em auth.users.raw_user_meta_data. Esses dados são usados SOMENTE para
-- preencher o perfil — nunca para dar permissões (a administradora é definida
-- pelo e-mail do token, em public.eh_admin()).
-- ============================================================

create or replace function public.criar_perfil_cliente()
returns trigger
language plpgsql
security definer   -- precisa gravar em public.clientes durante o cadastro
set search_path = ''
as $$
declare
  v_nome     text := trim(coalesce(new.raw_user_meta_data ->> 'nome', ''));
  v_whatsapp text := trim(coalesce(new.raw_user_meta_data ->> 'whatsapp', ''));
begin
  -- Contas criadas sem esses dados (ex.: a conta da Ju, criada pelo painel do
  -- Supabase) ficam sem perfil, como hoje. O site pede para completar o cadastro.
  if length(v_nome) >= 2 and public.whatsapp_valido(v_whatsapp) then
    insert into public.clientes (id, nome, whatsapp)
    values (new.id, v_nome, v_whatsapp)
    on conflict (id) do nothing;  -- nunca sobrescreve um perfil existente
  end if;
  return new;
end;
$$;

revoke all on function public.criar_perfil_cliente() from public, anon, authenticated;

create trigger ao_criar_usuario
  after insert on auth.users
  for each row execute function public.criar_perfil_cliente();
