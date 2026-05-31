# Ju Rosa — Salão de Beleza · Site de Agendamento

Site profissional de agendamento online para o Salão Ju Rosa, Hortolândia - SP.

---

## Estrutura dos arquivos

```
agenda-salao/
├── index.html    → Página pública (para as clientes agendarem)
├── painel.html   → Painel administrativo (para a Ju gerenciar)
├── style.css     → Estilos visuais (ambas as páginas)
├── app.js        → Lógica da página pública
├── painel.js     → Lógica do painel
├── supabase.js   → Configuração da conexão com o banco de dados
└── README.md     → Este arquivo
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

Para que as clientes consigam entrar imediatamente após se cadastrar, sem precisar clicar num link de e-mail:

1. No painel do Supabase, vá em **Authentication → Providers → Email**
2. Desative a opção **"Confirm email"**
3. Clique em **Save**

> Se preferir manter a confirmação de e-mail, as clientes precisarão clicar no link enviado antes de conseguir fazer login.

### 1.3 Criar as tabelas

No painel do Supabase, vá em **SQL Editor** e execute os comandos abaixo:

```sql
-- Perfis das clientes (vinculado ao sistema de login do Supabase)
CREATE TABLE clientes (
  id        UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  nome      TEXT NOT NULL,
  whatsapp  TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Tabela de agendamentos (criados pelas clientes)
CREATE TABLE agendamentos (
  id           UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  cliente_id   UUID REFERENCES clientes(id),
  nome_cliente TEXT NOT NULL,
  whatsapp     TEXT NOT NULL,
  servico_nome TEXT NOT NULL,
  data         DATE NOT NULL,
  horario      TIME NOT NULL,
  status       TEXT DEFAULT 'pendente'
                 CHECK (status IN ('pendente', 'confirmado', 'cancelado')),
  observacoes  TEXT,
  created_at   TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (data, horario)  -- impede dois agendamentos no mesmo horário
);

-- Tabela de horários bloqueados (folgas, almoço, feriados, etc.)
CREATE TABLE horarios_bloqueados (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  data        DATE NOT NULL,
  horario     TIME,
  dia_inteiro BOOLEAN DEFAULT false,
  motivo      TEXT,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);
```

### 1.4 Configurar as permissões (RLS)

Execute também no SQL Editor:

```sql
-- Ativa a segurança por linha em todas as tabelas
ALTER TABLE clientes            ENABLE ROW LEVEL SECURITY;
ALTER TABLE agendamentos        ENABLE ROW LEVEL SECURITY;
ALTER TABLE horarios_bloqueados ENABLE ROW LEVEL SECURITY;

-- ── Clientes ──
-- Cada cliente vê e edita apenas o próprio perfil
CREATE POLICY "cliente_ver_perfil" ON clientes
  FOR SELECT USING (auth.uid() = id);
CREATE POLICY "cliente_criar_perfil" ON clientes
  FOR INSERT WITH CHECK (auth.uid() = id);

-- ── Agendamentos ──
-- Qualquer um pode ver agendamentos (necessário para checar disponibilidade)
CREATE POLICY "publico_ver_agendamentos" ON agendamentos
  FOR SELECT USING (true);

-- Apenas clientes logadas podem criar agendamento (com o próprio ID)
CREATE POLICY "cliente_criar_agendamento" ON agendamentos
  FOR INSERT WITH CHECK (auth.uid() = cliente_id);

-- Painel (anon) pode atualizar qualquer agendamento;
-- cliente logada só pode atualizar o próprio
CREATE POLICY "atualizar_agendamento" ON agendamentos
  FOR UPDATE USING (
    auth.uid() IS NULL        -- painel (senha frontend, sem Supabase Auth)
    OR auth.uid() = cliente_id -- cliente cancelando o próprio agendamento
  );

-- ── Horários bloqueados ──
-- Qualquer um pode ver (para checar disponibilidade)
CREATE POLICY "publico_ver_bloqueios" ON horarios_bloqueados
  FOR SELECT USING (true);

-- Painel pode gerenciar bloqueios (anon, sem Supabase Auth)
CREATE POLICY "admin_gerenciar_bloqueios" ON horarios_bloqueados
  FOR ALL USING (true) WITH CHECK (true);
```

### 1.5 Copiar as credenciais

1. No painel do Supabase, vá em **Settings → API**
2. Copie a **Project URL** (ex: `https://abcxyz.supabase.co`)
3. Copie a chave **anon public**
4. Abra o arquivo `supabase.js` e substitua:

```js
const SUPABASE_URL = 'https://SEU_PROJETO.supabase.co';     // ← cole aqui
const SUPABASE_ANON_KEY = 'SUA_CHAVE_PUBLICA_ANON_AQUI';   // ← cole aqui
```

---

## 2. Publicar no Netlify

### Opção A: arrastar e soltar (mais fácil)

1. Acesse [https://app.netlify.com](https://app.netlify.com) e faça login
2. Na página inicial, procure a seção **"Deploy manually"**
3. Arraste a pasta `agenda-salao` inteira para a área indicada
4. Aguarde o deploy terminar — você receberá um link como `https://xyz.netlify.app`

### Opção B: via GitHub (recomendado para atualizações futuras)

1. Crie um repositório no GitHub e envie os arquivos
2. No Netlify, clique em **Add new site → Import an existing project**
3. Conecte ao GitHub e selecione o repositório
4. Deixe as configurações padrão e clique em **Deploy site**
5. A cada atualização enviada ao GitHub, o site atualiza automaticamente

### Domínio personalizado (opcional)

No Netlify, vá em **Domain settings** e configure um domínio próprio como `jurosa.com.br`.

---

## 3. Alterar a senha do painel

A senha do painel está no arquivo `painel.js`, na linha:

```js
const SENHA_PAINEL = 'jurosa2024';
```

Troque `jurosa2024` pela senha que preferir e republique o site.

---

## 4. Configurar notificações no WhatsApp

Quando uma cliente faz um agendamento, o site pode enviar automaticamente uma mensagem de WhatsApp para a Ju avisando.

Isso funciona através do **CallMeBot**, um serviço gratuito.

### 4.1 Ativar o CallMeBot

1. No WhatsApp da Ju, envie a mensagem abaixo para o número **+34 644 66 77 30**:
   ```
   I allow callmebot to send me messages
   ```
2. Aguarde a resposta — ela virá com uma **API Key** (ex: `1234567`)

### 4.2 Configurar no site

Abra o arquivo `supabase.js` e preencha:

```js
const WA_NUMERO_JU        = '5519999999999'; // número da Ju com código do país (sem o +)
const WA_CALLMEBOT_APIKEY = '1234567';       // API Key recebida no passo anterior
```

Pronto! A Ju receberá uma mensagem assim a cada agendamento:

```
🌸 Novo agendamento!

👤 Maria Silva
📱 (19) 99999-9999
✂️ Coloração (2h)
📅 Terça-feira, 03/06/2025
🕐 14:00
```

> Para desativar as notificações, basta deixar os campos com `''` (string vazia).

---

## 5. Adicionar ou remover serviços

Os serviços estão definidos no arquivo `app.js`, no array `SERVICOS`. Cada item tem nome e duração em minutos:

```js
const SERVICOS = [
  { nome: 'Corte',       duracao: 60  },
  { nome: 'Hidratação',  duracao: 90  },
  { nome: 'Coloração',   duracao: 120 },
  // ...
];
```

Para **adicionar**: inclua uma nova linha com `{ nome: '...', duracao: N }`.  
Para **remover**: apague a linha correspondente.  
Após qualquer alteração, republique o site no Netlify.

---

## 6. Configurações do site

| O que mudar | Onde mudar |
|---|---|
| Senha do painel | `painel.js` — constante `SENHA_PAINEL` |
| URL e chave do banco | `supabase.js` |
| Número e API key do WhatsApp | `supabase.js` |
| Lista de serviços | `app.js` — array `SERVICOS` |
| Instagram do rodapé | `index.html` — elemento `.footer-instagram` |
| Horários de atendimento | `app.js` — array `HORARIOS` |
| Dias de atendimento | `app.js` — array `DIAS_FUNCIONAMENTO` |
| Cores e tipografia | `style.css` — bloco `:root { }` |

---

## 7. Páginas do site

| Página | URL | Para quem |
|---|---|---|
| Site principal | `/index.html` | Clientes — agendar |
| Login / Cadastro | `/auth.html` | Clientes — criar conta ou entrar |
| Meus agendamentos | `/meus-agendamentos.html` | Clientes — ver e cancelar agendamentos |
| Painel | `/painel.html` | Ju — gerenciar agendamentos e bloqueios |

**Senha padrão do painel:** `jurosa2024`

No painel a Ju pode:
- Ver agendamentos do dia (navegar por datas com as setas)
- Cancelar agendamentos com um clique
- Bloquear horários específicos ou o dia inteiro (folga, feriados, etc.)

---

## 8. Como funciona

1. A cliente seleciona o serviço e a data — o site mostra apenas horários com espaço suficiente para aquele serviço
2. Ao confirmar, o agendamento é **instantaneamente confirmado** (status `confirmado`)
3. A Ju recebe uma notificação no WhatsApp (se configurado)
4. Os slots ocupados pelo serviço + 30min de intervalo ficam automaticamente bloqueados
5. A Ju pode cancelar qualquer agendamento ou bloquear horários pelo painel
