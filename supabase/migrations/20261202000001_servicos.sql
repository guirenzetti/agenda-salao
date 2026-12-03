-- ============================================================
-- 20261202000001_servicos.sql
-- Catálogo de serviços como fonte única (antes: lista em app.js,
-- durações copiadas em meus-agendamentos.js e preços em painel.js).
-- Valores copiados literalmente do código em 2026-12-02.
-- ============================================================

create table public.servicos (
  id             smallint generated always as identity primary key,
  nome           text not null unique,
  duracao_min    integer not null check (duracao_min > 0 and duracao_min % 30 = 0),
  horario_limite time,           -- último horário de início permitido (ex.: mechas); null = sem limite
  preco          numeric(8, 2) not null default 0 check (preco >= 0),  -- preço base (estimativa de receita no painel)
  preco_texto    text not null,  -- texto original do catálogo ("A partir de R$600"); hoje não é exibido no site
  descricao      text not null,  -- texto do modal de detalhes do serviço
  ordem          smallint not null unique,  -- ordem de exibição (também define a ordem em "A + B")
  ativo          boolean not null default true
);

comment on table public.servicos is 'Catálogo de serviços do salão (fonte única para site, painel e validação no banco).';

alter table public.servicos enable row level security;

-- Leitura pública: a página inicial mostra os serviços sem login.
-- Não há política de escrita: alterações são feitas pelo painel do Supabase.
create policy servicos_leitura on public.servicos
  for select to anon, authenticated using (true);

insert into public.servicos (nome, duracao_min, horario_limite, preco, preco_texto, descricao, ordem) values
  ('Teste de Mechas', 30, null, 0, 'Gratuito', 'Antes de qualquer procedimento químico, realizamos um teste cuidadoso em uma mecha dos seus fios para garantir que eles estejam prontos e saudáveis para receber a coloração. Segurança e cuidado com cada detalhe da sua beleza.', 1),
  ('Mechas/Reflexo/Luzes', 330, '14:00', 600, 'A partir de R$600', 'Transforme seus fios com luzes e reflexos que iluminam o rosto e trazem vida ao cabelo. Criamos contrastes suaves ou ousados, personalizados para o seu tom de pele e estilo, para um resultado cheio de movimento e luminosidade.', 2),
  ('Mechas/Reflexo/Luzes Meia Cabeça', 210, '15:00', 300, 'A partir de R$300', 'Ideal para quem quer renovar o visual com delicadeza. A técnica é aplicada na parte superior dos fios, criando um efeito luminoso e sofisticado, perfeito para quem busca mais brilho sem uma transformação radical.', 3),
  ('Coloração', 120, null, 160, 'R$160', 'Expresse quem você é através da cor! Seja para cobrir os fios brancos com sutileza ou para uma mudança de visual marcante, nossa coloração é pensada especialmente para você — respeitando a saúde dos fios e realçando a sua beleza natural.', 4),
  ('Hidratação', 90, null, 90, 'A partir de R$90', 'Um momento de puro mimo para os seus fios. Nossa hidratação devolve o brilho, a maciez e a vitalidade que o cabelo merece, com produtos selecionados para o seu tipo capilar. O resultado é um cabelo sedoso, nutrido e cheio de vida.', 5),
  ('Corte', 60, null, 85, 'R$85', 'Um bom corte transforma não só o cabelo, mas também a autoestima! Analisamos o formato do rosto, o estilo e o dia a dia de cada cliente para criar um corte que valorize ainda mais a sua personalidade — do clássico ao moderno.', 6),
  ('Escova Temporária', 180, null, 290, 'A partir de R$290', 'Para aquele visual impecável e cheio de charme! Com técnica e carinho, modelamos os fios com escova e secador para deixar o cabelo liso, volumoso ou ondulado — conforme o seu desejo. Perfeita para ocasiões especiais ou para o dia a dia.', 7),
  ('Corte Bordado', 90, null, 85, 'R$85', 'Uma técnica artesanal e delicada que elimina as pontas duplas e ressecadas fio a fio, sem abrir mão do comprimento que você tanto ama. O resultado é um cabelo mais leve, brilhoso e cheio de movimento, preservando toda a sua beleza.', 8);
