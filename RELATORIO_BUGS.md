# Relatório de Auditoria de Segurança e Qualidade
## Ju Rosa Salão — Sistema de Agendamento
**Data:** 2026-06-04  
**Auditado por:** QA Sênior (Claude Code)  
**Arquivos analisados:** `app.js`, `auth.js`, `painel.js`, `meus-agendamentos.js`, `supabase.js`, `theme.js`, `anim.js`, `redefinir-senha.js`, `index.html`, `auth.html`, `painel.html`, `meus-agendamentos.html`, `redefinir-senha.html`

---

## 1. Resumo Executivo

| Severidade | Quantidade |
|------------|-----------|
| CRÍTICO    | 0         |
| ALTO       | 3         |
| MÉDIO      | 5         |
| BAIXO      | 4         |
| **Total**  | **12**    |

**Ponto positivo:** A `service_role` key **não aparece** no código. A `anon key` está exposta (aceitável para frontend Supabase com RLS). A função `escaparHTML()` existe em todos os arquivos e é usada na maioria dos pontos de inserção de HTML dinâmico. O `user.id` vem da sessão autenticada (`session.user.id`), não do formulário. As queries de agendamentos filtram por `cliente_id` igual ao ID da sessão.

---

## 2. Lista de Bugs por Severidade

---

### BUG-01 — ALTO
**Título:** Painel admin protegido apenas por verificação de e-mail no JS (bypassável)  
**Arquivo:** `painel.js` — linhas 38–43 e 109–128  
**Descrição:**  
A função `verificarSessao()` só exibe o painel se `session?.user?.email === ADMIN_EMAIL`. Isso significa que:
1. Qualquer atacante que abra DevTools e execute `mostrarPainel()` ou `document.getElementById('painel-principal').classList.remove('hidden')` vê a interface do painel.
2. A proteção real depende **apenas** das políticas RLS do Supabase para não expor dados.
3. Se o RLS estiver mal configurado (ex.: tabela `agendamentos` com `SELECT` público), um não-admin poderia ler todos os agendamentos chamando `carregarAgendamentos()` via console.

```javascript
// ATUAL (painel.js linha 38)
async function verificarSessao() {
  const { data: { session } } = await db.auth.getSession();
  if (session?.user?.email === ADMIN_EMAIL) {
    mostrarPainel(); // sem verificação de role no banco
  }
}
```

**Impacto real:** Interface admin exposta visualmente a qualquer um; exposição de dados depende do RLS.  
**Sugestão de correção:**  
Criar uma coluna `role` na tabela `clientes` (ou usar `user_metadata`) e verificar via Supabase:

```javascript
async function verificarSessao() {
  const { data: { session } } = await db.auth.getSession();
  if (!session) return;

  // Verificação dupla: e-mail E role no banco
  const { data: perfil, error } = await db
    .from('clientes')
    .select('role')
    .eq('id', session.user.id)
    .single();

  if (!error && perfil?.role === 'admin') {
    mostrarPainel();
  }
}
```
Também garantir que as RLS policies na tabela `agendamentos` exigem `auth.uid()` ou role de admin para leitura ampla.

---

### BUG-02 — ALTO
**Título:** Race condition no agendamento — sem constraint de unicidade confirmada no banco  
**Arquivo:** `app.js` — linhas 469–532 (atualizarHorarios) e 567–618 (confirmarAgendamentoFinal)  
**Descrição:**  
O fluxo de agendamento é:
1. `atualizarHorarios()` — busca horários ocupados e renderiza botões disponíveis.
2. `confirmarAgendamentoFinal()` — insere o agendamento sem nova verificação de disponibilidade.

Entre os passos 1 e 2, outra cliente pode reservar o mesmo horário. O código trata o erro `23505` (unique constraint violation) do Supabase na linha 610:

```javascript
if (err.code === '23505') {
  mostrarErro('Este horário acabou de ser reservado. Escolha outro horário.');
  await atualizarHorarios(data);
}
```

Isso só funciona se **houver um `UNIQUE CONSTRAINT` na tabela `agendamentos`** cobrindo `(data, horario)` com status não cancelado. Não foi possível confirmar se esse constraint existe no banco. Sem ele, dois agendamentos simultâneos no mesmo horário serão aceitos silenciosamente.

**Impacto real:** Duplo agendamento no mesmo horário — a Ju recebe dois clientes no mesmo slot.  
**Sugestão de correção:**  
No Supabase, criar um índice único parcial:
```sql
CREATE UNIQUE INDEX agendamentos_horario_unico
  ON agendamentos (data, horario)
  WHERE status != 'cancelado';
```
E manter o handler de `err.code === '23505'` já existente no código.

---

### BUG-03 — ALTO
**Título:** Validação de data passada é contornável via JavaScript  
**Arquivo:** `app.js` — linha 714–723 (renderizarCalendario), linha 351 (configurarFormulario)  
**Descrição:**  
A proteção contra datas passadas usa apenas:
1. CSS (classe `passado` no calendário — clique desabilitado).
2. Atributo `min` no campo `<input type="hidden" id="data">` (linha 351).
3. Nenhuma validação server-side ou na função `confirmarAgendamentoFinal()`.

Um atacante pode via console:
```javascript
document.getElementById('data').removeAttribute('min');
document.getElementById('data').value = '2020-01-01';
document.getElementById('horario-selecionado').value = '09:00';
document.getElementById('btn-agendar').click();
```
E criar um agendamento com data no passado.

**Impacto real:** Poluição da base de dados com agendamentos históricos falsos; possível confusão no painel.  
**Sugestão de correção:**  
Adicionar validação em `confirmarAgendamentoFinal()` (app.js linha ~577):
```javascript
// Validação server-side de data (antes do insert)
const hoje = obterDataISO(new Date());
if (data < hoje) {
  mostrarErro('Não é possível agendar datas no passado.');
  btn.disabled = false;
  btn.textContent = 'Confirmar Agendamento';
  return;
}
```
Também criar uma Check Constraint no Supabase:
```sql
ALTER TABLE agendamentos
  ADD CONSTRAINT agendamentos_data_futura
  CHECK (data >= CURRENT_DATE);
```

---

### BUG-04 — MÉDIO
**Título:** Duplo envio no botão "Confirmar" do modal de agendamento  
**Arquivo:** `app.js` — linhas 567–619 (confirmarAgendamentoFinal)  
**Descrição:**  
O botão `#btn-confirmar-final` no modal não é desabilitado antes de chamar `confirmarAgendamentoFinal()`. A função chama `fecharModalConfirmar()` imediatamente (linha 576), o que fecha o modal — mas o botão `#btn-agendar` só é desabilitado na linha 579. Uma sequência de cliques muito rápida pode enviar múltiplas requisições antes do primeiro `await` retornar.

```javascript
async function confirmarAgendamentoFinal() {
  const { data: { session } } = await db.auth.getSession(); // await aqui
  // ...
  fecharModalConfirmar(); // fecha o modal
  const btn = document.getElementById('btn-agendar');
  btn.disabled = true; // só desabilita o btn-agendar, não o btn-confirmar-final
```

**Impacto real:** Baixo (o constraint `23505` mitiga), mas pode gerar requisições desnecessárias ao Supabase.  
**Sugestão de correção:**  
```javascript
async function confirmarAgendamentoFinal() {
  const btnConfirmar = document.getElementById('btn-confirmar-final');
  if (btnConfirmar.disabled) return; // guarda anti-duplo clique
  btnConfirmar.disabled = true;
  // ... resto da função
}
```

---

### BUG-05 — MÉDIO
**Título:** Reagendamento não valida se a nova data está no passado  
**Arquivo:** `meus-agendamentos.js` — linhas 500–538 (confirmarReagendamento)  
**Descrição:**  
A função `confirmarReagendamento()` não verifica se `_reagDataSel` é uma data passada antes de salvar. O calendário bloqueia dias passados via CSS/click, mas um atacante pode injetar via console:
```javascript
_reagDataSel = '2020-01-01';
_reagHorSel  = '09:00';
confirmarReagendamento();
```
**Impacto real:** Reagendamento para data passada — mesma vulnerabilidade do BUG-03.  
**Sugestão de correção:** Adicionar antes do `update` em `confirmarReagendamento()`:
```javascript
const hoje = obterDataISO(new Date());
if (_reagDataSel < hoje) {
  mostrarToast('Não é possível reagendar para uma data no passado.', 'erro');
  return;
}
```

---

### BUG-06 — MÉDIO
**Título:** Cancelamento de agendamentos já passados é possível pelo cliente  
**Arquivo:** `meus-agendamentos.js` — linhas 78–107 (carregarAgendamentos) e 231–260 (confirmarCancelamento)  
**Descrição:**  
A lista de "Próximos agendamentos" filtra corretamente no frontend (linha 94: `new Date(...) > agora`). No entanto, o cancelamento via `confirmarCancelamento()` não verifica novamente no momento do clique se o agendamento já passou. Se a página ficou aberta por muito tempo (ex.: foi aberta antes de um horário e agendamento passou enquanto a página estava aberta), o botão "Cancelar" ainda estará visível e funcionará.  
A query de cancelamento (linha 239–243) usa:
```javascript
.update({ status: 'cancelado' })
.eq('id', dados.id)
.eq('cliente_id', _clienteId)
```
Não há verificação de data/hora no banco para impedir cancelamento de horário passado.

**Impacto real:** Baixo (a Ju pode ver no painel), mas pode gerar notificações incorretas de cancelamento.  
**Sugestão de correção:**
```javascript
async function confirmarCancelamento() {
  const dados = _dadosCancelamento;
  // Verifica se o agendamento já passou
  if (new Date(`${dados.data}T${dados.horario}`) < new Date()) {
    mostrarToast('Não é possível cancelar um agendamento que já ocorreu.', 'erro');
    fecharModalCancelar();
    return;
  }
  // ... resto da função
}
```

---

### BUG-07 — MÉDIO
**Título:** Informações de sessão salvas em `window._perfilAtual` (variável global)  
**Arquivo:** `meus-agendamentos.js` — linha 70  
**Descrição:**  
```javascript
window._perfilAtual = { ...(perfil || {}), email: session.user.email };
```
O perfil do usuário (nome, whatsapp, email) é salvo em uma variável global `window._perfilAtual`, acessível a qualquer script rodando na página, incluindo extensões de browser maliciosas ou scripts injetados via XSS.

**Impacto real:** Em caso de XSS bem-sucedido, o atacante pode ler os dados do perfil diretamente de `window._perfilAtual`.  
**Sugestão de correção:** Usar closure ou módulo ES6 (`let _perfilAtual` em escopo local, sem expor no `window`). Em `app.js` o padrão já é correto (variável `_perfil` no escopo do módulo).

---

### BUG-08 — MÉDIO
**Título:** Proteção XSS ausente em `dp-whatsapp` no modal do painel (uso de `innerHTML`)  
**Arquivo:** `painel.js` — linha 328  
**Descrição:**  
```javascript
document.getElementById('dp-whatsapp').innerHTML = 
  `<a href="https://wa.me/55${numWA}" target="_blank" rel="noopener" style="color:var(--primary)">
   📱 ${escaparHTML(ag.whatsapp)}
  </a>`;
```
O número `numWA` é gerado por `ag.whatsapp.replace(/\D/g, '')` — apenas dígitos, seguro. O texto exibido usa `escaparHTML()`. No entanto, o `href` constrói uma URL com `numWA`. Se `ag.whatsapp` no banco contiver `javascript:alert(1)` após remover não-dígitos, `numWA` seria vazio — não explorável na prática, mas o padrão de construir `href` dinâmico merece atenção.

**Impacto real:** Muito baixo na prática atual, mas é um padrão de risco a evitar.  
**Sugestão de correção:** Validar `numWA` antes de inserir no href:
```javascript
const numWA = ag.whatsapp.replace(/\D/g, '');
const linkWA = /^\d{10,13}$/.test(numWA)
  ? `<a href="https://wa.me/55${numWA}" ...>📱 ${escaparHTML(ag.whatsapp)}</a>`
  : escaparHTML(ag.whatsapp);
document.getElementById('dp-whatsapp').innerHTML = linkWA;
```

---

### BUG-09 — BAIXO
**Título:** Campo "Motivo" de bloqueio sem `maxlength`  
**Arquivo:** `painel.html` — linha 179 e `painel.js` linha 669  
**Descrição:**  
```html
<input type="text" id="bloquear-motivo" placeholder="Ex: Almoço, Consulta médica, Folga..." />
```
O campo não tem `maxlength`. Um admin pode inserir strings arbitrariamente longas que serão salvas no banco. Embora o admin seja confiável, é boa prática limitar o tamanho.

**Sugestão de correção:**
```html
<input type="text" id="bloquear-motivo" placeholder="Ex: Almoço, Consulta médica, Folga..." maxlength="120" />
```
E no banco: `motivo VARCHAR(120)`.

---

### BUG-10 — BAIXO
**Título:** Redirecionamento pós-login via `sessionStorage` sem sanitização da URL  
**Arquivo:** `auth.js` — linha 9 e 50; `app.js` — linha 571  
**Descrição:**  
```javascript
// app.js linha 571
sessionStorage.setItem('auth_redirect', 'index.html#agendar');

// auth.js linha 50
const redirect = sessionStorage.getItem('auth_redirect') || 'index.html';
window.location.href = redirect;
```
Um atacante com acesso ao `sessionStorage` (via XSS) poderia injetar uma URL maliciosa em `auth_redirect` para redirecionar após o login (Open Redirect). No cenário atual, os valores são definidos pelo próprio código do site (`'index.html'`, `'meus-agendamentos.html'`) — baixo risco real.

**Sugestão de correção:** Validar que o redirect é uma URL relativa do mesmo domínio:
```javascript
function redirecionarSeguro(url) {
  const urlsPermitidas = ['index.html', 'meus-agendamentos.html'];
  const base = url?.split('#')[0].split('?')[0];
  return urlsPermitidas.includes(base) ? url : 'index.html';
}
const redirect = redirecionarSeguro(sessionStorage.getItem('auth_redirect'));
```

---

### BUG-11 — BAIXO
**Título:** Email do admin (`ADMIN_EMAIL`) hardcoded no JavaScript do frontend  
**Arquivo:** `painel.js` — linha 6  
**Descrição:**  
```javascript
const ADMIN_EMAIL = 'jrrenzetti@gmail.com';
```
O email da proprietária está exposto no source do `painel.js`, visível a qualquer pessoa que acesse o arquivo. Isso não é uma vulnerabilidade direta (a autenticação é feita via Supabase), mas expõe o email para spam, phishing e engenharia social.

**Sugestão de correção:** Não há uma solução perfeita para JS vanilla sem servidor. Opções:
1. Verificar `user.user_metadata.role === 'admin'` (definido via Supabase Dashboard > Users).
2. Usar um Supabase Edge Function para validar o papel admin server-side.
3. Mínimo: remover o email hardcoded e verificar role via query ao banco.

---

### BUG-12 — BAIXO
**Título:** Ausência de Content Security Policy (CSP) nos headers  
**Arquivo:** Todos os HTMLs  
**Descrição:**  
Nenhuma página define um header ou meta-tag `Content-Security-Policy`. Isso deixa o site mais vulnerável a ataques XSS de terceiros (ex.: extensões maliciosas, scripts injetados via CDN comprometido).

**Sugestão de correção:** Configurar no servidor/CDN (Cloudflare, Netlify, Vercel) o header:
```
Content-Security-Policy: default-src 'self'; 
  script-src 'self' https://cdn.jsdelivr.net https://fonts.googleapis.com;
  connect-src 'self' https://gsuwspigeuqdkyezegrh.supabase.co https://api.callmebot.com;
  style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net;
  font-src https://fonts.gstatic.com https://cdn.jsdelivr.net;
  img-src 'self' data:;
```
Para Live Server local, adicionar via meta-tag:
```html
<meta http-equiv="Content-Security-Policy" content="...">
```

---

## 3. Cobertura de Testes

| Arquivo de teste               | Cenários cobertos |
|-------------------------------|-------------------|
| `tests/auth.spec.js`          | Login válido, senha errada, email inexistente, email inválido, cadastro com email duplicado, cadastro com email inválido, senhas diferentes, acesso a página protegida sem login |
| `tests/agendamento.spec.js`   | Fluxo completo, horário ocupado, data no passado via page.evaluate, duplo clique, agendar sem login |
| `tests/cancelamento.spec.js`  | Cancelar agendamento futuro, verificar remoção da lista, verificar disponibilidade após cancelamento |
| `tests/admin.spec.js`         | Acesso sem login, login como cliente comum, email não-admin, bypass via CSS manipulation, chamada direta a mostrarPainel() |
| `tests/seguranca.spec.js`     | XSS em 4 pontos de entrada, limite de campos (3 testes), service_role key ausente, anon key documentada, arquivos sensíveis acessíveis |

**Total: 25 cenários de teste**

---

## 4. Recomendações Gerais de Segurança (Supabase + JS Vanilla)

### 4.1 Row Level Security (RLS) — Mais importante
Verificar e garantir as seguintes políticas no Supabase:

```sql
-- Tabela: agendamentos
-- Leitura: apenas pelo próprio cliente ou admin
CREATE POLICY "cliente_le_proprio" ON agendamentos
  FOR SELECT USING (auth.uid() = cliente_id);

-- Inserção: apenas pelo próprio cliente autenticado
CREATE POLICY "cliente_insere_proprio" ON agendamentos
  FOR INSERT WITH CHECK (auth.uid() = cliente_id);

-- Atualização (cancelar/reagendar): apenas pelo próprio cliente
CREATE POLICY "cliente_atualiza_proprio" ON agendamentos
  FOR UPDATE USING (auth.uid() = cliente_id);

-- Tabela: clientes
CREATE POLICY "cliente_le_proprio_perfil" ON clientes
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "cliente_atualiza_proprio_perfil" ON clientes
  FOR UPDATE USING (auth.uid() = id);

-- Tabela: horarios_bloqueados
-- Apenas admin pode inserir/deletar; todos podem ler (para verificar disponibilidade)
CREATE POLICY "todos_leem_bloqueios" ON horarios_bloqueados
  FOR SELECT USING (true);
```

### 4.2 Constraints no banco
```sql
-- Impedir agendamentos no passado
ALTER TABLE agendamentos
  ADD CONSTRAINT agendamentos_data_futura
  CHECK (data >= CURRENT_DATE);

-- Prevenir race condition (unique parcial)
CREATE UNIQUE INDEX agendamentos_horario_unico
  ON agendamentos (data, horario)
  WHERE status != 'cancelado';
```

### 4.3 Controle de roles para admin
Em vez de hardcodar o email no JS:
1. No Supabase Dashboard > Authentication > Users, editar o usuário admin e adicionar em `raw_user_meta_data`: `{"role": "admin"}`
2. Criar uma RLS policy para o painel que verifique `auth.jwt() ->> 'user_metadata' ->> 'role' = 'admin'`

### 4.4 Anon key exposta — mitigar riscos
A anon key exposta no frontend é padrão para Supabase, mas para limitar o abuso:
- No Supabase Dashboard > API: configurar "Additional Allowed Request Origins" para o domínio real do site.
- Ativar rate limiting nas Edge Functions.
- Nunca usar a `service_role` key no frontend (está correto — não foi encontrada).

### 4.5 Dependências externas (CDN)
O projeto usa `@supabase/supabase-js` e `@tabler/icons-webfont` via CDN sem SRI (Subresource Integrity). Se o CDN for comprometido, scripts maliciosos serão executados.
```html
<!-- Adicionar integridade usando hash SHA-384 gerado via srihash.org -->
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"
        integrity="sha384-HASH_AQUI"
        crossorigin="anonymous"></script>
```

### 4.6 Mapeamento de tabelas Supabase inferido
| Tabela               | Campos inferidos                                                                 |
|----------------------|---------------------------------------------------------------------------------|
| `agendamentos`       | `id`, `cliente_id`, `nome_cliente`, `whatsapp`, `servico_nome`, `data`, `horario`, `status`, `data_original`, `horario_original`, `observacoes` |
| `clientes`           | `id`, `nome`, `whatsapp`                                                        |
| `horarios_bloqueados`| `id`, `data`, `horario`, `dia_inteiro`, `motivo`                               |

---

## 5. Resumo das Ações Prioritárias

1. **[IMEDIATO]** Verificar e ativar RLS nas tabelas `agendamentos`, `clientes` e `horarios_bloqueados` (BUG-01 depende disso).
2. **[IMEDIATO]** Criar `UNIQUE INDEX` parcial em `agendamentos (data, horario) WHERE status != 'cancelado'` (BUG-02).
3. **[ALTA PRIORIDADE]** Adicionar validação de data passada em `confirmarAgendamentoFinal()` e `confirmarReagendamento()` (BUG-03 e BUG-05).
4. **[MÉDIA PRIORIDADE]** Substituir `window._perfilAtual` por variável de escopo local (BUG-07).
5. **[BAIXA PRIORIDADE]** Adicionar CSP headers via configuração do servidor de hospedagem (BUG-12).
