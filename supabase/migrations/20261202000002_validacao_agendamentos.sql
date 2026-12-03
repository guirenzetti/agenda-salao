-- ============================================================
-- 20261202000002_validacao_agendamentos.sql
-- Regras do agendamento garantidas no banco (antes só no JavaScript).
--
-- Regras reproduzidas do código atual (app.js), sem criar regras novas:
--   • dias: terça a sábado (DIAS_FUNCIONAMENTO = [2..6])
--   • início: 09:00 a 17:00, de 30 em 30 minutos (HORARIOS)
--   • o atendimento precisa terminar até 20:00
--   • horario_limite do serviço (mechas: até 14:00 / 15:00)
--   • antecedência mínima de 30 minutos
--   • após cada atendimento, 30 minutos de intervalo obrigatório
--   • horários e dias bloqueados pela Ju
-- ============================================================

-- ── Funções auxiliares ──────────────────────────────────────

-- Administradora = e-mail da Ju no token de login (mesmo critério das políticas atuais).
-- O e-mail do token é assinado pelo Supabase; a cliente não consegue alterá-lo.
create or replace function public.eh_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'email'), '') = 'jrrenzetti@gmail.com';
$$;

-- WhatsApp brasileiro: DDD (2 dígitos, sem zero) + celular de 9 dígitos começando por 9
-- ou fixo de 8 dígitos começando de 2 a 8. Pontuação é ignorada: "(19) 99999-9999" é válido.
create or replace function public.whatsapp_valido(p_numero text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(coalesce(p_numero, ''), '\D', '', 'g') ~ '^[1-9]{2}(9[0-9]{8}|[2-8][0-9]{7})$';
$$;

-- ── Perfis: dados mínimos válidos ───────────────────────────
-- NOT VALID: vale para cadastros e edições a partir de agora,
-- sem alterar nem rejeitar perfis antigos que já existem.
alter table public.clientes
  add constraint clientes_nome_preenchido check (length(trim(nome)) >= 2) not valid,
  add constraint clientes_whatsapp_valido check (public.whatsapp_valido(whatsapp)) not valid;

-- ── Novas colunas em agendamentos ───────────────────────────
-- duracao_min: duração total gravada no próprio agendamento, para que mudanças
-- futuras no catálogo não alterem agendamentos já feitos.
-- avisos_enviados: avisos de WhatsApp já enviados (evita mensagens repetidas).
alter table public.agendamentos
  add column duracao_min integer,
  add column avisos_enviados text[] not null default '{}';

-- Preenche a duração dos agendamentos existentes a partir do catálogo.
-- Nome desconhecido conta 30 min (mesmo padrão do JavaScript: "?? 30").
update public.agendamentos a
set duracao_min = coalesce((
  select sum(coalesce(s.duracao_min, 30))
  from unnest(string_to_array(a.servico_nome, ' + ')) as n(nome)
  left join public.servicos s on s.nome = trim(n.nome)
), 30);

alter table public.agendamentos
  alter column duracao_min set not null,
  add constraint agendamentos_duracao_positiva check (duracao_min > 0);

-- ── Sem sobreposição, mesmo com pedidos simultâneos ─────────
-- Única profissional: cada agendamento ativo ocupa [início, fim + 30 min de intervalo).
-- A restrição é verificada pelo próprio PostgreSQL de forma atômica: se duas
-- clientes gravarem horários conflitantes ao mesmo tempo, uma delas recebe erro 23P01.
-- (Equivale exatamente à regra de "slots + intervalo" usada no JavaScript.)
alter table public.agendamentos
  add constraint agendamentos_sem_sobreposicao
  exclude using gist (
    tsrange(data + horario, data + horario + (duracao_min + 30) * interval '1 minute', '[)') with &&
  )
  where (status <> 'cancelado');

-- ── Validação de cada gravação ──────────────────────────────
create or replace function public.validar_agendamento()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  -- "servidor" = manutenção pelo painel do Supabase (postgres) ou Edge Function (service_role)
  v_servidor boolean := coalesce(auth.role(), '') = 'service_role' or current_user = 'postgres';
  v_admin    boolean := public.eh_admin();
  v_cliente  boolean := not v_servidor and not v_admin;
  v_agora    timestamp := now() at time zone 'America/Sao_Paulo';
  v_validar  boolean;
  v_nomes    text[];
  v_achados  integer;
  v_duracao  integer;
  v_limite   time;
  v_inicio   integer;  -- minutos desde 00:00
  v_perfil   record;
begin
  if tg_op = 'INSERT' then
    if not v_servidor then
      -- A cliente só agenda para si mesma; nome e WhatsApp vêm do perfil dela,
      -- nunca do que foi enviado pelo navegador.
      if new.cliente_id is distinct from auth.uid() then
        raise exception 'O agendamento deve ser feito pela própria cliente.' using errcode = 'P0001';
      end if;
      select nome, whatsapp into v_perfil from public.clientes where id = new.cliente_id;
      if not found or length(trim(coalesce(v_perfil.nome, ''))) < 2 or not public.whatsapp_valido(v_perfil.whatsapp) then
        raise exception 'Complete seu cadastro (nome e WhatsApp) antes de agendar.' using errcode = 'P0001';
      end if;
      new.nome_cliente     := v_perfil.nome;
      new.whatsapp         := v_perfil.whatsapp;
      new.status           := 'confirmado';
      new.observacoes      := null;
      new.data_original    := null;
      new.horario_original := null;
      new.avisos_enviados  := '{}';
      new.created_at       := now();
    end if;
    v_validar := new.status <> 'cancelado';

  else  -- UPDATE
    if v_cliente then
      -- A cliente pode apenas reagendar (data/horário) ou cancelar o próprio agendamento
      if new.cliente_id   is distinct from old.cliente_id
         or new.nome_cliente is distinct from old.nome_cliente
         or new.whatsapp     is distinct from old.whatsapp
         or new.servico_nome is distinct from old.servico_nome
         or new.observacoes  is distinct from old.observacoes
         or new.created_at   is distinct from old.created_at
         or (new.status is distinct from old.status and new.status <> 'cancelado') then
        raise exception 'Alteração não permitida.' using errcode = 'P0001';
      end if;
      new.avisos_enviados := old.avisos_enviados;
      new.duracao_min     := old.duracao_min;
    end if;

    if new.status = 'cancelado' then
      if v_cliente and (new.data, new.horario) is distinct from (old.data, old.horario) then
        raise exception 'Alteração não permitida.' using errcode = 'P0001';
      end if;
      return new;  -- cancelar não depende de horário livre
    end if;

    -- Reagendamento: a data/horário original é registrada na primeira vez (antes era o navegador quem fazia)
    if (new.data, new.horario) is distinct from (old.data, old.horario) then
      new.data_original    := coalesce(old.data_original, old.data);
      new.horario_original := case when old.data_original is null then old.horario else old.horario_original end;
    elsif v_cliente then
      new.data_original    := old.data_original;
      new.horario_original := old.horario_original;
    end if;

    v_validar := (new.data, new.horario, new.servico_nome) is distinct from (old.data, old.horario, old.servico_nome)
                 or old.status = 'cancelado';
  end if;

  if not v_validar then
    return new;
  end if;

  -- Serviços: todos precisam existir, estar ativos e não se repetir
  select array_agg(trim(n)) into v_nomes from unnest(string_to_array(new.servico_nome, ' + ')) as n;
  if v_nomes is null
     or exists (select 1 from unnest(v_nomes) x where x = '')
     or cardinality(v_nomes) <> (select count(distinct x) from unnest(v_nomes) x) then
    raise exception 'Serviço inválido.' using errcode = 'P0001';
  end if;
  select count(*), sum(s.duracao_min), min(s.horario_limite)
    into v_achados, v_duracao, v_limite
    from public.servicos s
   where s.nome = any (v_nomes) and s.ativo;
  if v_achados <> cardinality(v_nomes) then
    raise exception 'Serviço não disponível para agendamento.' using errcode = 'P0001';
  end if;
  new.duracao_min := v_duracao;

  -- Dia de atendimento: terça (2) a sábado (6)
  if extract(dow from new.data) not in (2, 3, 4, 5, 6) then
    raise exception 'Não atendemos neste dia. Escolha uma data entre terça e sábado.' using errcode = 'P0001';
  end if;

  -- Grade de horários: 09:00 a 17:00, de 30 em 30 minutos
  v_inicio := extract(hour from new.horario)::integer * 60 + extract(minute from new.horario)::integer;
  if extract(second from new.horario) <> 0 or v_inicio % 30 <> 0 or v_inicio < 9 * 60 or v_inicio > 17 * 60 then
    raise exception 'Horário fora da grade de atendimento (09:00 às 17:00, de 30 em 30 minutos).' using errcode = 'P0001';
  end if;

  -- Término até 20:00
  if v_inicio + v_duracao > 20 * 60 then
    raise exception 'Este atendimento terminaria depois das 20h. Escolha um horário mais cedo.' using errcode = 'P0001';
  end if;

  -- Limite de início do serviço (ex.: mechas)
  if v_limite is not null and new.horario > v_limite then
    raise exception 'Este serviço só pode começar até as %.', to_char(v_limite, 'HH24:MI') using errcode = 'P0001';
  end if;

  -- Antecedência mínima de 30 minutos (horário de Brasília)
  if not v_servidor and (new.data + new.horario) <= v_agora + interval '30 minutes' then
    raise exception 'Escolha um horário com pelo menos 30 minutos de antecedência.' using errcode = 'P0001';
  end if;

  -- Bloqueios definidos pela Ju
  if exists (select 1 from public.horarios_bloqueados b where b.data = new.data and b.dia_inteiro) then
    raise exception 'Não haverá atendimento neste dia. Escolha outra data.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.horarios_bloqueados b
     where b.data = new.data
       and not coalesce(b.dia_inteiro, false)
       and b.horario is not null
       and b.horario >= new.horario
       and extract(hour from b.horario)::integer * 60 + extract(minute from b.horario)::integer <= v_inicio + v_duracao
  ) then
    raise exception 'Este horário não está disponível. Escolha outro horário.' using errcode = 'P0001';
  end if;

  -- Sobreposição com outros agendamentos: garantida pela restrição agendamentos_sem_sobreposicao
  return new;
end;
$$;

create trigger validar_agendamento
  before insert or update on public.agendamentos
  for each row execute function public.validar_agendamento();

-- Índices para as consultas mais frequentes (agenda do dia e "meus agendamentos")
create index if not exists agendamentos_data_idx       on public.agendamentos (data);
create index if not exists agendamentos_cliente_id_idx on public.agendamentos (cliente_id);
