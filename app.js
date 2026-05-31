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
  { nome: 'Teste de Mechas',                  duracao: 30,  horarioLimite: null  },
  { nome: 'Mechas/Reflexo/Luzes',             duracao: 330, horarioLimite: '14:00' },
  { nome: 'Mechas/Reflexo/Luzes Meia Cabeça', duracao: 210, horarioLimite: '15:00' },
  { nome: 'Coloração',                        duracao: 120, horarioLimite: null  },
  { nome: 'Hidratação',                       duracao: 90,  horarioLimite: null  },
  { nome: 'Corte',                            duracao: 60,  horarioLimite: null  },
  { nome: 'Escova Temporária',                duracao: 180, horarioLimite: null  },
  { nome: 'Corte Bordado',                    duracao: 90,  horarioLimite: null  },
];

// ID da cliente autenticada (preenchido em verificarAuth)
let _clienteId = null;

// ─── Inicialização ───────────────────────────────────────────

document.addEventListener('DOMContentLoaded', async () => {
  renderizarCards();
  preencherDropdown();
  await verificarAuth();
  configurarFormulario();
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

  // Preenche os campos do perfil e os oculta — cliente não precisa redigitar
  if (perfil) {
    document.getElementById('nome').value    = perfil.nome;
    document.getElementById('whatsapp').value = perfil.whatsapp;
    document.getElementById('nome').closest('.form-group').style.display    = 'none';
    document.getElementById('whatsapp').closest('.form-group').style.display = 'none';
  }

  // Esconde o prompt e mostra o formulário
  document.getElementById('prompt-login').classList.add('hidden');
  document.getElementById('secao-form').classList.remove('hidden');

  atualizarHeaderLogado(perfil);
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
  const nome = perfil?.nome?.split(' ')[0] || 'Olá';
  const primeiroNome = nome.charAt(0).toUpperCase() + nome.slice(1).toLowerCase();
  const inicial = primeiroNome.charAt(0);
  document.getElementById('header-auth').innerHTML = `
    <div class="user-dropdown" id="user-dropdown">
      <button class="user-dropdown-btn" onclick="toggleDropdown(event)" id="user-dropdown-btn">
        <span class="user-dropdown-avatar">${escaparHTML(inicial)}</span>
        ${escaparHTML(primeiroNome)}
        <span class="user-dropdown-arrow">▼</span>
      </button>
      <div class="user-dropdown-menu hidden" id="user-dropdown-menu">
        <div class="user-dropdown-header">
          <div class="user-dropdown-header-avatar">${escaparHTML(inicial)}</div>
          <div>
            <div class="user-dropdown-header-nome">${escaparHTML(primeiroNome)}</div>
            <div class="user-dropdown-header-sub">Bem-vinda de volta ✦</div>
          </div>
        </div>
        <a href="meus-agendamentos.html" class="user-dropdown-item">
          <span class="user-dropdown-item-icon">🗓</span>
          Meus agendamentos
        </a>
        <div class="user-dropdown-divider"></div>
        <button class="user-dropdown-item sair" onclick="sairConta()">
          <span class="user-dropdown-item-icon">↩</span>
          Sair
        </button>
      </div>
    </div>`;
}

function toggleDropdown(e) {
  e.stopPropagation();
  const menu = document.getElementById('user-dropdown-menu');
  const btn  = document.getElementById('user-dropdown-btn');
  const aberto = !menu.classList.contains('hidden');
  menu.classList.toggle('hidden');
  btn.classList.toggle('aberto', !aberto);
}

document.addEventListener('click', () => {
  const menu = document.getElementById('user-dropdown-menu');
  const btn  = document.getElementById('user-dropdown-btn');
  if (menu) { menu.classList.add('hidden'); }
  if (btn)  { btn.classList.remove('aberto'); }
});

// Desloga e recarrega a página
async function sairConta() {
  await db.auth.signOut();
  window.location.reload();
}

// ─── Serviços ────────────────────────────────────────────────

function renderizarCards() {
  const grid = document.getElementById('servicos-grid');
  grid.innerHTML = SERVICOS.map((s, i) => `
    <div class="card-servico animar" style="animation-delay:${i * 0.08}s">
      <div class="card-servico-icone">✦</div>
      <h3 class="card-servico-nome">${escaparHTML(s.nome)}</h3>
      <div class="card-servico-duracao">${formatarDuracao(s.duracao)}</div>
      <div class="card-servico-preco">Consulte</div>
    </div>
  `).join('');
}

function preencherDropdown() {
  const sel = document.getElementById('servico');
  sel.innerHTML =
    '<option value="" disabled selected>Selecione um serviço</option>' +
    SERVICOS.map(s =>
      `<option value="${escaparAttr(s.nome)}">${escaparHTML(s.nome)}</option>`
    ).join('');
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
  return SERVICOS.find(s => s.nome === servicoNome)?.duracao ?? 30;
}

function getHorarioLimite(servicoNome) {
  return SERVICOS.find(s => s.nome === servicoNome)?.horarioLimite ?? null;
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

  // Bloqueia horários após o limite definido para o serviço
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
        <span>⚠</span>
        Não atendemos às ${DIAS_SEMANA[diaSemana]}s.<br>
        Por favor, escolha entre <strong>terça e sábado</strong>.
      </div>`;
    return;
  }

  const servicoNome = document.getElementById('servico').value;
  if (!servicoNome) {
    container.innerHTML = `
      <div class="aviso-dia-fechado" style="background:var(--primary-light);border-color:var(--primary);color:var(--primary-dark);">
        <span>↑</span>
        Selecione um serviço acima para ver os horários disponíveis.
      </div>`;
    return;
  }

  const duracao       = getDuracao(servicoNome);
  const horarioLimite = getHorarioLimite(servicoNome);
  container.innerHTML = '<div class="carregando-horarios">Verificando disponibilidade...</div>';

  try {
    const { data: agendamentos, error: errAg } = await db
      .from('agendamentos')
      .select('horario, servico_nome')
      .eq('data', dataStr)
      .neq('status', 'cancelado');
    if (errAg) throw errAg;

    const { data: bloqueios, error: errBl } = await db
      .from('horarios_bloqueados')
      .select('horario, dia_inteiro')
      .eq('data', dataStr);
    if (errBl) throw errBl;

    if (bloqueios?.some(b => b.dia_inteiro)) {
      container.innerHTML = `
        <div class="aviso-dia-fechado">
          <span>✕</span>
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
      const agoraMin = new Date().getHours() * 60 + new Date().getMinutes();
      HORARIOS.forEach(h => { if (horaParaMinutos(h) <= agoraMin) slotsOcupados.add(h); });
    }

    const temHorario = HORARIOS.some(h => isHorarioValido(h, duracao, slotsOcupados, horarioLimite));
    if (!temHorario) {
      container.innerHTML = `
        <div class="aviso-dia-fechado">
          <span>✕</span>
          Não há horário disponível para <strong>${escaparHTML(servicoNome)}</strong> nesta data.<br>
          Tente outro dia.
        </div>`;
      return;
    }

    container.innerHTML = `
      <div class="horarios-label">Escolha um horário disponível</div>
      <div class="horarios-grid">
        ${HORARIOS.map(h => {
          const valido = isHorarioValido(h, duracao, slotsOcupados, horarioLimite);
          return `<button
            type="button"
            class="btn-horario ${valido ? 'disponivel' : 'indisponivel'}"
            data-horario="${h}"
            ${valido ? '' : 'disabled'}
            onclick="selecionarHorario(this)"
          >${h}</button>`;
        }).join('')}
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

async function submeterAgendamento() {
  // Revalida a sessão (pode ter expirado)
  const { data: { session } } = await db.auth.getSession();
  if (!session) {
    sessionStorage.setItem('auth_redirect', 'index.html#agendar');
    window.location.href = 'auth.html';
    return;
  }

  const btn = document.getElementById('btn-agendar');

  const nome        = document.getElementById('nome').value.trim();
  const whatsapp    = document.getElementById('whatsapp').value.trim();
  const servicoNome = document.getElementById('servico').value;
  const data        = document.getElementById('data').value;
  const horario     = document.getElementById('horario-selecionado').value;

  if (!nome)        return mostrarErro('Por favor, informe seu nome completo.');
  if (!whatsapp)    return mostrarErro('Por favor, informe seu número de WhatsApp.');
  if (!servicoNome) return mostrarErro('Por favor, selecione um serviço.');
  if (!data)        return mostrarErro('Por favor, selecione uma data.');
  if (!horario)     return mostrarErro('Por favor, selecione um horário disponível.');

  if (!DIAS_FUNCIONAMENTO.includes(new Date(data + 'T12:00:00').getDay()))
    return mostrarErro('Data inválida. O salão atende de terça a sábado.');

  btn.disabled = true;
  btn.textContent = 'Aguarde...';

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

    // Notifica a Ju via WhatsApp (falha silenciosa)
    notificarJu({ nome_cliente: nome, whatsapp, servico_nome: servicoNome, data, horario });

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
  }
}

function exibirConfirmacao(dados) {
  document.getElementById('secao-form').classList.add('hidden');

  const wrap = document.getElementById('confirmacao').querySelector('.confirmacao-wrap');
  wrap.innerHTML = `
    <div class="confirmacao-icone">✓</div>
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
        <span class="detalhe-label">Duração estimada</span>
        <span class="detalhe-valor">${formatarDuracao(getDuracao(dados.servico))}</span>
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
      <a href="meus-agendamentos.html">Meus Agendamentos</a>. 💛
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
  document.getElementById('data').value = '';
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
  secao.scrollIntoView({ behavior: 'smooth' });
}

function revelarPassoData() {
  const passo = document.getElementById('passo-data');
  if (!passo || !passo.classList.contains('oculto-passo')) return;
  passo.classList.remove('oculto-passo');
  requestAnimationFrame(() => requestAnimationFrame(() => passo.classList.add('entrando')));
}

// ─── Notificação WhatsApp via CallMeBot ──────────────────────

async function notificarJu(ag) {
  if (!WA_NUMERO_JU || !WA_CALLMEBOT_APIKEY) return;

  const msg = encodeURIComponent(
    `🌸 Novo agendamento!\n\n` +
    `👤 ${ag.nome_cliente}\n` +
    `📱 ${ag.whatsapp}\n` +
    `✂️ ${ag.servico_nome} (${formatarDuracao(getDuracao(ag.servico_nome))})\n` +
    `📅 ${formatarDataExibicao(ag.data)}\n` +
    `🕐 ${ag.horario}`
  );

  try {
    await fetch(
      `https://api.callmebot.com/whatsapp.php?phone=${WA_NUMERO_JU}&text=${msg}&apikey=${WA_CALLMEBOT_APIKEY}`,
      { mode: 'no-cors' }
    );
  } catch (err) {
    console.warn('Notificação WhatsApp não enviada:', err);
  }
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

function escaparHTML(str) {
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function escaparAttr(str) {
  return String(str).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
