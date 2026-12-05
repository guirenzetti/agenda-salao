# Ju Rosa — Salão de Beleza · Site de Agendamento

Site profissional de agendamento online para o Salão Ju Rosa, Hortolândia - SP.

---

## Estrutura dos arquivos

```
agenda-salao/
├── index.html              → Página pública (agendamento)
├── auth.html               → Login e cadastro de clientes
├── meus-agendamentos.html  → Área da cliente (ver, cancelar, reagendar)
├── redefinir-senha.html    → Redefinição de senha por e-mail
├── painel.html             → Painel administrativo da Ju
│
├── app.js                  → Lógica da página pública
├── auth.js                 → Lógica de login e cadastro
├── meus-agendamentos.js    → Lógica da área da cliente
├── redefinir-senha.js      → Lógica de redefinição de senha
├── painel.js               → Lógica do painel
├── supabase.js             → Configuração da conexão com o banco
├── theme.js                → Alternância de modo escuro
├── anim.js                 → Animações de entrada
├── style.css               → Estilos visuais (todas as páginas)
│
├── tests/                  → Testes automatizados (Playwright)
│   ├── auth.spec.js
│   ├── agendamento.spec.js
│   ├── cancelamento.spec.js
│   ├── admin.spec.js
│   └── seguranca.spec.js
├── playwright.config.js    → Configuração dos testes
├── package.json
└── README.md
```

---

## 1. Configurar o Supabase (banco de dados)

### 1.1 Criar a conta e o projeto

1. Acesse [https://app.supabase.com](https://app.supabase.com) e crie uma conta gratuita
2. Clique em **New Project** e configure:
   - Nome: `ju-rosa-salao` (ou outro de sua preferência)
   - Senha do banco: anote em um lugar seguro
   - Região: `South America (São Paulo)`
3. Aguarde o projeto ser criado (pode levar 1-2 minutos)

### 1.2 Desativar confirmação de e-mail (recomendado)

Para que as clientes entrem imediatamente após se cadastrar:

1. No painel do Supabase, vá em **Authentication → Providers → Email**
2. Desative **"Confirm email"**
3. Clique em **Save**

### 1.3 Criar as tabelas

No **SQL Editor**, execute:

```sql
-- Perfis das clientes
CREATE TABLE clientes (
  id         UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  nome       TEXT NOT NULL,
  whatsapp   TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Agendamentos
CREATE TABLE agendamentos (
  id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  cliente_id      UUID REFERENCES clientes(id),
  nome_cliente    TEXT NOT NULL,
  whatsapp        TEXT NOT NULL,
  servico_nome    TEXT NOT NULL,
  data            DATE NOT NULL,
  horario         TIME NOT NULL,
  status          TEXT DEFAULT 'confirmado'
                    CHECK (status IN ('confirmado', 'cancelado')),
  observacoes     TEXT,
  data_original   DATE,    -- preenchido apenas quando o agendamento é reagendado
  horario_original TIME,   -- preenchido apenas quando o agendamento é reagendado
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Índice único parcial — impede duplo agendamento no mesmo horário,
-- mas permite criar novo agendamento em horário de agendamento cancelado
CREATE UNIQUE INDEX agendamentos_horario_unico
  ON agendamentos (data, horario)
  WHERE status != 'cancelado';

-- Horários bloqueados (folgas, almoço, feriados)
CREATE TABLE horarios_bloqueados (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  data        DATE NOT NULL,
  horario     TIME,
  dia_inteiro BOOLEAN DEFAULT false,
  motivo      TEXT,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);
```

### 1.4 Configurar permissões (RLS)

Execute também no SQL Editor:

```sql
-- Ativa segurança por linha
ALTER TABLE clientes            ENABLE ROW LEVEL SECURITY;
ALTER TABLE agendamentos        ENABLE ROW LEVEL SECURITY;
ALTER TABLE horarios_bloqueados ENABLE ROW LEVEL SECURITY;

-- Clientes: cada uma vê e edita apenas o próprio perfil
CREATE POLICY "cliente_ver_perfil" ON clientes
  FOR SELECT USING (auth.uid() = id);
CREATE POLICY "cliente_criar_perfil" ON clientes
  FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "cliente_atualizar_perfil" ON clientes
  FOR UPDATE USING (auth.uid() = id);

-- Agendamentos: leitura pública (checar disponibilidade)
CREATE POLICY "publico_ver_agendamentos" ON agendamentos
  FOR SELECT USING (true);

-- Inserção: apenas a própria cliente autenticada
CREATE POLICY "cliente_criar_agendamento" ON agendamentos
  FOR INSERT WITH CHECK (auth.uid() = cliente_id);

-- Atualização: cliente altera apenas o próprio agendamento
CREATE POLICY "cliente_atualizar_agendamento" ON agendamentos
  FOR UPDATE USING (auth.uid() = cliente_id);

-- Horários bloqueados: leitura pública, escrita livre (gerenciada pelo painel)
CREATE POLICY "publico_ver_bloqueios" ON horarios_bloqueados
  FOR SELECT USING (true);
CREATE POLICY "admin_gerenciar_bloqueios" ON horarios_bloqueados
  FOR ALL USING (true) WITH CHECK (true);
```

### 1.5 Criar a conta admin no Supabase

O painel usa autenticação via **Supabase Auth** (não tem senha local no código).

1. No Supabase, vá em **Authentication → Users → Add user**
2. Cadastre o e-mail e senha da Ju (ex: `ju@jurosa.com.br`)
3. Abra o arquivo `painel.js` e atualize a constante com o e-mail cadastrado:
   ```js
   const ADMIN_EMAIL = 'ju@jurosa.com.br'; // troque pelo e-mail da Ju
   ```
4. Execute o SQL abaixo para criar o perfil admin na tabela `clientes`:
   ```sql
   INSERT INTO clientes (id, nome, whatsapp)
   SELECT id, 'Ju Rosa', '5519999999999'
   FROM auth.users
   WHERE email = 'ju@jurosa.com.br'
   ON CONFLICT (id) DO NOTHING;
   ```

### 1.6 Copiar as credenciais

1. No Supabase, vá em **Settings → API**
2. Copie a **Project URL** e a chave **anon public**
3. Abra `supabase.js` e substitua:

```js
const SUPABASE_URL      = 'https://SEU_PROJETO.supabase.co';
const SUPABASE_ANON_KEY = 'SUA_CHAVE_PUBLICA_ANON_AQUI';
```

### 1.7 Configurar URL de redefinição de senha

Quando o site estiver publicado com domínio:

1. No Supabase, vá em **Authentication → URL Configuration**
2. Em **Redirect URLs**, adicione:
   ```
   https://SEU_DOMINIO/redefinir-senha.html
   ```
3. Clique em **Save**

---

## 2. Publicar no Netlify

### Opção A: arrastar e soltar

1. Acesse [https://app.netlify.com](https://app.netlify.com)
2. Na página inicial, arraste a pasta `agenda-salao` para a área de deploy
3. Aguarde — você receberá um link como `https://xyz.netlify.app`

### Opção B: via GitHub (recomendado)

1. Envie o repositório para o GitHub
2. No Netlify: **Add new site → Import an existing project**
3. Conecte ao GitHub, selecione o repositório e clique em **Deploy site**
4. A cada `git push`, o site atualiza automaticamente

### Domínio personalizado

No Netlify, vá em **Domain settings** para configurar um domínio próprio como `jurosa.com.br`.

---

## 3. Adicionar ou remover serviços

Os serviços estão em `app.js`, no array `SERVICOS`:

```js
const SERVICOS = [
  { nome: 'Corte', duracao: 60, horarioLimite: null, preco: 'R$85', descricao: '...' },
  // ...
];
```

| Campo | Descrição |
|---|---|
| `nome` | Nome exibido para a cliente |
| `duracao` | Duração em minutos (bloqueio automático de slots) |
| `horarioLimite` | Horário máximo de início (ex: `'14:00'` para mechas). `null` = sem limite |
| `preco` | Exibido no modal de descrição |
| `descricao` | Texto do modal de descrição do serviço |

---

## 4. Referência rápida

| O que mudar | Onde |
|---|---|
| E-mail da administradora | `supabase.js` — constante `ADMIN_EMAIL` **e** as políticas RLS no Supabase (precisam ter o mesmo e-mail) |
| URL e chave do banco | `supabase.js` |
| Lista de serviços | `app.js` — array `SERVICOS` |
| Horários de atendimento | `app.js` — array `HORARIOS` |
| Dias de atendimento | `app.js` — array `DIAS_FUNCIONAMENTO` |
| Cores e tipografia | `style.css` — bloco `:root { }` |
| Instagram do rodapé | `index.html` — elemento `.footer-instagram` |

---

## 5. Páginas do site

| Página | URL | Para quem |
|---|---|---|
| Site principal | `/index.html` | Clientes — agendar |
| Login / Cadastro | `/auth.html` | Clientes — criar conta ou entrar |
| Meus agendamentos | `/meus-agendamentos.html` | Clientes — ver, cancelar, reagendar |
| Redefinir senha | `/redefinir-senha.html` | Clientes — nova senha via link de e-mail |
| Painel | `/painel.html` | Ju — gerenciar agendamentos e bloqueios |

O painel usa login com **e-mail e senha** (configurados no Supabase Auth). Não há senha hardcoded no código.

Quando a Ju está logada no site com o e-mail da administradora, o botão da conta mostra **Ju** e o menu da conta traz o item **Painel** (no lugar de "Meus agendamentos" / "Agendar horário"), que leva direto ao painel usando a mesma sessão (sem novo login). Para as clientes o menu continua igual, sem esse item.

O botão e a tela do painel são apenas a interface: quem decide o que cada conta pode ler ou alterar são as políticas RLS do Supabase, que verificam o e-mail do token de login.

---

## 6. O que a Ju pode fazer no painel

- **Aba Agendamentos:** navegar por dia, semana, mês ou ano; ver detalhes de cada agendamento; cancelar agendamentos; excluir agendamentos cancelados
- **Aba Bloquear Horários:** bloquear horários específicos ou o dia inteiro (folga, feriados); ver e remover bloqueios existentes
- **Aba Dados:** estatísticas do mês (agendamentos realizados, a vir, receita estimada); próximo agendamento em destaque

---

## 7. Como funciona o agendamento

1. A cliente seleciona o serviço — o site calcula automaticamente os slots necessários conforme a duração
2. Ela escolhe a data e o horário disponível
3. Ao confirmar, o agendamento fica com status `confirmado` imediatamente e aparece no painel da Ju
4. Os slots do serviço + 30 min de intervalo ficam automaticamente bloqueados para novas reservas
5. A cliente pode **reagendar** pela área "Meus Agendamentos" — a data original fica registrada no histórico

O site não envia mensagens automáticas: novos agendamentos, cancelamentos e reagendamentos são acompanhados pelo painel.

---

## 8. Testes automatizados

Os testes usam **Playwright** e rodam contra um **Supabase simulado**: nenhum teste acessa o banco de produção nem a internet.

- `tests/apoio/supabase-falso.js`: banco simulado com estado, contas de exemplo (Maria, Ana, Célia e a Ju) e as mesmas regras de acesso da produção (cada cliente só vê os seus agendamentos, só a Ju grava bloqueios, horário duplicado é recusado, `horarios_ocupados`).
- `tests/apoio/servidor.cjs`: servidor local sem dependências (serve `/agendar` como o Cloudflare).
- `tests/apoio/teste.js`: base dos testes; corta qualquer requisição que não seja ao servidor local.

| Arquivo | O que cobre |
|---|---|
| `auth.spec.js` | entrar, criar conta, limites dos campos, sair, páginas que exigem login |
| `agendamento.spec.js` | página Agendar no celular e no computador, horário ocupado, dia bloqueado, duplo clique, conflito, atalhos da seção Serviços |
| `cancelamento.spec.js` | Meus agendamentos: listar, cancelar, reagendar, não mexer no agendamento de outra cliente |
| `painel.spec.js` | proteção do painel, Hoje, Agenda, remarcar, bloquear, calendário, clientes, resumo, histórico, 5 larguras de tela |
| `seguranca.spec.js` | XSS, limites de campos, chaves e arquivos sensíveis no repositório |

### Rodar os testes

```bash
npm install
npx playwright install chromium
npm test                 # sobe o servidor local sozinho (porta 5510)
npm run test:report      # abre o relatório visual
```

### Regras de acesso do banco real

O simulado só imita as políticas (RLS). Para conferir as de verdade, rode no SQL Editor do Supabase o script **somente leitura** `supabase/tests/verificar_rls.sql`: ele simula uma cliente, uma conta qualquer e a Ju lendo a tabela `agendamentos` e desfaz tudo no final.
