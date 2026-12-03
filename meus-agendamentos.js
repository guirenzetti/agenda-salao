// ============================================================
// meus-agendamentos.js — Agendamentos da cliente logada
// ============================================================

// Durações dos serviços em minutos (espelho de app.js)
const SERVICOS_DURACAO = {
  'Teste de Mechas':                  30,
  'Mechas/Reflexo/Luzes':             330,
  'Mechas/Reflexo/Luzes Meia Cabeça': 210,
  'Coloração':                        120,
  'Hidratação':                        90,
  'Corte':                             60,
  'Escova Temporária':                180,
  'Corte Bordado':                     90,
};

const SERVICOS_LIMITE = {
  'Mechas/Reflexo/Luzes':             '14:00',
  'Mechas/Reflexo/Luzes Meia Cabeça': '15:00',
};

const HORARIOS_REAG   = ['09:00','09:30','10:00','10:30','11:00','11:30','12:00','12:30','13:00','13:30','14:00','14:30','15:00','15:30','16:00','16:30','17:00'];
const DIAS_FUNC_REAG  = [2, 3, 4, 5, 6];
const MESES_REAG      = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const DIAS_CAL_REAG   = ['D','S','T','Q','Q','S','S'];

const DIAS_SEMANA = [
  'Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira',
  'Quinta-feira', 'Sexta-feira', 'Sábado'
];

let _clienteId = null;
let _agendamentosCache = [];

// ─── Estado do reagendamento ──────────────────────────────────
let _reagId       = null;
let _reagServico  = null;
let _reagExclId   = null; // ID do agendamento atual (excluir da verificação)
let _reagCalAno   = null;
let _reagCalMes   = null;
let _reagDataSel  = null;
let _reagHorSel   = null;

// ─── Inicialização ───────────────────────────────────────────

document.addEventListener('DOMContentLoaded', async () => {
  // Verifica se está logada
  const { data: { session } } = await db.auth.getSession();

  if (!session) {
    sessionStorage.setItem('auth_redirect', 'meus-agendamentos.html');
    window.location.href = 'auth.html';
    return;
  }

  _clienteId = session.user.id;

  // Carrega o perfil para exibir o nome
  const { data: perfil } = await db
    .from('clientes')
    .select('nome, whatsapp')
    .eq('id', _clienteId)
    .single();

  if (perfil?.nome) {
    document.getElementById('saudacao').textContent =
      `Olá, ${perfil.nome.split(' ')[0]}! `;
  }

  window._perfilAtual = { ...(perfil || {}), email: session.user.email };
  atualizarHeader(perfil);
  atualizarIconeDropdown();
  await carregarAgendamentos();
});

// ─── Carregamento ─────────────────────────────────────────────

async function carregarAgendamentos() {
  document.getElementById('lista-proximos').innerHTML = '<div class="carregando">Carregando...</div>';

  try {
    const { data: todos, error } = await db
      .from('agendamentos')
      .select('*')
      .eq('cliente_id', _clienteId)
      .order('data',    { ascending: true })
      .order('horario', { ascending: true });

    if (error) throw error;

    const agora = new Date();

    // Próximos: data/hora futura e status != cancelado
    const proximos = (todos || []).filter(ag => {
      if (ag.status === 'cancelado') return false;
      return new Date(`${ag.data}T${ag.horario}`) > agora;
    });

    _agendamentosCache = todos || [];
    renderizarLista('lista-proximos', proximos, true);

  } catch (err) {
    console.error('Erro ao carregar agendamentos:', err);
    document.getElementById('lista-proximos').innerHTML =
      '<p class="erro-carregamento">Erro ao carregar. Tente novamente.</p>';
  }
}

// ─── Renderização ─────────────────────────────────────────────

function renderizarLista(elId, agendamentos, podeCancelar) {
  const el = document.getElementById(elId);

  if (agendamentos.length === 0) {
    el.innerHTML = `
      <div class="sem-agendamentos">
        <div class="sem-agendamentos-icone">🌸</div>
        <h3>Nenhum agendamento</h3>
        <p>Você não tem horários reservados no momento.</p>
        <a href="index.html#agendar" class="btn-primario">Agendar agora</a>
      </div>`;
    return;
  }

  el.innerHTML = agendamentos
    .map((ag, i) => renderizarCard(ag, podeCancelar, i))
    .join('');

  el.querySelectorAll('.card-meu-ag').forEach(card => {
    const id = card.dataset.agId;
    const podeCanc = card.dataset.podeCancelar === 'true';

    card.addEventListener('click', () => abrirDetalhesPorId(id, podeCanc));

    const btnReag = card.querySelector('.btn-reagendar');
    if (btnReag) btnReag.addEventListener('click', e => {
      e.stopPropagation();
      abrirReagendamentoPorId(id);
    });

    const btnCanc = card.querySelector('.btn-cancelar');
    if (btnCanc) btnCanc.addEventListener('click', e => {
      e.stopPropagation();
      cancelarAgendamentoPorId(id);
    });
  });
}

function renderizarCard(ag, podeCancelar, i = 0) {
  const horario = ag.horario.substring(0, 5);
  const duracao = SERVICOS_DURACAO[ag.servico_nome];
  const d       = new Date(ag.data + 'T12:00:00');
  const MESES   = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
  const DIAS    = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];

  return `
    <div class="card-meu-ag" style="animation-delay:${i * 0.08}s; cursor:pointer" data-ag-id="${ag.id}" data-pode-cancelar="${podeCancelar}">
      <div class="meu-ag-data-bloco">
        <div class="meu-ag-dia-num">${String(d.getDate()).padStart(2,'0')}</div>
        <div class="meu-ag-mes">${MESES[d.getMonth()]}</div>
      </div>

      <div class="meu-ag-info">
        <div class="meu-ag-servico">${escaparHTML(ag.servico_nome)}</div>
        <div class="meu-ag-detalhes">
          <span>🕐 ${horario}</span>
          <span>📅 ${DIAS[d.getDay()]}</span>
          ${duracao ? `<span>⏱ ${formatarDuracao(duracao)}</span>` : ''}
        </div>
      </div>

      <div class="meu-ag-acoes">
        ${podeCancelar ? `
          <button type="button" class="btn-reagendar" data-id="${ag.id}">Reagendar</button>
          <button type="button" class="btn-cancelar" data-id="${ag.id}">Cancelar</button>
        ` : ''}
      </div>
    </div>`;
}

function _getDados(id) {
  const ag = _agendamentosCache.find(a => a.id === id);
  if (!ag) return null;
  return { id: ag.id, servico: ag.servico_nome, data: ag.data, horario: ag.horario.substring(0,5), nome: ag.nome_cliente, whatsapp: ag.whatsapp };
}

function abrirDetalhesPorId(id, podeCancelar) {
  const dados = _getDados(id);
  if (dados) abrirDetalhes(dados, podeCancelar);
}

function abrirReagendamentoPorId(id) {
  const dados = _getDados(id);
  if (dados) abrirReagendamento(dados);
}

function cancelarAgendamentoPorId(id) {
  const dados = _getDados(id);
  if (dados) cancelarAgendamento(dados);
}

// ─── Cancelamento ────────────────────────────────────────────

let _dadosCancelamento = null;

function cancelarAgendamento(dados) {
  _dadosCancelamento = dados;

  const MESES_FULL = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  const partes = (dados.data || '').split('-');
  const dataFmt = partes.length === 3
    ? `${partes[2]} de ${MESES_FULL[parseInt(partes[1])-1]} de ${partes[0]}`
    : dados.data || '';

  document.getElementById('canc-servico').textContent = dados.servico || '';
  document.getElementById('canc-data').textContent    = dataFmt;
  document.getElementById('canc-horario').textContent = dados.horario || '';

  document.getElementById('modal-cancelar').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function fecharModalCancelar() {
  document.getElementById('modal-cancelar').classList.add('hidden');
  document.body.style.overflow = '';
  const btn = document.getElementById('btn-confirmar-cancelar');
  btn.disabled = false;
  btn.textContent = 'Cancelar agendamento';
}

async function confirmarCancelamento() {
  const dados = _dadosCancelamento;
  const btn   = document.getElementById('btn-confirmar-cancelar');
  btn.disabled = true;
  btn.textContent = 'Cancelando...';

  try {
    // Cancela o agendamento (RLS garante que só pode cancelar o próprio)
    const { error } = await db
      .from('agendamentos')
      .update({ status: 'cancelado' })
      .eq('id', dados.id)
      .eq('cliente_id', _clienteId);

    if (error) throw error;

    // Notifica a Ju via WhatsApp
    notificarJuCancelamento(dados);

    fecharModalCancelar();
    mostrarToast('Agendamento cancelado.', 'aviso');
    await carregarAgendamentos();

  } catch (err) {
    console.error('Erro ao cancelar agendamento:', err);
    mostrarToast('Erro ao cancelar. Tente novamente.', 'erro');
    btn.disabled = false;
    btn.textContent = 'Cancelar agendamento';
  }
}

// ─── Detalhes do agendamento ─────────────────────────────────

let _detalhesAtual = null;
let _detalhesPodeCancelar = false;

function abrirDetalhes(dados, podeCancelar) {
  _detalhesAtual = dados;
  _detalhesPodeCancelar = podeCancelar;

  const MESES_FULL = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  const [y, m, d] = dados.data.split('-');
  const dataFmt = `${d} de ${MESES_FULL[parseInt(m)-1]} de ${y}`;

  document.getElementById('det-servico').textContent = dados.servico;
  document.getElementById('det-data').textContent    = dataFmt;
  document.getElementById('det-horario').textContent = dados.horario;
  document.getElementById('det-status').textContent  = dados.status === 'cancelado' ? 'Cancelado' : 'Confirmado ✓';

  const acoes = document.getElementById('det-acoes');
  acoes.innerHTML = '';

  if (podeCancelar) {
    const btnReag = document.createElement('button');
    btnReag.className = 'btn-reagendar';
    btnReag.textContent = 'Reagendar';
    btnReag.addEventListener('click', () => { fecharDetalhes(); abrirReagendamento(_detalhesAtual); });

    const btnCanc = document.createElement('button');
    btnCanc.className = 'btn-cancelar';
    btnCanc.textContent = 'Cancelar';
    btnCanc.addEventListener('click', () => { fecharDetalhes(); cancelarAgendamento(_detalhesAtual); });

    acoes.appendChild(btnReag);
    acoes.appendChild(btnCanc);
  } else {
    const btnFechar = document.createElement('button');
    btnFechar.className = 'btn-secundario';
    btnFechar.textContent = 'Fechar';
    btnFechar.addEventListener('click', fecharDetalhes);
    acoes.appendChild(btnFechar);
  }

  document.getElementById('modal-detalhes-ag').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function fecharDetalhes() {
  document.getElementById('modal-detalhes-ag').classList.add('hidden');
  document.body.style.overflow = '';
}


// ─── Reagendamento ───────────────────────────────────────────

function abrirReagendamento(dados) {
  _reagId      = dados.id;
  _reagServico = dados.servico;
  _reagExclId  = dados.id;
  _reagDataSel = null;
  _reagHorSel  = null;

  const hoje = new Date();
  _reagCalAno = hoje.getFullYear();
  _reagCalMes = hoje.getMonth();

  document.getElementById('modal-servico-nome').textContent = `✂️ ${dados.servico}`;
  document.getElementById('horarios-reag').innerHTML = '';
  document.getElementById('btn-confirmar-reag').disabled = true;
  document.getElementById('modal-reagendamento').classList.remove('hidden');
  document.body.style.overflow = 'hidden';

  renderizarCalReag();
}

function fecharReagendamento() {
  document.getElementById('modal-reagendamento').classList.add('hidden');
  document.body.style.overflow = '';
  const btn = document.getElementById('btn-confirmar-reag');
  btn.disabled = true;
  btn.textContent = 'Confirmar';
}

function renderizarCalReag() {
  const hoje      = new Date(); hoje.setHours(0,0,0,0);
  const hojeISO   = obterDataISO(hoje);
  const primeiroDia = new Date(_reagCalAno, _reagCalMes, 1).getDay();
  const diasNoMes   = new Date(_reagCalAno, _reagCalMes + 1, 0).getDate();
  const podeVoltar  = new Date(_reagCalAno, _reagCalMes, 1) > new Date(hoje.getFullYear(), hoje.getMonth(), 1);

  let html = `
    <div class="cal-nav-header">
      <button class="cal-btn-nav" type="button" onclick="calReagNav(-1)" ${!podeVoltar ? 'disabled' : ''}>‹</button>
      <span class="cal-mes-label">${MESES_REAG[_reagCalMes]} ${_reagCalAno}</span>
      <button class="cal-btn-nav" type="button" onclick="calReagNav(1)">›</button>
    </div>
    <div class="cal-grid">
      ${DIAS_CAL_REAG.map(d => `<div class="cal-dia-label">${d}</div>`).join('')}
  `;

  for (let i = 0; i < primeiroDia; i++) html += `<div class="cal-dia vazio"></div>`;

  for (let d = 1; d <= diasNoMes; d++) {
    const iso = `${_reagCalAno}-${String(_reagCalMes+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const passado    = iso < hojeISO;
    const ehHoje     = iso === hojeISO;
    const selecionado = iso === _reagDataSel;
    let cls = 'cal-dia';
    if (passado)              cls += ' passado';
    if (ehHoje && !selecionado) cls += ' hoje';
    if (selecionado)          cls += ' selecionado';
    const click = passado ? '' : `onclick="selecionarDataReag('${iso}')"`;
    html += `<div class="${cls}" ${click}>${d}</div>`;
  }

  html += '</div>';
  document.getElementById('cal-reag').innerHTML = html;
}

function calReagNav(dir) {
  _reagCalMes += dir;
  if (_reagCalMes < 0)  { _reagCalMes = 11; _reagCalAno--; }
  if (_reagCalMes > 11) { _reagCalMes = 0;  _reagCalAno++; }
  renderizarCalReag();
}

async function selecionarDataReag(iso) {
  _reagDataSel = iso;
  _reagHorSel  = null;
  document.getElementById('btn-confirmar-reag').disabled = true;
  renderizarCalReag();
  await carregarHorariosReag(iso);
}

function reagHoraParaMin(h) { const [hh,mm] = h.split(':').map(Number); return hh*60+mm; }
function reagMinParaHora(m) { return `${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`; }

function reagGetDuracao(nome) {
  const nomes = nome.split(' + ').map(n => n.trim());
  return nomes.reduce((t, n) => t + (SERVICOS_DURACAO[n] ?? 30), 0);
}

function reagGetLimite(nome) {
  const limites = nome.split(' + ').map(n => SERVICOS_LIMITE[n.trim()]).filter(Boolean);
  return limites.length ? limites.sort()[0] : null;
}

function reagSlotsOcupados(inicio, servicoNome) {
  const duracao   = reagGetDuracao(servicoNome);
  const inicioMin = reagHoraParaMin(inicio);
  const slots     = new Set();
  for (let m = 0; m < duracao; m += 30) slots.add(reagMinParaHora(inicioMin + m));
  slots.add(reagMinParaHora(inicioMin + duracao));
  return slots;
}

function reagIsValido(inicio, duracao, ocupados, limite) {
  const inicioMin = reagHoraParaMin(inicio);

  // Serviço deve terminar até 20:00
  if (inicioMin + duracao > 20 * 60) return false;

  if (limite && inicioMin > reagHoraParaMin(limite)) return false;
  for (let m = 0; m < duracao; m += 30)
    if (ocupados.has(reagMinParaHora(inicioMin + m))) return false;
  const buf = reagMinParaHora(inicioMin + duracao);
  if (HORARIOS_REAG.includes(buf) && ocupados.has(buf)) return false;
  return true;
}

async function carregarHorariosReag(dataStr) {
  const container = document.getElementById('horarios-reag');
  container.innerHTML = '<div class="carregando-horarios">Verificando disponibilidade...</div>';

  const diaSemana = new Date(dataStr + 'T12:00:00').getDay();
  if (!DIAS_FUNC_REAG.includes(diaSemana)) {
    container.innerHTML = `<div class="aviso-dia-fechado"><span>⚠</span>Sem atendimento neste dia.</div>`;
    return;
  }

  const duracao = reagGetDuracao(_reagServico);
  const limite  = reagGetLimite(_reagServico);

  const maxInicioMin = 20 * 60 - duracao;
  if (HORARIOS_REAG.every(h => reagHoraParaMin(h) > maxInicioMin)) {
    container.innerHTML = `<div class="aviso-dia-fechado"><span>⚠</span>A combinação de serviços é longa demais para o horário de atendimento.</div>`;
    return;
  }

  const { data: agendamentos, error: errAg } = await db
    .from('agendamentos')
    .select('horario, servico_nome, id')
    .eq('data', dataStr)
    .neq('status', 'cancelado');

  const { data: bloqueios, error: errBl } = await db
    .from('horarios_bloqueados')
    .select('horario, dia_inteiro')
    .eq('data', dataStr);

  // Sem a lista de ocupados não dá para saber o que está livre: não exibe horários
  if (errAg || errBl) {
    console.error('Erro ao buscar horários:', errAg || errBl);
    container.innerHTML = '<p class="erro-carregamento">Erro ao verificar horários. Tente novamente.</p>';
    return;
  }

  if (bloqueios?.some(b => b.dia_inteiro)) {
    container.innerHTML = `<div class="aviso-dia-fechado"><span>✕</span>Sem atendimento neste dia.</div>`;
    return;
  }

  const ocupados = new Set();
  for (const ag of (agendamentos || []))
    if (ag.id !== _reagExclId) // ignora o próprio agendamento atual
      reagSlotsOcupados(ag.horario.substring(0,5), ag.servico_nome).forEach(s => ocupados.add(s));
  for (const bl of (bloqueios || []))
    if (!bl.dia_inteiro && bl.horario) ocupados.add(bl.horario.substring(0,5));

  if (dataStr === obterDataISO(new Date())) {
    const agoraMin = new Date().getHours()*60 + new Date().getMinutes() + 30; // antecedência mínima, igual a app.js
    HORARIOS_REAG.forEach(h => { if (reagHoraParaMin(h) <= agoraMin) ocupados.add(h); });
  }

  const temVaga = HORARIOS_REAG.some(h => reagIsValido(h, duracao, ocupados, limite));
  if (!temVaga) {
    container.innerHTML = `<div class="aviso-dia-fechado"><span>✕</span>Sem horários disponíveis nesta data.</div>`;
    return;
  }

  container.innerHTML = `
    <p class="modal-secao-label" style="margin-top:1rem">Novo horário:</p>
    <div class="horarios-grid">
      ${HORARIOS_REAG.filter(h => reagIsValido(h, duracao, ocupados, limite))
        .map(h => `<button type="button" class="btn-horario disponivel"
          onclick="selecionarHorarioReag(this,'${h}')">${h}</button>`).join('')}
    </div>`;
}

function selecionarHorarioReag(btn, horario) {
  document.querySelectorAll('#horarios-reag .btn-horario').forEach(b => b.classList.remove('selecionado'));
  btn.classList.add('selecionado');
  _reagHorSel = horario;
  document.getElementById('btn-confirmar-reag').disabled = false;
}

async function confirmarReagendamento() {
  if (!_reagDataSel || !_reagHorSel) return;

  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const dataSel = new Date(_reagDataSel + 'T12:00:00');
  if (dataSel < hoje) {
    mostrarToast('Não é possível reagendar para uma data no passado.', 'erro');
    return;
  }

  const btn = document.getElementById('btn-confirmar-reag');
  btn.disabled = true;
  btn.textContent = 'Salvando...';

  try {
    // Busca data/horario atuais para salvar como original (apenas no 1º reagendamento)
    const { data: agAtual } = await db
      .from('agendamentos')
      .select('data, horario, data_original')
      .eq('id', _reagId)
      .single();

    const updates = { data: _reagDataSel, horario: _reagHorSel + ':00' };
    if (agAtual && !agAtual.data_original) {
      updates.data_original    = agAtual.data;
      updates.horario_original = agAtual.horario;
    }

    const { error } = await db
      .from('agendamentos')
      .update(updates)
      .eq('id', _reagId)
      .eq('cliente_id', _clienteId);

    if (error) throw error;

    fecharReagendamento();
    mostrarToast('Agendamento reagendado com sucesso!', 'sucesso');
    await carregarAgendamentos();
  } catch (err) {
    console.error('Erro ao reagendar:', err);
    mostrarToast('Erro ao reagendar. Tente novamente.', 'erro');
    btn.disabled = false;
    btn.textContent = 'Confirmar';
  }
}

// ─── Notificação WhatsApp para a Ju ──────────────────────────

async function notificarJuCancelamento(dados) {
  if (!WA_NUMERO_JU || !WA_CALLMEBOT_APIKEY) return;

  const duracao    = SERVICOS_DURACAO[dados.servico];
  const duracaoStr = duracao ? ` (${formatarDuracao(duracao)})` : '';

  const msg = encodeURIComponent(
    `❌ Agendamento cancelado pela cliente!\n\n` +
    `👤 ${dados.nome}\n` +
    `📱 ${dados.whatsapp}\n` +
    `✂️ ${dados.servico}${duracaoStr}\n` +
    `📅 ${formatarDataExibicao(dados.data)}\n` +
    `🕐 ${dados.horario}\n\n` +
    `O horário ficou disponível novamente.`
  );

  try {
    await fetch(
      `https://api.callmebot.com/whatsapp.php?phone=${WA_NUMERO_JU}&text=${msg}&apikey=${WA_CALLMEBOT_APIKEY}`,
      { mode: 'no-cors' }
    );
  } catch (err) {
    console.warn('Notificação de cancelamento não enviada:', err);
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
  if (h === 0) return `${m} min`; // mesmo formato de app.js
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

// ─── Header com dropdown do usuário ──────────────────────────

function atualizarHeader(perfil) {
  const nome = perfil?.nome?.split(' ')[0] || 'Olá';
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
          <a role="menuitem" href="index.html#agendar" class="user-dropdown-item">
            <span class="user-dropdown-item-icon"><i class="ti ti-calendar-plus" aria-hidden="true"></i></span>
            <span class="user-dropdown-item-texto">Agendar horário</span>
            <i class="ti ti-chevron-right user-dropdown-item-seta" aria-hidden="true"></i>
          </a>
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



function abrirModalPerfil() {
  const perfil = window._perfilAtual || {};
  document.getElementById('perfil-nome').value            = perfil.nome     || '';
  document.getElementById('perfil-whatsapp').value        = perfil.whatsapp || '';
  document.getElementById('perfil-email').value           = perfil.email    || '';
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

  if (window._perfilAtual) { window._perfilAtual.nome = nome; window._perfilAtual.whatsapp = whatsapp; }

  const authUpdates = {};
  const emailAtual = window._perfilAtual?.email || '';
  if (email && email !== emailAtual) authUpdates.email    = email;
  if (novaSenha)                     authUpdates.password = novaSenha;

  if (Object.keys(authUpdates).length > 0) {
    const { error: errAuth } = await db.auth.updateUser(authUpdates);
    if (errAuth) {
      erroEl.textContent = 'Dados pessoais salvos, mas erro ao atualizar e-mail/senha.';
      erroEl.style.display = 'block';
      btn.disabled = false;
      btn.textContent = 'Salvar';
      return;
    }
    if (authUpdates.email && window._perfilAtual) window._perfilAtual.email = email;
  }

  fecharModalPerfil();
  btn.disabled = false;
  btn.textContent = 'Salvar';
  mostrarToast('Perfil atualizado!', 'sucesso');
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
  window.location.href = 'index.html';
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

function mostrarToast(mensagem, tipo = 'info') {
  document.querySelector('.toast')?.remove();
  const toast = document.createElement('div');
  toast.className = `toast toast-${tipo}`;
  toast.textContent = mensagem;
  document.body.appendChild(toast);
  requestAnimationFrame(() => requestAnimationFrame(() => toast.classList.add('toast-visivel')));
  setTimeout(() => {
    toast.classList.remove('toast-visivel');
    setTimeout(() => toast.remove(), 350);
  }, 3200);
}
