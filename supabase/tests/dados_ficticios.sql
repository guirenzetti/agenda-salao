-- ============================================================
-- dados_ficticios.sql — SOMENTE para o projeto de TESTES.
-- Cria contas e agendamentos fictícios que imitam a situação da produção
-- antes das correções (perfil com WhatsApp vazio, conta sem perfil,
-- agendamentos antigos). Nenhum dado real de cliente.
--
-- Uso (antes das migrations 20261202*): defina a senha das contas de teste na
-- mesma execução, sem gravá-la no repositório:
--   select set_config('teste.senha', '<senha do .env.teste>', false);
--   <conteúdo deste arquivo>
-- ============================================================

do $$
declare
  v_senha text := current_setting('teste.senha');
  r record;
begin
  if current_database() is null or v_senha is null or length(v_senha) < 8 then
    raise exception 'Defina teste.senha antes de rodar.';
  end if;

  for r in
    select * from (values
      ('00000000-0000-4000-8000-00000000000a'::uuid, 'jrrenzetti@gmail.com'),        -- administradora (fictícia neste projeto)
      ('00000000-0000-4000-8000-0000000000a1'::uuid, 'ana.teste@exemplo.test'),
      ('00000000-0000-4000-8000-0000000000b2'::uuid, 'bia.teste@exemplo.test'),
      ('00000000-0000-4000-8000-0000000000c3'::uuid, 'carla.teste@exemplo.test'),   -- perfil com WhatsApp vazio
      ('00000000-0000-4000-8000-0000000000d4'::uuid, 'sem.perfil@exemplo.test')     -- conta sem perfil
    ) as t(id, email)
  loop
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                            confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', r.id, 'authenticated', 'authenticated', r.email,
            extensions.crypt(v_senha, extensions.gen_salt('bf')), now(),
            '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '')
    on conflict (id) do nothing;
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at, last_sign_in_at)
    values (gen_random_uuid(), r.id, r.id::text, jsonb_build_object('sub', r.id::text, 'email', r.email), 'email', now(), now(), now())
    on conflict do nothing;
  end loop;

  insert into public.clientes (id, nome, whatsapp) values
    ('00000000-0000-4000-8000-0000000000a1', 'Ana Teste',   '(19) 91111-1111'),
    ('00000000-0000-4000-8000-0000000000b2', 'Bia Teste',   '(19) 92222-2222'),
    ('00000000-0000-4000-8000-0000000000c3', 'Carla Teste', '')
  on conflict (id) do nothing;

  -- Agendamentos "antigos" (gravados como o sistema atual grava)
  insert into public.agendamentos (cliente_id, nome_cliente, whatsapp, servico_nome, data, horario, status)
  values
    ('00000000-0000-4000-8000-0000000000a1', 'Ana Teste', '(19) 91111-1111', 'Corte + Hidratação', current_date - 20, '10:00', 'confirmado'),
    ('00000000-0000-4000-8000-0000000000b2', 'Bia Teste', '(19) 92222-2222', 'Coloração',          current_date - 10, '14:00', 'cancelado')
  on conflict do nothing;
end $$;
