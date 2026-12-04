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

// ─── Inicialização ───────────────────────────────────────────

document.addEventListener('DOMContentLoaded', async () => {
  if (window.Servicos) Servicos.iniciar(); // seção "Serviços" (servicos.js)
  if (window.Agenda) Agenda.iniciar(); // página agendar.html (agenda.js)
  await verificarAuth();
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

  const naAgenda = !!document.getElementById('secao-form'); // só existe em agendar.html

  if (!session) {
    // Na página de agendar: mostra o convite de login e, depois de entrar,
    // a cliente volta para cá (com o serviço escolhido, se houver)
    if (naAgenda) {
      document.getElementById('prompt-login').classList.remove('hidden');
      document.getElementById('secao-form').classList.add('hidden');
      sessionStorage.setItem('auth_redirect', 'agendar.html' + window.location.search);
    } else {
      sessionStorage.removeItem('auth_redirect'); // entrar pela página inicial volta para ela
    }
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
  if (naAgenda) {
    document.getElementById('prompt-login').classList.add('hidden');
    document.getElementById('secao-form').classList.remove('hidden');
  }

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

// Leva à página Agendar já com o serviço escolhido ("Agendar" nas obras da seção Serviços)
function selecionarServicoEAgendar(nomeServico) {
  const el = document.getElementById('agendar');
  if (!el) {
    window.location.href = 'agendar.html?servico=' + encodeURIComponent(nomeServico);
    return;
  }
  const cabecalho = document.querySelector('.site-header')?.offsetHeight || 0; // cabeçalho fixo
  const reduzir = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - cabecalho, behavior: reduzir ? 'auto' : 'smooth' });
  if (window.Agenda) Agenda.escolherApenas(nomeServico);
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

// Consulta o banco e calcula os horários livres de um dia — mesmas consultas
// e mesmas regras de antes (getSlotsOcupados / isHorarioValido), sem mexer na tela.
// Retorna { tipo, horarios }:
//   'fechado'     dia da semana sem atendimento
//   'sem-servico' nenhum serviço escolhido
//   'longo'       a combinação não cabe no expediente
//   'bloqueado'   a Ju bloqueou o dia inteiro
//   'lotado'      nenhum horário comporta a duração
//   'ok'          horarios = inícios possíveis ('HH:MM')
// Lança erro se a consulta falhar.
async function buscarDisponibilidade(dataStr, servicoNome) {
  const diaSemana = new Date(dataStr + 'T12:00:00').getDay();
  if (!DIAS_FUNCIONAMENTO.includes(diaSemana)) return { tipo: 'fechado', horarios: [] };
  if (!servicoNome) return { tipo: 'sem-servico', horarios: [] };

  const duracao       = getDuracao(servicoNome);
  const horarioLimite = getHorarioLimite(servicoNome);

  const maxInicioMin = 20 * 60 - duracao;
  if (HORARIOS.every(h => horaParaMinutos(h) > maxInicioMin)) return { tipo: 'longo', horarios: [] };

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

  if (bloqueios?.some(b => b.dia_inteiro)) return { tipo: 'bloqueado', horarios: [] };

  const slotsOcupados = new Set();
  for (const ag of (agendamentos || []))
    getSlotsOcupados(ag.horario.substring(0, 5), ag.servico_nome).forEach(s => slotsOcupados.add(s));
  for (const bl of (bloqueios || []))
    if (!bl.dia_inteiro && bl.horario) slotsOcupados.add(bl.horario.substring(0, 5));

  if (dataStr === obterDataISO(new Date())) {
    const agoraMin = new Date().getHours() * 60 + new Date().getMinutes() + 30;
    HORARIOS.forEach(h => { if (horaParaMinutos(h) <= agoraMin) slotsOcupados.add(h); });
  }

  const horarios = HORARIOS.filter(h => isHorarioValido(h, duracao, slotsOcupados, horarioLimite));
  return { tipo: horarios.length ? 'ok' : 'lotado', horarios };
}

// ─── Agendamento ─────────────────────────────────────────────

// Grava o agendamento (mesmo insert de antes). Retorna { ok: true, nome }
// ou { ok: false, erro: 'sessao' | 'passado' | 'conflito' | 'outro' }.
let _gravandoAgendamento = false;
async function criarAgendamento({ servicoNome, data, horario }) {
  if (_gravandoAgendamento) return { ok: false, erro: 'andamento' }; // anti-duplo clique
  _gravandoAgendamento = true;
  try {
    // Revalida a sessão (pode ter expirado)
    const { data: { session } } = await db.auth.getSession();
    if (!session) {
      sessionStorage.setItem('auth_redirect', 'agendar.html');
      window.location.href = 'auth.html';
      return { ok: false, erro: 'sessao' };
    }

    if (data < obterDataISO(new Date())) return { ok: false, erro: 'passado' };

    const nome     = _perfil?.nome     || '';
    const whatsapp = _perfil?.whatsapp || '';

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

    return { ok: true, nome };
  } catch (err) {
    console.error('Erro ao criar agendamento:', err);
    return { ok: false, erro: err.code === '23505' ? 'conflito' : 'outro' };
  } finally {
    _gravandoAgendamento = false;
  }
}

// ─── Utilitários ─────────────────────────────────────────────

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

