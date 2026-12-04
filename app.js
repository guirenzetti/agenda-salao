// ============================================================
// app.js — Lógica da página pública (clientes)
// ============================================================

const DIAS_FUNCIONAMENTO = [2, 3, 4, 5, 6]; // Terça a Sábado

const HORARIOS = [
  '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '12:00', '12:30', '13:00', '13:30', '14:00', '14:30',
  '15:00', '15:30', '16:00', '16:30', '17:00'
];

const DIAS_SEMANA = [
  'Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira',
  'Quinta-feira', 'Sexta-feira', 'Sábado'
];

// Serviços com duração em minutos — edite aqui para adicionar ou remover
const SERVICOS = [
  { nome: 'Teste de Mechas',                  duracao: 30,  horarioLimite: null,    preco: 'Gratuito',          descricao: 'Antes de qualquer procedimento químico, realizamos um teste cuidadoso em uma mecha dos seus fios para garantir que eles estejam prontos e saudáveis para receber a coloração. Segurança e cuidado com cada detalhe da sua beleza.' },
  { nome: 'Mechas/Reflexo/Luzes',             duracao: 330, horarioLimite: '14:00', preco: 'A partir de R$600', descricao: 'Transforme seus fios com luzes e reflexos que iluminam o rosto e trazem vida ao cabelo. Criamos contrastes suaves ou ousados, personalizados para o seu tom de pele e estilo, para um resultado cheio de movimento e luminosidade.' },
  { nome: 'Mechas/Reflexo/Luzes Meia Cabeça', duracao: 210, horarioLimite: '15:00', preco: 'A partir de R$300', descricao: 'Ideal para quem quer renovar o visual com delicadeza. A técnica é aplicada na parte superior dos fios, criando um efeito luminoso e sofisticado, perfeito para quem busca mais brilho sem uma transformação radical.' },
  { nome: 'Coloração',                        duracao: 120, horarioLimite: null,    preco: 'R$160',             descricao: 'Expresse quem você é através da cor! Seja para cobrir os fios brancos com sutileza ou para uma mudança de visual marcante, nossa coloração é pensada especialmente para você — respeitando a saúde dos fios e realçando a sua beleza natural.' },
  { nome: 'Hidratação',                       duracao: 90,  horarioLimite: null,    preco: 'A partir de R$90',  descricao: 'Um momento de puro mimo para os seus fios. Nossa hidratação devolve o brilho, a maciez e a vitalidade que o cabelo merece, com produtos selecionados para o seu tipo capilar. O resultado é um cabelo sedoso, nutrido e cheio de vida.' },
  { nome: 'Corte',                            duracao: 60,  horarioLimite: null,    preco: 'R$85',              descricao: 'Um bom corte transforma não só o cabelo, mas também a autoestima! Analisamos o formato do rosto, o estilo e o dia a dia de cada cliente para criar um corte que valorize ainda mais a sua personalidade — do clássico ao moderno.' },
  { nome: 'Escova Temporária',                duracao: 180, horarioLimite: null,    preco: 'A partir de R$290', descricao: 'Para aquele visual impecável e cheio de charme! Com técnica e carinho, modelamos os fios com escova e secador para deixar o cabelo liso, volumoso ou ondulado — conforme o seu desejo. Perfeita para ocasiões especiais ou para o dia a dia.' },
  { nome: 'Corte Bordado',                    duracao: 90,  horarioLimite: null,    preco: 'R$85',              descricao: 'Uma técnica artesanal e delicada que elimina as pontas duplas e ressecadas fio a fio, sem abrir mão do comprimento que você tanto ama. O resultado é um cabelo mais leve, brilhoso e cheio de movimento, preservando toda a sua beleza.' },
];

// ID e perfil da cliente autenticada (preenchidos em verificarAuth)
let _clienteId = null;
let _perfil    = null;

// ─── Estado do calendário ─────────────────────────────────────
const MESES_CAL = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const DIAS_CAL  = ['D','S','T','Q','Q','S','S'];
let _calAno, _calMes, _dataSelecionada = null;

// ─── Inicialização ───────────────────────────────────────────

document.addEventListener('DOMContentLoaded', async () => {
  renderizarCards();
  renderizarBotoesServico();
  iniciarCalendario();
  await verificarAuth();
  configurarFormulario();
  // Rola para o hash após tudo carregar — necessário quando se vem de outra página,
  // pois o JS modifica o DOM depois que o browser já tentou posicionar o scroll
  if (window.location.hash) {
    const alvo = document.querySelector(window.location.hash);
    if (alvo) setTimeout(() => alvo.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
  }
});

// ─── Autenticação ────────────────────────────────────────────

async function verificarAuth() {
  const { data: { session } } = await db.auth.getSession();

  if (!session) {
    // Não está logada: mostra o prompt de login
    document.getElementById('prompt-login').classList.remove('hidden');
    document.getElementById('secao-form').classList.add('hidden');
    atualizarHeaderDeslogado();
    return;
  }

  _clienteId = session.user.id;

  // Carrega o perfil para auto-preencher o formulário
  const { data: perfil } = await db
    .from('clientes')
    .select('nome, whatsapp')
    .eq('id', _clienteId)
    .single();

  if (perfil?.nome) perfil.nome = capitalizarNome(perfil.nome);
  _perfil = { ...(perfil || {}), email: session.user.email };


  // Esconde o prompt e mostra o formulário
  document.getElementById('prompt-login').classList.add('hidden');
  document.getElementById('secao-form').classList.remove('hidden');

  atualizarHeaderLogado(perfil);
  atualizarIconeDropdown();

  // Conta da Ju: o botão "Meus Agendamentos" do topo da página leva ao painel
  if (ehContaAdmin(session.user.email)) {
    const linkHero = document.querySelector('.hero-acoes a[href="meus-agendamentos.html"]');
    if (linkHero) linkHero.href = 'painel.html';
  }
}

// Header quando deslogada: botão "Entrar"
function atualizarHeaderDeslogado() {
  document.getElementById('header-auth').innerHTML = `
    <a href="auth.html" class="btn-secundario" style="font-size:0.82rem; padding:0.55rem 1.2rem;">
      Entrar
    </a>`;
}

// Header quando logada: dropdown com nome + opções
function atualizarHeaderLogado(perfil) {
  const ehAdmin = ehContaAdmin(_perfil?.email);
  // A conta da Ju não tem perfil com nome: no cabeçalho ela aparece como "Ju"
  const nome = ehAdmin ? 'Ju' : (perfil?.nome?.split(' ')[0] || 'Olá');
  const primeiroNome = nome.charAt(0).toUpperCase() + nome.slice(1).toLowerCase();
  const inicial = primeiroNome.charAt(0);
  document.getElementById('header-auth').innerHTML = `
    <div class="user-dropdown" id="user-dropdown">
      <button type="button" class="user-dropdown-btn" onclick="toggleDropdown(event)" id="user-dropdown-btn"
              aria-haspopup="menu" aria-expanded="false" aria-controls="user-dropdown-menu">
        <span class="user-dropdown-avatar" aria-hidden="true">${escaparHTML(inicial)}</span>
        <span class="user-dropdown-btn-nome">${escaparHTML(primeiroNome)}</span>
        <i class="ti ti-chevron-down user-dropdown-arrow" aria-hidden="true"></i>
      </button>
      <div class="user-dropdown-menu hidden" id="user-dropdown-menu" role="menu" aria-label="Menu da conta">
        <div class="user-dropdown-header">
          <div class="user-dropdown-header-avatar" aria-hidden="true">${escaparHTML(inicial)}</div>
          <div class="user-dropdown-header-info">
            <div class="user-dropdown-header-sub">Bem-vinda de volta ✦</div>
            <div class="user-dropdown-header-nome">${escaparHTML(primeiroNome)}</div>
          </div>
          <button type="button" class="user-dropdown-fechar" onclick="toggleDropdown(event)" aria-label="Fechar menu">
            <i class="ti ti-x" aria-hidden="true"></i>
          </button>
        </div>
        <div class="user-dropdown-lista">
          <button type="button" role="menuitem" class="user-dropdown-item" onclick="abrirModalPerfil()">
            <span class="user-dropdown-item-icon"><i class="ti ti-user-edit" aria-hidden="true"></i></span>
            <span class="user-dropdown-item-texto">Editar informações</span>
            <i class="ti ti-chevron-right user-dropdown-item-seta" aria-hidden="true"></i>
          </button>
          ${ehAdmin ? `
          <a role="menuitem" href="painel.html" class="user-dropdown-item">
            <span class="user-dropdown-item-icon"><i class="ti ti-layout-dashboard" aria-hidden="true"></i></span>
            <span class="user-dropdown-item-texto">Painel</span>
            <i class="ti ti-chevron-right user-dropdown-item-seta" aria-hidden="true"></i>
          </a>` : `
          <a role="menuitem" href="meus-agendamentos.html" class="user-dropdown-item">
            <span class="user-dropdown-item-icon"><i class="ti ti-calendar-event" aria-hidden="true"></i></span>
            <span class="user-dropdown-item-texto">Meus agendamentos</span>
            <i class="ti ti-chevron-right user-dropdown-item-seta" aria-hidden="true"></i>
          </a>`}
          <button type="button" role="menuitemcheckbox" aria-checked="false" id="item-tema"
                  class="user-dropdown-item user-dropdown-tema"
                  onclick="event.stopPropagation();alternarTema();atualizarIconeDropdown()">
            <span class="user-dropdown-item-icon"><i class="ti ti-moon" aria-hidden="true"></i></span>
            <span class="user-dropdown-item-texto">Modo escuro</span>
            <span class="toggle-tema" id="toggle-tema" aria-hidden="true"><span class="toggle-tema-bolinha"></span></span>
          </button>
        </div>
        <div class="user-dropdown-divider" role="separator"></div>
        <div class="user-dropdown-lista">
          <button type="button" role="menuitem" class="user-dropdown-item sair" onclick="sairConta()">
            <span class="user-dropdown-item-icon"><i class="ti ti-logout" aria-hidden="true"></i></span>
            <span class="user-dropdown-item-texto">Sair</span>
          </button>
        </div>
      </div>
    </div>`;
}


// ─── Menu do usuário: abertura/fechamento animados ───
let _menuTimer = null;

function abrirMenuUsuario() {
  const menu = document.getElementById('user-dropdown-menu');
  const btn  = document.getElementById('user-dropdown-btn');
  if (!menu || !btn) return;
  clearTimeout(_menuTimer);
  menu.classList.remove('hidden', 'fechando');
  btn.classList.add('aberto');
  btn.setAttribute('aria-expanded', 'true');
}

function fecharMenuUsuario() {
  const menu = document.getElementById('user-dropdown-menu');
  const btn  = document.getElementById('user-dropdown-btn');
  if (btn) { btn.classList.remove('aberto'); btn.setAttribute('aria-expanded', 'false'); }
  if (!menu || menu.classList.contains('hidden') || menu.classList.contains('fechando')) return;
  menu.classList.add('fechando');
  clearTimeout(_menuTimer);
  _menuTimer = setTimeout(() => {
    menu.classList.add('hidden');
    menu.classList.remove('fechando');
  }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 160);
}

function toggleDropdown(e) {
  e.stopPropagation();
  const menu = document.getElementById('user-dropdown-menu');
  const aberto = menu && !menu.classList.contains('hidden') && !menu.classList.contains('fechando');
  aberto ? fecharMenuUsuario() : abrirMenuUsuario();
}

// Clique fora fecha o menu. Cliques em áreas neutras do próprio menu (cabeçalho,
// espaços entre opções) são ignorados; as opções fecham o menu ao executar a ação.
document.addEventListener('click', e => {
  const dentro = e.target.closest && e.target.closest('#user-dropdown-menu');
  if (dentro && !e.target.closest('.user-dropdown-item:not(.user-dropdown-tema)')) return;
  fecharMenuUsuario();
});

document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const menu = document.getElementById('user-dropdown-menu');
  if (menu && !menu.classList.contains('hidden')) {
    fecharMenuUsuario();
    document.getElementById('user-dropdown-btn')?.focus();
  }
});

function atualizarIconeDropdown() {
  const escuro  = document.documentElement.getAttribute('data-theme') === 'dark';
  const toggle  = document.getElementById('toggle-tema');
  const item    = document.getElementById('item-tema');
  if (toggle) toggle.classList.toggle('ativo', escuro);
  if (item)   item.setAttribute('aria-checked', String(escuro));
}


function abrirModalPerfil() {
  document.getElementById('perfil-nome').value            = _perfil?.nome     || '';
  document.getElementById('perfil-whatsapp').value        = _perfil?.whatsapp || '';
  document.getElementById('perfil-email').value           = _perfil?.email    || '';
  document.getElementById('perfil-nova-senha').value      = '';
  document.getElementById('perfil-confirmar-senha').value = '';
  const erroEl = document.getElementById('perfil-erro');
  erroEl.style.display = 'none';
  erroEl.className = 'alerta-erro';
  document.getElementById('modal-perfil').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function fecharModalPerfil() {
  document.getElementById('modal-perfil').classList.add('hidden');
  document.body.style.overflow = '';
}

async function salvarPerfil() {
  const nome           = capitalizarNome(document.getElementById('perfil-nome').value);
  const whatsapp       = document.getElementById('perfil-whatsapp').value.trim();
  const email          = document.getElementById('perfil-email').value.trim();
  const novaSenha      = document.getElementById('perfil-nova-senha').value;
  const confirmarSenha = document.getElementById('perfil-confirmar-senha').value;
  const erroEl         = document.getElementById('perfil-erro');
  const btn            = document.getElementById('btn-salvar-perfil');

  erroEl.className = 'alerta-erro';

  if (!nome) { erroEl.textContent = 'Por favor, informe seu nome.'; erroEl.style.display = 'block'; return; }
  if (novaSenha && novaSenha !== confirmarSenha) { erroEl.textContent = 'As senhas não coincidem.'; erroEl.style.display = 'block'; return; }
  if (novaSenha && novaSenha.length < 6) { erroEl.textContent = 'A nova senha deve ter pelo menos 6 caracteres (letras ou números).'; erroEl.style.display = 'block'; return; }

  btn.disabled = true;
  btn.textContent = 'Salvando...';

  const { error } = await db.from('clientes').update({ nome, whatsapp }).eq('id', _clienteId);
  if (error) {
    erroEl.textContent = 'Erro ao salvar. Tente novamente.';
    erroEl.style.display = 'block';
    btn.disabled = false;
    btn.textContent = 'Salvar';
    return;
  }

  _perfil.nome     = nome;
  _perfil.whatsapp = whatsapp;

  const authUpdates = {};
  if (email && email !== _perfil?.email) authUpdates.email    = email;
  if (novaSenha)                         authUpdates.password = novaSenha;

  if (Object.keys(authUpdates).length > 0) {
    const { error: errAuth } = await db.auth.updateUser(authUpdates);
    if (errAuth) {
      erroEl.textContent = 'Dados pessoais salvos, mas erro ao atualizar e-mail/senha.';
      erroEl.style.display = 'block';
      btn.disabled = false;
      btn.textContent = 'Salvar';
      return;
    }
    if (authUpdates.email) _perfil.email = email;
  }

  fecharModalPerfil();
  btn.disabled = false;
  btn.textContent = 'Salvar';
}

function sairConta() {
  document.getElementById('modal-sair').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function fecharModalSair() {
  document.getElementById('modal-sair').classList.add('hidden');
  document.body.style.overflow = '';
}

async function confirmarSaida() {
  await db.auth.signOut();
  window.location.reload();
}

// ─── Serviços ────────────────────────────────────────────────

function renderizarCards() {
  const grid = document.getElementById('servicos-grid');
  // Lista editorial numerada; <wbr> após "/" permite quebra elegante em nomes longos
  grid.innerHTML = SERVICOS.map((s, i) => `
    <button type="button" class="servico-item" onclick="abrirModalServico(${i})">
      <span class="servico-item-num">${String(i + 1).padStart(2, '0')}</span>
      <span class="servico-item-corpo">
        <span class="servico-item-nome">${escaparHTML(s.nome).replace(/\//g, '/<wbr>')}</span>
        <span class="servico-item-duracao"><i class="ti ti-clock" aria-hidden="true"></i>${formatarDuracao(s.duracao)}</span>
      </span>
      <span class="servico-item-seta" aria-hidden="true"><i class="ti ti-arrow-up-right"></i></span>
    </button>
  `).join('');
}

// ─── Modal de Serviço ────────────────────────────────────────

let _modalServicoNome = null;
let _modalServicoTimer = null; // ocultação adiada para a animação de saída

function abrirModalServico(idx) {
  const s = SERVICOS[idx];
  _modalServicoNome = s.nome;
  document.getElementById('modal-servico-titulo').textContent = s.nome;
  document.getElementById('modal-servico-duracao').textContent = formatarDuracao(s.duracao);
  document.getElementById('modal-servico-desc').textContent = s.descricao;
  const modal = document.getElementById('modal-servico');
  clearTimeout(_modalServicoTimer);
  modal.classList.remove('fechando', 'hidden');
  modal.querySelector('.ms-corpo').scrollTop = 0;
  document.body.style.overflow = 'hidden';
}

function fecharModalServico() {
  const modal = document.getElementById('modal-servico');
  document.body.style.overflow = '';
  _modalServicoNome = null;
  if (modal.classList.contains('hidden')) return;
  const reduzir = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  modal.classList.add('fechando');
  clearTimeout(_modalServicoTimer);
  _modalServicoTimer = setTimeout(() => {
    modal.classList.add('hidden');
    modal.classList.remove('fechando');
  }, reduzir ? 0 : 280);
}

function agendarDoModal() {
  const nome = _modalServicoNome;
  fecharModalServico();
  selecionarServicoEAgendar(nome);
}

function selecionarServicoEAgendar(nomeServico) {
  const el = document.getElementById('agendar');
  window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY + 120, behavior: 'smooth' });
  setTimeout(() => {
    // Desmarca todos os serviços selecionados
    document.querySelectorAll('.btn-servico.selecionado').forEach(b => b.classList.remove('selecionado'));

    // Seleciona apenas o clicado
    const btn = [...document.querySelectorAll('.btn-servico')].find(
      b => b.querySelector('.btn-servico-nome')?.textContent === nomeServico
    );
    if (btn) {
      btn.classList.add('selecionado');
      document.getElementById('servico').value = nomeServico;
      document.getElementById('servico').dispatchEvent(new Event('change'));
      atualizarResumoServicos([nomeServico]);
    }
  }, 600);
}

function renderizarBotoesServico() {
  const container = document.getElementById('servicos-botoes');
  container.innerHTML = '';
  SERVICOS.forEach(s => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-servico';
    // Apresentação: caixa de marcação + nome/duração + etiqueta "Selecionado".
    // .btn-servico-nome continua contendo apenas o nome (usado pela lógica abaixo).
    btn.innerHTML = `
      <span class="btn-servico-check" aria-hidden="true"><i class="ti ti-plus btn-servico-check-mais"></i><i class="ti ti-check btn-servico-check-ok"></i></span>
      <span class="btn-servico-info">
        <span class="btn-servico-nome">${escaparHTML(s.nome)}</span>
        <span class="btn-servico-meta">
          <span class="btn-servico-duracao"><i class="ti ti-clock" aria-hidden="true"></i>${formatarDuracao(s.duracao)}</span>
          <span class="btn-servico-tag" aria-hidden="true"><i class="ti ti-check"></i>Selecionado</span>
        </span>
      </span>`;
    // Acessibilidade: espelha a classe .selecionado em aria-pressed, sem tocar na lógica
    btn.setAttribute('aria-pressed', 'false');
    new MutationObserver(() => btn.setAttribute('aria-pressed', String(btn.classList.contains('selecionado'))))
      .observe(btn, { attributes: true, attributeFilter: ['class'] });
    btn.addEventListener('click', () => {
      const EXCLUSIVOS = ['Mechas/Reflexo/Luzes', 'Mechas/Reflexo/Luzes Meia Cabeça'];
      const esteNome = s.nome;

      // Se este botão é exclusivo e vai ser selecionado, remove o outro exclusivo
      if (EXCLUSIVOS.includes(esteNome) && !btn.classList.contains('selecionado')) {
        const outro = EXCLUSIVOS.find(n => n !== esteNome);
        [...document.querySelectorAll('.btn-servico.selecionado')].forEach(b => {
          if (b.querySelector('.btn-servico-nome').textContent === outro)
            b.classList.remove('selecionado');
        });
      }

      btn.classList.toggle('selecionado');
      const selecionados = [...document.querySelectorAll('.btn-servico.selecionado')]
        .map(b => b.querySelector('.btn-servico-nome').textContent);
      document.getElementById('servico').value = selecionados.join(' + ');
      document.getElementById('servico').dispatchEvent(new Event('change'));
      atualizarResumoServicos(selecionados);
    });
    container.appendChild(btn);
  });
}

function atualizarResumoServicos(selecionados) {
  let resumo = document.getElementById('resumo-servicos');
  if (!resumo) {
    resumo = document.createElement('div');
    resumo.id = 'resumo-servicos';
    resumo.className = 'resumo-servicos';
    document.getElementById('servicos-botoes').after(resumo);
  }
  if (selecionados.length < 2) { resumo.innerHTML = ''; return; }
  const duracaoTotal = selecionados.reduce((t, nome) => t + (SERVICOS.find(s => s.nome === nome)?.duracao ?? 30), 0);
  resumo.innerHTML = `<span class="resumo-servicos-texto"><i class="ti ti-clock" aria-hidden="true"></i> Tempo total: <strong>${formatarDuracao(duracaoTotal)}</strong></span>`;
}

// ─── Formulário ──────────────────────────────────────────────

function configurarFormulario() {
  document.getElementById('data').min = obterDataISO(new Date());

  document.getElementById('data').addEventListener('change', e => {
    atualizarHorarios(e.target.value);
  });

  // Ao mudar o serviço, revela o passo de data e recarrega horários
  document.getElementById('servico').addEventListener('change', () => {
    document.getElementById('horario-selecionado').value = '';
    document.querySelectorAll('.btn-horario.selecionado').forEach(b => b.classList.remove('selecionado'));
    revelarPassoData();
    const data = document.getElementById('data').value;
    if (data) atualizarHorarios(data);
  });

  document.getElementById('form-agendamento').addEventListener('submit', async e => {
    e.preventDefault();
    await submeterAgendamento();
  });
}

// ─── Cálculo de disponibilidade ──────────────────────────────

function getDuracao(servicoNome) {
  const nomes = servicoNome.split(' + ').map(n => n.trim());
  return nomes.reduce((total, nome) => total + (SERVICOS.find(s => s.nome === nome)?.duracao ?? 30), 0);
}

function getHorarioLimite(servicoNome) {
  const limites = servicoNome.split(' + ')
    .map(nome => SERVICOS.find(s => s.nome === nome.trim())?.horarioLimite)
    .filter(Boolean);
  if (limites.length === 0) return null;
  return limites.sort()[0]; // mais restritivo (mais cedo)
}

function horaParaMinutos(hora) {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
}

function minutosParaHora(min) {
  return `${String(Math.floor(min / 60)).padStart(2,'0')}:${String(min % 60).padStart(2,'0')}`;
}

// Retorna todos os slots bloqueados por um agendamento:
// slots do serviço + 1 slot de intervalo obrigatório após o término
function getSlotsOcupados(horarioInicio, servicoNome) {
  const duracao   = getDuracao(servicoNome);
  const inicioMin = horaParaMinutos(horarioInicio);
  const slots     = new Set();
  for (let m = 0; m < duracao; m += 30) slots.add(minutosParaHora(inicioMin + m));
  slots.add(minutosParaHora(inicioMin + duracao)); // intervalo obrigatório
  return slots;
}

// Verifica se um slot é início válido para o serviço selecionado
function isHorarioValido(horarioInicio, duracao, slotsOcupados, horarioLimite = null) {
  const inicioMin = horaParaMinutos(horarioInicio);

  // Serviço deve terminar até 20:00
  if (inicioMin + duracao > 20 * 60) return false;

  // Bloqueia horários após o limite definido para o serviço (ex: mechas)
  if (horarioLimite && inicioMin > horaParaMinutos(horarioLimite)) return false;

  for (let m = 0; m < duracao; m += 30) {
    const slot = minutosParaHora(inicioMin + m);
    if (slotsOcupados.has(slot)) return false;
  }
  const buffer = minutosParaHora(inicioMin + duracao);
  if (HORARIOS.includes(buffer) && slotsOcupados.has(buffer)) return false;
  return true;
}

async function atualizarHorarios(dataStr) {
  const container = document.getElementById('horario-container');
  document.getElementById('horario-selecionado').value = '';

  if (!dataStr) { container.innerHTML = ''; return; }

  const diaSemana = new Date(dataStr + 'T12:00:00').getDay();
  if (!DIAS_FUNCIONAMENTO.includes(diaSemana)) {
    container.innerHTML = `
      <div class="aviso-dia-fechado">
        <span><i class="ti ti-alert-triangle" aria-hidden="true"></i></span>
        Não atendemos às ${DIAS_SEMANA[diaSemana]}s.<br>
        Por favor, escolha entre <strong>terça e sábado</strong>.
      </div>`;
    return;
  }

  const servicoNome = document.getElementById('servico').value;
  if (!servicoNome) {
    container.innerHTML = `
      <div class="aviso-dia-fechado" style="background:var(--primary-light);border-color:var(--primary);color:var(--primary-dark);">
        <span><i class="ti ti-arrow-up" aria-hidden="true"></i></span>
        Selecione um serviço acima para ver os horários disponíveis.
      </div>`;
    return;
  }

  const duracao       = getDuracao(servicoNome);
  const horarioLimite = getHorarioLimite(servicoNome);

  const maxInicioMin = 20 * 60 - duracao;
  if (HORARIOS.every(h => horaParaMinutos(h) > maxInicioMin)) {
    container.innerHTML = `
      <div class="aviso-dia-fechado">
        <span><i class="ti ti-alert-triangle" aria-hidden="true"></i></span>
        A combinação de serviços selecionada é longa demais para o horário de atendimento.<br>
        Tente desmarcar algum serviço para liberar horários.
      </div>`;
    return;
  }

  container.innerHTML = '<div class="carregando-horarios">Verificando disponibilidade...</div>';

  try {
    // Horários ocupados do dia, sem dados pessoais (função do banco; ver
    // supabase/migrations/20261204000001_horarios_ocupados.sql)
    const { data: agendamentos, error: errAg } = await db
      .rpc('horarios_ocupados', { p_data: dataStr });
    if (errAg) throw errAg;

    const { data: bloqueios, error: errBl } = await db
      .from('horarios_bloqueados')
      .select('horario, dia_inteiro')
      .eq('data', dataStr);
    if (errBl) throw errBl;

    if (bloqueios?.some(b => b.dia_inteiro)) {
      container.innerHTML = `
        <div class="aviso-dia-fechado">
          <span><i class="ti ti-calendar-off" aria-hidden="true"></i></span>
          Sem atendimento neste dia. Por favor, escolha outra data.
        </div>`;
      return;
    }

    const slotsOcupados = new Set();

    for (const ag of (agendamentos || []))
      getSlotsOcupados(ag.horario.substring(0, 5), ag.servico_nome).forEach(s => slotsOcupados.add(s));

    for (const bl of (bloqueios || []))
      if (!bl.dia_inteiro && bl.horario) slotsOcupados.add(bl.horario.substring(0, 5));

    if (dataStr === obterDataISO(new Date())) {
      const agoraMin = new Date().getHours() * 60 + new Date().getMinutes() + 30;
      HORARIOS.forEach(h => { if (horaParaMinutos(h) <= agoraMin) slotsOcupados.add(h); });
    }

    const temHorario = HORARIOS.some(h => isHorarioValido(h, duracao, slotsOcupados, horarioLimite));
    if (!temHorario) {
      const temSlotSemOcupacao = HORARIOS.some(h => horaParaMinutos(h) <= maxInicioMin);
    container.innerHTML = `
        <div class="aviso-dia-fechado">
          <span><i class="ti ti-calendar-off" aria-hidden="true"></i></span>
          Não há horário disponível para <strong>${escaparHTML(servicoNome)}</strong> nesta data.<br>
          ${temSlotSemOcupacao ? 'Tente outro dia.' : 'Tente desmarcar algum serviço ou escolher outro dia.'}
        </div>`;
      return;
    }

    container.innerHTML = `
      <div class="horarios-label">Escolha um horário disponível</div>
      <div class="horarios-grid">
        ${HORARIOS.filter(h => isHorarioValido(h, duracao, slotsOcupados, horarioLimite))
          .map(h => `<button
            type="button"
            class="btn-horario disponivel"
            data-horario="${h}"
            onclick="selecionarHorario(this)"
          >${h}</button>`).join('')}
      </div>`;
  } catch (err) {
    console.error('Erro ao buscar horários:', err);
    container.innerHTML = '<p class="erro-carregamento">Erro ao verificar horários. Tente novamente.</p>';
  }
}

function selecionarHorario(btn) {
  document.querySelectorAll('.btn-horario.selecionado').forEach(b => b.classList.remove('selecionado'));
  btn.classList.add('selecionado');
  document.getElementById('horario-selecionado').value = btn.dataset.horario;
}

// ─── Agendamento ─────────────────────────────────────────────

function submeterAgendamento() {
  const servicoNome = document.getElementById('servico').value;
  const data        = document.getElementById('data').value;
  const horario     = document.getElementById('horario-selecionado').value;

  if (!servicoNome) return mostrarErro('Por favor, selecione um serviço.');
  if (!data)        return mostrarErro('Por favor, selecione uma data.');
  if (!horario)     return mostrarErro('Por favor, selecione um horário disponível.');

  const [y, m, d] = data.split('-');
  const dataFmt = `${d} de ${MESES_CAL[parseInt(m)-1]} de ${y}`;

  document.getElementById('conf-servico').textContent  = servicoNome;
  document.getElementById('conf-data').textContent     = dataFmt;
  document.getElementById('conf-horario').textContent  = horario;

  document.getElementById('modal-confirmar-ag').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function fecharModalConfirmar() {
  document.getElementById('modal-confirmar-ag').classList.add('hidden');
  document.body.style.overflow = '';
}

async function confirmarAgendamentoFinal() {
  // Guarda anti-duplo clique — impede segunda chamada antes da primeira terminar
  const btnConfirmar = document.getElementById('btn-confirmar-final');
  if (btnConfirmar.disabled) return;
  btnConfirmar.disabled = true;

  // Revalida a sessão (pode ter expirado)
  const { data: { session } } = await db.auth.getSession();
  if (!session) {
    sessionStorage.setItem('auth_redirect', 'index.html#agendar');
    window.location.href = 'auth.html';
    return;
  }

  fecharModalConfirmar();

  const btn = document.getElementById('btn-agendar');
  btn.disabled = true;
  btn.textContent = 'Aguarde...';

  const data = document.getElementById('data').value;
  if (data < obterDataISO(new Date())) {
    mostrarErro('Não é possível agendar datas no passado.');
    btn.disabled = false;
    btn.textContent = 'Confirmar Agendamento';
    btnConfirmar.disabled = false;
    return;
  }

  const nome        = _perfil?.nome     || '';
  const whatsapp    = _perfil?.whatsapp || '';
  const servicoNome = document.getElementById('servico').value;
  const horario     = document.getElementById('horario-selecionado').value;

  try {
    const { error } = await db
      .from('agendamentos')
      .insert([{
        cliente_id:   session.user.id,
        nome_cliente: nome,
        whatsapp:     whatsapp,
        servico_nome: servicoNome,
        data:         data,
        horario:      horario + ':00',
        status:       'confirmado'
      }]);

    if (error) throw error;

    exibirConfirmacao({ nome, servico: servicoNome, data, horario });

  } catch (err) {
    console.error('Erro ao criar agendamento:', err);
    if (err.code === '23505') {
      mostrarErro('Este horário acabou de ser reservado. Escolha outro horário.');
      await atualizarHorarios(data);
    } else {
      mostrarErro('Ocorreu um erro. Por favor, tente novamente.');
    }
    btn.disabled = false;
    btn.textContent = 'Confirmar Agendamento';
    btnConfirmar.disabled = false;
  }
}

function exibirConfirmacao(dados) {
  document.getElementById('secao-form').classList.add('hidden');

  const wrap = document.getElementById('confirmacao').querySelector('.confirmacao-wrap');
  wrap.innerHTML = `
    <div class="confirmacao-icone"><i class="ti ti-check" aria-hidden="true"></i></div>
    <h2 class="confirmacao-titulo">Horário Confirmado!</h2>
    <p class="confirmacao-subtitulo">Seu agendamento está reservado</p>

    <div class="confirmacao-detalhes">
      <div class="detalhe-item">
        <span class="detalhe-label">Nome</span>
        <span class="detalhe-valor">${escaparHTML(dados.nome)}</span>
      </div>
      <div class="detalhe-item">
        <span class="detalhe-label">Serviço</span>
        <span class="detalhe-valor">${escaparHTML(dados.servico)}</span>
      </div>
      <div class="detalhe-item">
        <span class="detalhe-label">Data</span>
        <span class="detalhe-valor">${formatarDataExibicao(dados.data)}</span>
      </div>
      <div class="detalhe-item">
        <span class="detalhe-label">Horário</span>
        <span class="detalhe-valor">${dados.horario}</span>
      </div>
    </div>

    <p class="confirmacao-aviso">
      Até lá! Para cancelar ou remarcar, acesse
      <a href="meus-agendamentos.html">Meus Agendamentos</a>.
    </p>

    <div style="display:flex; gap:1rem; justify-content:center; flex-wrap:wrap;">
      <a href="meus-agendamentos.html" class="btn-primario">Ver meus agendamentos</a>
      <button class="btn-secundario" onclick="resetarFormulario()">Agendar novamente</button>
    </div>`;

  document.getElementById('confirmacao').classList.remove('hidden');
  document.getElementById('confirmacao').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function resetarFormulario() {
  document.getElementById('servico').value = '';
  document.querySelectorAll('.btn-servico').forEach(b => b.classList.remove('selecionado'));
  atualizarResumoServicos([]);
  document.getElementById('data').value = '';
  _dataSelecionada = null;
  renderizarCalendario();
  document.getElementById('horario-container').innerHTML = '';
  document.getElementById('horario-selecionado').value = '';
  document.querySelector('.alerta-erro')?.remove();
  document.getElementById('confirmacao').classList.add('hidden');
  document.getElementById('btn-agendar').disabled = false;
  document.getElementById('btn-agendar').textContent = 'Confirmar Agendamento';
  // Volta passo 2 para oculto
  const passoDados = document.getElementById('passo-data');
  if (passoDados) { passoDados.classList.add('oculto-passo'); passoDados.classList.remove('entrando'); }
  const secao = document.getElementById('secao-form');
  secao.classList.remove('hidden');
  document.getElementById('agendar').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ─── Calendário customizado ──────────────────────────────────

function iniciarCalendario() {
  const hoje = new Date();
  _calAno = hoje.getFullYear();
  _calMes = hoje.getMonth();
  renderizarCalendario();
}

function renderizarCalendario() {
  const hoje = new Date(); hoje.setHours(0,0,0,0);
  const hojeISO = obterDataISO(hoje);
  const primeiroDia = new Date(_calAno, _calMes, 1).getDay();
  const diasNoMes   = new Date(_calAno, _calMes + 1, 0).getDate();
  const podeVoltar  = new Date(_calAno, _calMes, 1) > new Date(hoje.getFullYear(), hoje.getMonth(), 1);

  let html = `
    <div class="cal-nav-header">
      <button class="cal-btn-nav" type="button" onclick="event.stopPropagation();calNavMes(-1)" aria-label="Mês anterior" ${!podeVoltar ? 'disabled' : ''}><i class="ti ti-chevron-left" aria-hidden="true"></i></button>
      <span class="cal-mes-label">${MESES_CAL[_calMes]} ${_calAno}</span>
      <button class="cal-btn-nav" type="button" onclick="event.stopPropagation();calNavMes(1)" aria-label="Próximo mês"><i class="ti ti-chevron-right" aria-hidden="true"></i></button>
    </div>
    <div class="cal-grid">
      ${DIAS_CAL.map(d => `<div class="cal-dia-label">${d}</div>`).join('')}
  `;

  for (let i = 0; i < primeiroDia; i++) html += `<div class="cal-dia vazio"></div>`;

  for (let d = 1; d <= diasNoMes; d++) {
    const iso = `${_calAno}-${String(_calMes+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const passado   = iso < hojeISO;
    const ehHoje    = iso === hojeISO;
    const selecionado = iso === _dataSelecionada;
    let cls = 'cal-dia';
    if (passado)     cls += ' passado';
    if (ehHoje && !selecionado) cls += ' hoje';
    if (selecionado) cls += ' selecionado';
    const click = passado ? '' : `onclick="selecionarDataCal('${iso}')"`;
    html += `<div class="${cls}" ${click}>${d}</div>`;
  }

  html += `</div>`;
  document.getElementById('calendario').innerHTML = html;
}

function calNavMes(dir) {
  _calMes += dir;
  if (_calMes < 0)  { _calMes = 11; _calAno--; }
  if (_calMes > 11) { _calMes = 0;  _calAno++; }
  renderizarCalendario();
}

function selecionarDataCal(iso) {
  _dataSelecionada = iso;
  document.getElementById('data').value = iso;
  document.getElementById('data').dispatchEvent(new Event('change'));
  renderizarCalendario();
  const container = document.getElementById('horario-container');
  if (container) setTimeout(() => container.scrollIntoView({ behavior: 'smooth', block: 'center' }), 100);
}

function revelarPassoData() {
  const passo = document.getElementById('passo-data');
  if (!passo || !passo.classList.contains('oculto-passo')) return;
  passo.classList.remove('oculto-passo');
  requestAnimationFrame(() => requestAnimationFrame(() => passo.classList.add('entrando')));
}

// ─── Utilitários ─────────────────────────────────────────────

function mostrarErro(msg) {
  document.querySelector('.alerta-erro')?.remove();
  const el = document.createElement('div');
  el.className = 'alerta-erro';
  el.textContent = msg;
  const form = document.getElementById('form-agendamento');
  form.insertBefore(el, form.firstChild);
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  setTimeout(() => el.remove(), 6000);
}

function obterDataISO(date) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}

function formatarDataExibicao(dateStr) {
  const d = new Date(dateStr + 'T12:00:00');
  return `${DIAS_SEMANA[d.getDay()]}, ${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()}`;
}

function formatarDuracao(minutos) {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h}h`;
  return `${h}h${m}min`;
}

// Primeira letra de cada palavra em maiúscula ("ângela maria" → "Ângela Maria").
// Não usa \b\w porque, em JavaScript, \w não reconhece letras acentuadas.
function capitalizarNome(texto) {
  return texto.trim().toLowerCase().replace(/(^|\s)(\S)/g, (_, espaco, letra) => espaco + letra.toUpperCase());
}

function escaparHTML(str) {
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

