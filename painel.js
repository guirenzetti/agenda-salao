// ============================================================
// painel.js — Lógica do painel administrativo da Ju Rosa
// ============================================================

// ─── Constantes ──────────────────────────────────────────────
const HORARIOS = [
  '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '12:00', '12:30', '13:00', '13:30', '14:00', '14:30',
  '15:00', '15:30', '16:00', '16:30', '17:00'
];
const DIAS_SEMANA_CURTO = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

// Preços base dos serviços (usado nos dados financeiros)
const PRECOS = {
  'Teste de Mechas':                   0,
  'Mechas/Reflexo/Luzes':              600,
  'Mechas/Reflexo/Luzes Meia Cabeça':  300,
  'Coloração':                         160,
  'Hidratação':                         90,
  'Corte':                              85,
  'Escova Temporária':                 290,
  'Corte Bordado':                      85,
};

// ─── Estado do painel ────────────────────────────────────────
let dataAtual = obterDataISO(new Date()); // Data exibida na aba de agendamentos

// ─── Inicialização ───────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  verificarSessao();
  configurarEventos();
});

// Verifica sessão ativa do Supabase.
// A tela do painel só é exibida para a conta da Ju; os dados, porém, são protegidos
// pelas políticas RLS do banco — esconder a tela não é a proteção principal.
async function verificarSessao() {
  const { data: { session } } = await db.auth.getSession();
  if (!session) return;
  if (ehContaAdmin(session.user?.email)) {
    mostrarPainel();
  } else {
    const erroEl = document.getElementById('erro-login');
    erroEl.textContent = 'Esta área é exclusiva da administradora do salão.';
    erroEl.style.display = 'block';
  }
}

// Configura todos os event listeners do painel
function configurarEventos() {
  // Login
  document.getElementById('form-login').addEventListener('submit', e => {
    e.preventDefault();
    fazerLogin(
      document.getElementById('email-login').value,
      document.getElementById('senha-login').value
    );
  });

  // Logout
  document.getElementById('btn-logout').addEventListener('click', sairPainel);

  // Abas de navegação
  document.querySelectorAll('[data-tab]').forEach(btn => {
    btn.addEventListener('click', () => trocarAba(btn.dataset.tab));
  });

  // Navegação de data (agendamentos)
  document.getElementById('btn-data-anterior').addEventListener('click', () => mudarData(-1));
  document.getElementById('btn-data-proxima').addEventListener('click', () => mudarData(1));

  // Fecha dropdown do "Hoje" ao clicar fora
  document.addEventListener('click', () => {
    document.getElementById('hoje-dropdown')?.classList.add('hidden');
  });

  // Formulário de bloqueio de horário — abre confirmação antes de salvar
  document.getElementById('form-bloquear').addEventListener('submit', e => {
    e.preventDefault();
    abrirConfirmarBloqueio();
  });

  // Toggle: bloquear dia inteiro oculta o campo de horário
  document.getElementById('bloquear-dia-inteiro').addEventListener('change', e => {
    document.getElementById('campo-horario-bloquear').style.display =
      e.target.checked ? 'none' : 'block';
    atualizarBtnBloquear(); // texto do botão acompanha a opção "dia inteiro"
  });
}

// ─── Dropdown "Hoje" ─────────────────────────────────────────
let periodoAtual = 'dia';

function toggleHojeDropdown(e) {
  e.stopPropagation();
  document.getElementById('hoje-dropdown').classList.toggle('hidden');
}

const _labelsPeriodo = { dia: 'Hoje', semana: 'Esta semana', mes: 'Este mês', ano: 'Este ano' };

function filtrarPeriodo(periodo) {
  periodoAtual = periodo;
  dataAtual = obterDataISO(new Date());
  document.getElementById('hoje-dropdown').classList.add('hidden');
  const btnHoje = document.getElementById('btn-hoje');
  btnHoje.dataset.periodo = periodo;
  btnHoje.innerHTML =
    `${_labelsPeriodo[periodo]} <i class="ti ti-chevron-down" style="font-size:0.65rem;margin-left:2px;"></i>`;
  carregarAgendamentos();
}

// ═══════════════════════════════════════════════════════════════
// AUTENTICAÇÃO
// ═══════════════════════════════════════════════════════════════

async function fazerLogin(email, senha) {
  const erroEl = document.getElementById('erro-login');
  erroEl.style.display = 'none';

  if (!ehContaAdmin(email)) {
    erroEl.textContent = 'Acesso não autorizado.';
    erroEl.style.display = 'block';
    return;
  }

  const { error } = await db.auth.signInWithPassword({ email, password: senha });

  if (error) {
    erroEl.textContent = 'E-mail ou senha incorretos.';
    erroEl.style.display = 'block';
    document.getElementById('senha-login').value = '';
    document.getElementById('senha-login').focus();
    return;
  }

  mostrarPainel();
}

function mostrarPainel() {
  document.getElementById('tela-login').classList.add('hidden');
  document.getElementById('painel-principal').classList.remove('hidden');
  trocarAba('agendamentos'); // Carrega a aba inicial
}

async function sairPainel() {
  await db.auth.signOut();
  document.getElementById('painel-principal').classList.add('hidden');
  document.getElementById('tela-login').classList.remove('hidden');
  document.getElementById('erro-login').style.display = 'none';
  document.getElementById('email-login').value = '';
  document.getElementById('senha-login').value = '';
}

// ═══════════════════════════════════════════════════════════════
// NAVEGAÇÃO POR ABAS
// ═══════════════════════════════════════════════════════════════

function trocarAba(aba) {
  // Atualiza os botões de aba
  document.querySelectorAll('[data-tab]').forEach(btn => {
    btn.classList.toggle('ativo', btn.dataset.tab === aba);
  });

  // Mostra / oculta o conteúdo de cada aba
  document.querySelectorAll('.conteudo-aba').forEach(div => {
    div.classList.toggle('hidden', div.id !== `aba-${aba}`);
  });

  // Carrega os dados da aba selecionada
  if (aba === 'agendamentos') carregarAgendamentos();
  if (aba === 'bloquear')     inicializarAbaBloqueio();
  if (aba === 'dados')        carregarDados();
}

// ═══════════════════════════════════════════════════════════════
// ABA: AGENDAMENTOS
// ═══════════════════════════════════════════════════════════════

// Avança ou retrocede conforme o período ativo
function mudarData(n) {
  const d = new Date(dataAtual + 'T12:00:00');
  if      (periodoAtual === 'dia')    d.setDate(d.getDate() + n);
  else if (periodoAtual === 'semana') d.setDate(d.getDate() + n * 7);
  else if (periodoAtual === 'mes')    d.setMonth(d.getMonth() + n);
  else if (periodoAtual === 'ano')    d.setFullYear(d.getFullYear() + n);
  dataAtual = obterDataISO(d);
  carregarAgendamentos();
}

// Busca e exibe agendamentos (dia ou período)
async function carregarAgendamentos() {
  _agsCards.clear();
  const lista    = document.getElementById('lista-agendamentos');
  const tituloEl = document.getElementById('titulo-data');
  lista.innerHTML = '<div class="carregando">Carregando...</div>';

  try {
    if (periodoAtual === 'dia') {
      const hoje   = obterDataISO(new Date());
      const isHoje = dataAtual === hoje;
      tituloEl.textContent = isHoje ? `Hoje — ${formatarDataBR(dataAtual)}` : formatarDataBR(dataAtual);

      const { data: ags, error } = await db
        .from('agendamentos').select('*')
        .or(`data.eq.${dataAtual},data_original.eq.${dataAtual}`)
        .order('horario', { ascending: true });
      if (error) throw error;

      if (!ags?.length) {
        lista.innerHTML = '<div class="sem-dados">Nenhum agendamento para este dia.</div>';
        return;
      }

      ags.sort((a, b) => {
        const ha = (a.data_original === dataAtual && a.horario_original) ? a.horario_original : a.horario;
        const hb = (b.data_original === dataAtual && b.horario_original) ? b.horario_original : b.horario;
        return ha.localeCompare(hb);
      });
      lista.innerHTML = ags.map((ag, i) => renderizarCardAgendamento(ag, dataAtual, i === 0)).join('');

    } else {
      const { start, end, label } = obterRangePeriodo(periodoAtual);
      tituloEl.textContent = label;

      const { data: ags, error } = await db
        .from('agendamentos').select('*')
        .gte('data', start).lte('data', end)
        .order('data', { ascending: true }).order('horario', { ascending: true });
      if (error) throw error;

      if (!ags?.length) {
        lista.innerHTML = '<div class="sem-dados">Nenhum agendamento neste período.</div>';
        return;
      }

      // Agrupa por data
      const grupos = {};
      for (const ag of ags) {
        if (!grupos[ag.data]) grupos[ag.data] = [];
        grupos[ag.data].push(ag);
      }
      let primeiroCard = true;
      const gruposHtml = Object.entries(grupos).map(([data, items]) => {
        const itemsHtml = items.map(ag => {
          const destaque = primeiroCard;
          primeiroCard = false;
          return renderizarCardAgendamento(ag, data, destaque);
        }).join('');
        return `<div class="grupo-dia"><div class="grupo-dia-header">${formatarDataBR(data)}</div>${itemsHtml}</div>`;
      }).join('');
      lista.innerHTML = gruposHtml;
    }
  } catch (err) {
    console.error('Erro ao carregar agendamentos:', err);
    lista.innerHTML = '<div class="carregando">Erro ao carregar. Tente novamente.</div>';
  }
}

const MESES_PERIODO = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];

function obterRangePeriodo(periodo) {
  const ref = new Date(dataAtual + 'T12:00:00');
  if (periodo === 'semana') {
    const dow = ref.getDay();
    const seg = new Date(ref); seg.setDate(ref.getDate() - (dow === 0 ? 6 : dow - 1));
    const dom = new Date(seg);  dom.setDate(seg.getDate() + 6);
    return { start: obterDataISO(seg), end: obterDataISO(dom), label: `Semana de ${formatarDataBR(obterDataISO(seg))}` };
  }
  if (periodo === 'mes') {
    const start = `${ref.getFullYear()}-${String(ref.getMonth()+1).padStart(2,'0')}-01`;
    const end   = obterDataISO(new Date(ref.getFullYear(), ref.getMonth()+1, 0));
    return { start, end, label: `${MESES_PERIODO[ref.getMonth()]} de ${ref.getFullYear()}` };
  }
  return {
    start: `${ref.getFullYear()}-01-01`,
    end:   `${ref.getFullYear()}-12-31`,
    label: `Ano de ${ref.getFullYear()}`
  };
}

// Gera o HTML de um card de agendamento
function renderizarCardAgendamento(ag, diaExibido = null, destaque = false) {
  const dia = diaExibido || dataAtual;
  // Está sendo exibido no dia original (foi reagendado para outro dia)
  const ehOriginal = ag.data_original && ag.data_original === dia;

  const statusConfig = {
    confirmado:  { texto: 'Confirmado',  classe: 'status-confirmado' },
    cancelado:   { texto: 'Cancelado',   classe: 'status-cancelado' },
    reagendado:  { texto: 'Reagendado',  classe: 'status-reagendado' },
  };

  let s, horario;
  if (ehOriginal) {
    s       = statusConfig.reagendado;
    horario = ag.horario_original ? ag.horario_original.substring(0, 5) : ag.horario.substring(0, 5);
  } else {
    s       = statusConfig[ag.status] || statusConfig.confirmado;
    horario = ag.horario.substring(0, 5);
  }

  // O objeto fica num registro em memória; o HTML leva só uma chave numérica.
  // (Antes o JSON ia dentro do onclick, o que permitia injeção de código pelo nome da cliente.)
  const agModal = ehOriginal ? { ...ag, _ehOriginal: true } : ag;
  const chave   = registrarAgendamentoCard(agModal);

  return `
    <div class="card-agendamento ag-${ehOriginal ? 'reagendado' : ag.status}${destaque ? ' card-ag-destaque' : ''}" data-chave="${chave}" onclick="abrirDetalhesPainelPorChave(this.dataset.chave)" style="cursor:pointer;">
      <div class="ag-horario">${horario}</div>
      <div class="ag-info">
        <div class="ag-nome">${escaparHTML(ag.nome_cliente)}</div>
        <div class="ag-servico">${escaparHTML(ag.servico_nome)}</div>
      </div>
      <div class="ag-acoes">
        <span class="badge ${s.classe}">${s.texto}</span>
      </div>
    </div>
  `;
}

// Registro dos agendamentos exibidos nos cards (chave numérica → objeto)
const _agsCards = new Map();
let _proximaChaveCard = 0;

function registrarAgendamentoCard(ag) {
  const chave = String(++_proximaChaveCard);
  _agsCards.set(chave, ag);
  return chave;
}

function abrirDetalhesPainelPorChave(chave) {
  const ag = _agsCards.get(chave);
  if (ag) abrirDetalhesPainel(ag);
}

// Modal de detalhes do agendamento (painel)
let _agDetalhe = null;

function abrirDetalhesPainel(ag) {
  _agDetalhe = ag;

  const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  const DIAS  = ['Domingo','Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado'];
  const d = new Date(ag.data + 'T12:00:00');
  const dataFmt = `${DIAS[d.getDay()]}, ${String(d.getDate()).padStart(2,'0')} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;
  const numWA = ag.whatsapp.replace(/\D/g, '');

  document.getElementById('dp-nome').textContent    = ag.nome_cliente;
  document.getElementById('dp-servico').textContent = ag.servico_nome;
  document.getElementById('dp-data').textContent    = dataFmt;
  document.getElementById('dp-horario').textContent = ag.horario.substring(0, 5);
  document.getElementById('dp-whatsapp').innerHTML  = `<a href="https://wa.me/55${numWA}" target="_blank" rel="noopener" style="color:var(--primary)"><i class="ti ti-brand-whatsapp" aria-hidden="true"></i> ${escaparHTML(ag.whatsapp)}</a>`;

  const statusLabels  = { confirmado: 'Confirmado', cancelado: 'Cancelado', reagendado: 'Reagendado' };
  const statusClasses = { confirmado: 'status-confirmado', cancelado: 'status-cancelado', reagendado: 'status-reagendado' };
  const statusExibido = ag._ehOriginal ? 'reagendado' : ag.status;
  document.getElementById('dp-status').innerHTML = `<span class="badge ${statusClasses[statusExibido] || ''}">${statusLabels[statusExibido] || ag.status}</span>`;

  // Linha de reagendamento
  const reagRow = document.getElementById('dp-reag-row');
  const MESES2  = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
  if (ag._ehOriginal && ag.data_original) {
    // Exibe a data ANTIGA (original) riscada
    const dOrig = new Date(ag.data_original + 'T12:00:00');
    const origDataFmt = `${DIAS[dOrig.getDay()]}, ${String(dOrig.getDate()).padStart(2,'0')} de ${MESES[dOrig.getMonth()]} de ${dOrig.getFullYear()}`;
    document.getElementById('dp-data').innerHTML    = `<del style="opacity:0.5">${origDataFmt}</del>`;
    document.getElementById('dp-horario').innerHTML = `<del style="opacity:0.5">${ag.horario_original?.substring(0,5) || '—'}</del>`;
    // "Reagendado para" mostra a nova data
    const dNovo  = new Date(ag.data + 'T12:00:00');
    const novaFmt = `${String(dNovo.getDate()).padStart(2,'0')} de ${MESES2[dNovo.getMonth()]} às ${ag.horario.substring(0,5)}`;
    document.getElementById('dp-reag-label').textContent = 'Reagendado para';
    document.getElementById('dp-reag-valor').textContent = novaFmt;
    reagRow.style.display = '';
  } else if (!ag._ehOriginal && ag.data_original) {
    const dOrig   = new Date(ag.data_original + 'T12:00:00');
    const origFmt = `${String(dOrig.getDate()).padStart(2,'0')} de ${MESES2[dOrig.getMonth()]} às ${ag.horario_original?.substring(0,5) || '—'}`;
    document.getElementById('dp-reag-label').textContent = 'Reagendado de';
    document.getElementById('dp-reag-valor').innerHTML   = `<del style="opacity:0.5">${origFmt}</del>`;
    reagRow.style.display = '';
  } else {
    reagRow.style.display = 'none';
  }

  const obsRow = document.getElementById('dp-obs-row');
  if (ag.observacoes) {
    document.getElementById('dp-obs').textContent = ag.observacoes;
    obsRow.style.display = '';
  } else {
    obsRow.style.display = 'none';
  }

  // Botões de ação — no dia original não permite cancelar (já foi reagendado)
  document.getElementById('dp-btn-cancelar').style.display = (ag.status === 'cancelado' || ag._ehOriginal) ? 'none' : '';
  document.getElementById('dp-btn-excluir').style.display  = ag.status === 'cancelado' ? '' : 'none';

  document.getElementById('modal-detalhe-painel').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function fecharDetalhesPainel() {
  document.getElementById('modal-detalhe-painel').classList.add('hidden');
  document.body.style.overflow = '';
  _agDetalhe = null;
}

function renderizarItensDetalhe(ag) {
  const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  const DIAS  = ['Domingo','Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado'];
  const d = new Date(ag.data + 'T12:00:00');
  const dataFmt = `${DIAS[d.getDay()]}, ${String(d.getDate()).padStart(2,'0')} de ${MESES[d.getMonth()]}`;
  return `
    <div class="modal-confirmar-item"><span class="modal-confirmar-label">Cliente</span><span class="modal-confirmar-valor">${escaparHTML(ag.nome_cliente)}</span></div>
    <div class="modal-confirmar-item"><span class="modal-confirmar-label">Serviço</span><span class="modal-confirmar-valor">${escaparHTML(ag.servico_nome)}</span></div>
    <div class="modal-confirmar-item"><span class="modal-confirmar-label">Data</span><span class="modal-confirmar-valor">${dataFmt}</span></div>
    <div class="modal-confirmar-item"><span class="modal-confirmar-label">Horário</span><span class="modal-confirmar-valor">${ag.horario.substring(0,5)}</span></div>
  `;
}

let _agParaCancelar = null;

async function cancelarDoDetalhe() {
  if (!_agDetalhe) return;
  _agParaCancelar = { ..._agDetalhe };
  fecharDetalhesPainel();
  document.getElementById('confirm-cancel-detalhes').innerHTML = renderizarItensDetalhe(_agParaCancelar);
  document.getElementById('modal-confirmar-cancelar').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function fecharConfirmarCancelar() {
  document.getElementById('modal-confirmar-cancelar').classList.add('hidden');
  document.body.style.overflow = '';
}

async function confirmarCancelamentoModal() {
  if (!_agParaCancelar) return;
  const ag = { ..._agParaCancelar };
  _agParaCancelar = null;
  fecharConfirmarCancelar();
  try {
    const { error } = await db.from('agendamentos').update({ status: 'cancelado' }).eq('id', ag.id);
    if (error) throw error;
    document.getElementById('pos-cancel-detalhes').innerHTML = renderizarItensDetalhe(ag);
    document.getElementById('modal-pos-cancelar').classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    await carregarAgendamentos();
  } catch (err) {
    mostrarToast('Erro ao cancelar. Tente novamente.', 'erro');
  }
}

function fecharPosCancelar() {
  document.getElementById('modal-pos-cancelar').classList.add('hidden');
  document.body.style.overflow = '';
}

async function excluirDoDetalhe() {
  if (!_agDetalhe) return;
  const id = _agDetalhe.id;
  fecharDetalhesPainel();
  await deletarAgendamento(id);
}

async function deletarAgendamento(id) {
  try {
    const { error } = await db
      .from('agendamentos')
      .delete()
      .eq('id', id);

    if (error) throw error;

    mostrarToast('Agendamento excluído.', 'aviso');
    await carregarAgendamentos();
  } catch (err) {
    console.error('Erro ao excluir agendamento:', err);
    mostrarToast('Erro ao excluir. Tente novamente.', 'erro');
  }
}

// ═══════════════════════════════════════════════════════════════
// ABA: BLOQUEAR HORÁRIOS
// ═══════════════════════════════════════════════════════════════

// ─── Calendário inline do bloquear ──────────────────────────
const MESES_CAL_P = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const DIAS_CAL_P  = ['D','S','T','Q','Q','S','S'];
let _calBloqAno, _calBloqMes, _dataBloqSelecionada = null;

function inicializarAbaBloqueio() {
  iniciarCalBloqueio();
}

function iniciarCalBloqueio() {
  const hoje = new Date();
  _calBloqAno = hoje.getFullYear();
  _calBloqMes = hoje.getMonth();
  _dataBloqSelecionada = obterDataISO(hoje);
  document.getElementById('bloquear-data').value = _dataBloqSelecionada;
  renderizarCalBloqueio();
  renderizarHorariosBloqueio();
  carregarBloqueiosDia(_dataBloqSelecionada);
}

function renderizarCalBloqueio() {
  const hoje = new Date(); hoje.setHours(0,0,0,0);
  const hojeISO    = obterDataISO(hoje);
  const primeiroDia = new Date(_calBloqAno, _calBloqMes, 1).getDay();
  const diasNoMes   = new Date(_calBloqAno, _calBloqMes + 1, 0).getDate();
  const podeVoltar  = new Date(_calBloqAno, _calBloqMes, 1) > new Date(hoje.getFullYear(), hoje.getMonth(), 1);

  let html = `
    <div class="cal-nav-header">
      <button class="cal-btn-nav" type="button" onclick="calBloqNavMes(-1)" aria-label="Mês anterior" ${!podeVoltar ? 'disabled' : ''}><i class="ti ti-chevron-left" aria-hidden="true"></i></button>
      <span class="cal-mes-label">${MESES_CAL_P[_calBloqMes]} ${_calBloqAno}</span>
      <button class="cal-btn-nav" type="button" onclick="calBloqNavMes(1)" aria-label="Próximo mês"><i class="ti ti-chevron-right" aria-hidden="true"></i></button>
    </div>
    <div class="cal-grid">
      ${DIAS_CAL_P.map(d => `<div class="cal-dia-label">${d}</div>`).join('')}
  `;
  for (let i = 0; i < primeiroDia; i++) html += `<div class="cal-dia vazio"></div>`;
  for (let d = 1; d <= diasNoMes; d++) {
    const iso = `${_calBloqAno}-${String(_calBloqMes+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const passado = iso < hojeISO;
    const ehHoje  = iso === hojeISO;
    const sel     = iso === _dataBloqSelecionada;
    let cls = 'cal-dia';
    if (passado) cls += ' passado';
    if (ehHoje && !sel) cls += ' hoje';
    if (sel) cls += ' selecionado';
    const click = passado ? '' : `onclick="selecionarDataBloqueio('${iso}')"`;
    html += `<div class="${cls}" ${click}>${d}</div>`;
  }
  html += `</div>`;
  document.getElementById('cal-bloquear').innerHTML = html;
}

function calBloqNavMes(dir) {
  _calBloqMes += dir;
  if (_calBloqMes < 0)  { _calBloqMes = 11; _calBloqAno--; }
  if (_calBloqMes > 11) { _calBloqMes = 0;  _calBloqAno++; }
  renderizarCalBloqueio();
}

function selecionarDataBloqueio(iso) {
  _dataBloqSelecionada = iso;
  document.getElementById('bloquear-data').value = iso;
  renderizarCalBloqueio();
  carregarBloqueiosDia(iso);
}

const _horariosSelecionados = new Set();

function renderizarHorariosBloqueio(bloqueiosExistentes = []) {
  const container = document.getElementById('horarios-bloquear');
  if (!container) return;
  _horariosSelecionados.clear();
  atualizarBtnBloquear();

  const jaBloqueados = new Set(
    bloqueiosExistentes.filter(b => !b.dia_inteiro && b.horario).map(b => b.horario.substring(0, 5))
  );

  container.innerHTML = HORARIOS.map(h => {
    if (jaBloqueados.has(h)) {
      return `<button type="button" class="btn-horario btn-horario-bloqueado" disabled title="Já bloqueado">${h} <i class="ti ti-lock" aria-hidden="true"></i></button>`;
    }
    return `<button type="button" class="btn-horario disponivel" onclick="selecionarHorarioBloqueio(this,'${h}')">${h}</button>`;
  }).join('');
}

function selecionarHorarioBloqueio(btn, horario) {
  if (_horariosSelecionados.has(horario)) {
    _horariosSelecionados.delete(horario);
    btn.classList.remove('selecionado');
  } else {
    _horariosSelecionados.add(horario);
    btn.classList.add('selecionado');
  }
  atualizarBtnBloquear();
}

function atualizarBtnBloquear() {
  const btn = document.querySelector('#form-bloquear-campos [type="submit"]');
  if (!btn) return;
  // Com "dia inteiro" ligado, é o dia todo que será bloqueado (os horários marcados são ignorados)
  if (document.getElementById('bloquear-dia-inteiro')?.checked) {
    btn.textContent = 'Bloquear o dia inteiro';
    return;
  }
  const n = _horariosSelecionados.size;
  btn.textContent = n > 1 ? `Bloquear ${n} horários` : 'Bloquear Horário';
}

// Busca e exibe os bloqueios de horário de um dia específico
async function carregarBloqueiosDia(data) {
  const lista = document.getElementById('lista-bloqueios');
  lista.innerHTML = '<div class="carregando">Carregando...</div>';

  try {
    const { data: bloqueios, error } = await db
      .from('horarios_bloqueados')
      .select('*')
      .eq('data', data)
      .order('horario', { ascending: true, nullsFirst: false });

    if (error) throw error;

    atualizarFormBloqueio(bloqueios, data);
    renderizarHorariosBloqueio(bloqueios || []);

    if (!bloqueios?.length) {
      lista.innerHTML = '<p class="sem-dados-pequeno">Nenhum bloqueio neste dia.</p>';
      return;
    }

    lista.innerHTML = bloqueios.map(b => `
      <div class="item-bloqueio">
        <div class="bloqueio-info">
          <span class="bloqueio-data">${formatarDataBR(data)}</span>
          <span class="bloqueio-horario">
            ${b.dia_inteiro ? '<i class="ti ti-lock" aria-hidden="true"></i> Dia inteiro' : '<i class="ti ti-clock" aria-hidden="true"></i> ' + (b.horario?.substring(0, 5) || '—')}
          </span>
          ${b.motivo ? `<span class="bloqueio-motivo">${escaparHTML(b.motivo)}</span>` : ''}
        </div>
        <button class="btn-remover" onclick="removerBloqueio('${b.id}','${data}','${b.dia_inteiro ? 'Dia inteiro' : (b.horario?.substring(0,5) || '')}','${escaparHTML(b.motivo || '')}')">
          <i class="ti ti-trash"></i>
        </button>
      </div>
    `).join('');
  } catch (err) {
    console.error('Erro ao carregar bloqueios:', err);
    lista.innerHTML = '<p class="sem-dados-pequeno" style="color:var(--error)">Erro ao carregar.</p>';
  }
}

let _idBloqueioInteiro = null;

function atualizarFormBloqueio(bloqueios, data) {
  const bloqueioInteiro = bloqueios?.find(b => b.dia_inteiro);
  const banner  = document.getElementById('banner-dia-bloqueado');
  const campos  = document.getElementById('form-bloquear-campos');
  if (bloqueioInteiro) {
    _idBloqueioInteiro = bloqueioInteiro.id;
    banner.classList.remove('hidden');
    campos.classList.add('hidden');
  } else {
    _idBloqueioInteiro = null;
    banner.classList.add('hidden');
    campos.classList.remove('hidden');
  }
}

async function desfazerBloqueioInteiro() {
  if (!_idBloqueioInteiro || !_dataBloqSelecionada) return;
  const id   = _idBloqueioInteiro;
  const data = _dataBloqSelecionada;
  try {
    const { error } = await db.from('horarios_bloqueados').delete().eq('id', id);
    if (error) throw error;
    mostrarToast('Bloqueio removido.', 'sucesso');
    await carregarBloqueiosDia(data);
  } catch (err) {
    mostrarToast('Erro ao desfazer. Tente novamente.', 'erro');
  }
}

function abrirConfirmarBloqueio() {
  const data       = document.getElementById('bloquear-data').value;
  const diaInteiro = document.getElementById('bloquear-dia-inteiro').checked;
  const horarios   = [..._horariosSelecionados].sort();

  if (!data) return mostrarToast('Selecione uma data.', 'erro');
  if (!diaInteiro && horarios.length === 0) return mostrarToast('Selecione pelo menos um horário.', 'erro');

  document.getElementById('confirm-bloqueio-detalhes').innerHTML = `
    <div class="modal-confirmar-item">
      <span class="modal-confirmar-label">Data</span>
      <span class="modal-confirmar-valor">${formatarDataBR(data)}</span>
    </div>
    <div class="modal-confirmar-item">
      <span class="modal-confirmar-label">Horários</span>
      <span class="modal-confirmar-valor">${diaInteiro ? 'Dia inteiro' : horarios.join(', ')}</span>
    </div>
  `;
  document.getElementById('modal-confirmar-bloqueio').classList.remove('hidden');
}

function fecharConfirmarBloqueio() {
  document.getElementById('modal-confirmar-bloqueio').classList.add('hidden');
}

async function confirmarBloqueio() {
  fecharConfirmarBloqueio();
  await adicionarBloqueio();
}

// Adiciona um novo bloqueio de horário no banco
async function adicionarBloqueio() {
  const data      = document.getElementById('bloquear-data').value;
  const diaInteiro = document.getElementById('bloquear-dia-inteiro').checked;
  const horario   = document.getElementById('bloquear-horario-valor').value;
  const motivo    = '';

  const horarios = [..._horariosSelecionados];

  if (!data) return mostrarToast('Selecione uma data.', 'erro');
  if (!diaInteiro && horarios.length === 0) return mostrarToast('Selecione pelo menos um horário.', 'erro');

  try {
    if (diaInteiro) {
      const { error } = await db.from('horarios_bloqueados').insert([{ data, horario: null, dia_inteiro: true, motivo: motivo || null }]);
      if (error) throw error;
      // Remove bloqueios individuais existentes
      await db.from('horarios_bloqueados').delete().eq('data', data).eq('dia_inteiro', false);
      mostrarToast('Dia inteiro bloqueado!', 'sucesso');
    } else {
      const registros = horarios.map(h => ({ data, horario: h + ':00', dia_inteiro: false, motivo: motivo || null }));
      const { error } = await db.from('horarios_bloqueados').insert(registros);
      if (error) throw error;
      mostrarToast(horarios.length > 1 ? `${horarios.length} horários bloqueados!` : 'Horário bloqueado com sucesso!', 'sucesso');
    }

    document.getElementById('bloquear-dia-inteiro').checked = false;
    document.getElementById('campo-horario-bloquear').style.display = 'block';

    await carregarBloqueiosDia(data);
  } catch (err) {
    console.error('Erro ao bloquear horário:', err);
    mostrarToast('Erro ao bloquear. Tente novamente.', 'erro');
  }
}

// Remove TODOS os bloqueios de horário
function confirmarRemoverTodosBloqueios() {
  document.getElementById('modal-confirmar-remover-todos').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function fecharConfirmarRemoverTodos() {
  document.getElementById('modal-confirmar-remover-todos').classList.add('hidden');
  document.body.style.overflow = '';
}

async function executarRemoverTodosBloqueios() {
  fecharConfirmarRemoverTodos();
  try {
    const { error } = await db.from('horarios_bloqueados').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    if (error) throw error;
    mostrarToast('Todos os bloqueios foram removidos.', 'sucesso');
    if (_dataBloqSelecionada) {
      await carregarBloqueiosDia(_dataBloqSelecionada);
    } else {
      document.getElementById('lista-bloqueios').innerHTML = '<p class="sem-dados-pequeno">Nenhum bloqueio neste dia.</p>';
    }
  } catch (err) {
    console.error('Erro ao remover todos os bloqueios:', err);
    mostrarToast('Erro ao remover. Tente novamente.', 'erro');
  }
}

// Remove um bloqueio de horário existente
let _bloqueioParaRemover = null;

function removerBloqueio(id, data, horario, motivo) {
  _bloqueioParaRemover = { id, data };
  let detalhe = `${formatarDataBR(data)} — ${horario}`;
  if (motivo) detalhe += ` · ${motivo}`;
  document.getElementById('confirm-remover-detalhe').textContent = detalhe;
  document.getElementById('modal-confirmar-remover').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function fecharConfirmarRemover() {
  document.getElementById('modal-confirmar-remover').classList.add('hidden');
  document.body.style.overflow = '';
}

async function confirmarRemocaoBloqueio() {
  if (!_bloqueioParaRemover) return;
  const { id, data } = _bloqueioParaRemover;
  _bloqueioParaRemover = null;
  fecharConfirmarRemover();
  try {
    const { error } = await db.from('horarios_bloqueados').delete().eq('id', id);
    if (error) throw error;
    mostrarToast('Bloqueio removido.', 'sucesso');
    await carregarBloqueiosDia(data);
  } catch (err) {
    console.error('Erro ao remover bloqueio:', err);
    mostrarToast('Erro ao remover. Tente novamente.', 'erro');
  }
}

// ═══════════════════════════════════════════════════════════════
// UTILITÁRIOS
// ═══════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════
// ABA: DADOS
// ═══════════════════════════════════════════════════════════════

function getPrecoServico(servicoNome) {
  return servicoNome.split(' + ').reduce((total, nome) => total + (PRECOS[nome.trim()] || 0), 0);
}

let _dadosAgsRef = {};

function abrirDadosAgendamentos(tipo) {
  const titulos = { hoje: 'Hoje', semana: 'Esta semana', mes: 'Este mês', futuro: 'Agendamentos futuros' };
  const ags = _dadosAgsRef[tipo] || [];
  document.getElementById('modal-dados-ags-titulo').textContent = titulos[tipo] || 'Agendamentos';
  const lista = document.getElementById('modal-dados-ags-lista');
  if (!ags.length) {
    lista.innerHTML = '<p class="sem-dados">Nenhum agendamento neste período.</p>';
  } else {
    lista.innerHTML = ags.map(ag => `
      <div class="card-agendamento ag-${ag.status}" style="margin-bottom:0.75rem;">
        <div class="ag-horario">${ag.horario.substring(0,5)}</div>
        <div class="ag-info">
          <div class="ag-nome">${escaparHTML(ag.nome_cliente)}</div>
          <div class="ag-servico">${escaparHTML(ag.servico_nome)}</div>
          <div style="font-size:0.78rem;color:var(--text-muted);margin-top:3px;">${formatarDataBR(ag.data)}</div>
        </div>
        <div class="ag-acoes">
          <span class="badge ${ag.status === 'confirmado' ? 'status-confirmado' : 'status-cancelado'}">${ag.status === 'confirmado' ? 'Confirmado' : ag.status}</span>
        </div>
      </div>
    `).join('');
  }
  document.getElementById('modal-dados-ags').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function fecharModalDadosAgs() {
  document.getElementById('modal-dados-ags').classList.add('hidden');
  document.body.style.overflow = '';
}

function abrirProximoAgendamento() {
  const ag = _dadosAgsRef.proximo;
  if (!ag) return mostrarToast('Nenhum agendamento futuro.', 'aviso');
  abrirDetalhesPainel(ag);
}

async function carregarDados() {
  const el = document.getElementById('dados-conteudo');
  el.innerHTML = '<div class="carregando">Carregando estatísticas...</div>';

  const hoje  = obterDataISO(new Date());
  const agora = new Date();

  const inicioMes = `${agora.getFullYear()}-${String(agora.getMonth()+1).padStart(2,'0')}-01`;
  const fimMes    = obterDataISO(new Date(agora.getFullYear(), agora.getMonth()+1, 0));

  const dow = agora.getDay();
  const seg = new Date(agora); seg.setDate(agora.getDate() - (dow === 0 ? 6 : dow - 1));
  const dom = new Date(seg);   dom.setDate(seg.getDate() + 6);
  const inicioSemana = obterDataISO(seg);
  const fimSemana    = obterDataISO(dom);

  try {
    const [{ data: agsMes }, { data: canceladosMes }, { data: proximos }] = await Promise.all([
      db.from('agendamentos').select('*').gte('data', inicioMes).lte('data', fimMes).neq('status', 'cancelado'),
      db.from('agendamentos').select('id').gte('data', inicioMes).lte('data', fimMes).eq('status', 'cancelado'),
      db.from('agendamentos').select('*').gte('data', hoje).eq('status', 'confirmado').order('data').order('horario').limit(1),
    ]);

    const agsHoje   = (agsMes || []).filter(ag => ag.data === hoje);
    const agsSemana = (agsMes || []).filter(ag => ag.data >= inicioSemana && ag.data <= fimSemana);

    const receitaHoje = agsHoje.reduce((t, ag) => t + getPrecoServico(ag.servico_nome), 0);
    const receitaMes  = (agsMes || []).reduce((t, ag) => t + getPrecoServico(ag.servico_nome), 0);

    // Serviço mais popular
    const contagem = {};
    for (const ag of (agsMes || [])) {
      ag.servico_nome.split(' + ').forEach(s => { const n = s.trim(); contagem[n] = (contagem[n]||0)+1; });
    }
    const top = Object.entries(contagem).sort((a,b) => b[1]-a[1])[0];

    const clientesUnicas = new Set((agsMes||[]).map(ag => ag.cliente_id)).size;
    const proximo = proximos?.[0];

    const MESES_N = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
    const proxFmt = proximo
      ? (() => { const d = new Date(proximo.data+'T12:00:00'); return `${String(d.getDate()).padStart(2,'0')} ${MESES_N[d.getMonth()]} · ${proximo.horario.substring(0,5)} — ${escaparHTML(proximo.nome_cliente)}`; })()
      : 'Nenhum agendamento futuro';

    const receitaSemana = agsSemana.reduce((t, ag) => t + getPrecoServico(ag.servico_nome), 0);

    // Separa realizados (passado) de futuros (a partir de hoje)
    const agsMesPassados = (agsMes||[]).filter(ag => ag.data < hoje);
    const agsMesFuturos  = (agsMes||[]).filter(ag => ag.data >= hoje);
    const receitaFutura  = agsMesFuturos.reduce((t, ag) => t + getPrecoServico(ag.servico_nome), 0);
    const clientesPassadas = new Set(agsMesPassados.map(ag => ag.cliente_id)).size;

    // Referências para o modal
    _dadosAgsRef = { hoje: agsHoje, semana: agsSemana, mes: agsMes || [], futuro: agsMesFuturos, proximo: proximos?.[0] || null };

    el.innerHTML = `
      <!-- ── Hero: Hoje ── -->
      <div class="dados-hero dados-hero--clicavel" onclick="abrirDadosAgendamentos('hoje')">
        <div class="dados-hero-esq">
          <div class="dados-hero-pre">✦ Resumo do dia</div>
          <div class="dados-hero-titulo">${formatarDataBR(hoje)}</div>
          <div class="dados-hero-hint">clique para ver detalhes</div>
        </div>
        <div class="dados-hero-stats">
          <div class="dados-hero-stat">
            <span class="dados-hero-num">${agsHoje.length}</span>
            <span class="dados-hero-desc">agendamentos</span>
          </div>
          <div class="dados-hero-divider"></div>
          <div class="dados-hero-stat">
            <span class="dados-hero-num">R$&nbsp;${receitaHoje.toLocaleString('pt-BR')}</span>
            <span class="dados-hero-desc">receita estimada</span>
          </div>
        </div>
      </div>

      <!-- ── Destaques ── -->
      <div class="dados-mes-titulo dados-mes-titulo--grande">Destaques</div>
      <div class="dados-grid dados-grid--destaques" style="margin-bottom:var(--space-xl)">
        <div class="dado-card dado-card--horizontal dados-hero--clicavel" onclick="abrirProximoAgendamento()">
          <div class="dado-card-icone"><i class="ti ti-clock" aria-hidden="true"></i></div>
          <div class="dado-card-body">
            <div class="dado-label">Próximo agendamento</div>
            <div class="dado-valor dado-valor--sm">${proxFmt}</div>
          </div>
        </div>
        <div class="dado-card dado-card--horizontal">
          <div class="dado-card-icone"><i class="ti ti-scissors" aria-hidden="true"></i></div>
          <div class="dado-card-body">
            <div class="dado-label">Serviço mais pedido${top ? ` · <strong>${top[1]}×</strong>` : ''}</div>
            <div class="dado-valor dado-valor--sm">${top ? escaparHTML(top[0]) : '—'}</div>
          </div>
        </div>
      </div>

      <!-- ── Mês ── -->
      <div class="dados-mes-titulo">
        ${MESES_PERIODO[agora.getMonth()]} de ${agora.getFullYear()}
      </div>

      <div class="dados-mes-grupos">
        <!-- Histórico: o que já aconteceu -->
        <div class="dados-grupo dados-grupo--historico">
          <div class="dados-grupo-header">Realizado</div>
          <div class="dado-card dado-card--horizontal">
            <div class="dado-card-icone"><i class="ti ti-users" aria-hidden="true"></i></div>
            <div class="dado-card-body">
              <div class="dado-valor">${clientesPassadas}</div>
              <div class="dado-label">Clientes atendidas este mês</div>
            </div>
          </div>
          <div class="dado-card dado-card--horizontal dados-hero--clicavel" onclick="abrirDadosAgendamentos('mes')" style="margin-top:var(--space-sm)">
            <div class="dado-card-icone"><i class="ti ti-clipboard-list" aria-hidden="true"></i></div>
            <div class="dado-card-body">
              <div class="dado-valor">${agsMesPassados.length}</div>
              <div class="dado-label">Atendimentos realizados</div>
            </div>
          </div>
        </div>

        <!-- Futuro: o que está por vir -->
        <div class="dados-grupo dados-grupo--futuro">
          <div class="dados-grupo-header">A vir</div>
          <div class="dado-card dado-card--horizontal dados-hero--clicavel" onclick="abrirDadosAgendamentos('futuro')">
            <div class="dado-card-icone"><i class="ti ti-calendar-event" aria-hidden="true"></i></div>
            <div class="dado-card-body">
              <div class="dado-valor">${agsMesFuturos.length}</div>
              <div class="dado-label">Agendamentos futuros</div>
            </div>
          </div>
        </div>
      </div>

      <!-- Receita estimada futura como banner -->
      <div class="receita-banner">
        <span class="receita-banner-label">Receita estimada — restante do mês</span>
        <span class="receita-banner-valor">R$ ${receitaFutura.toLocaleString('pt-BR')}</span>
      </div>

      <p class="dados-aviso">* Receitas calculadas com preços base. Valores reais podem variar.</p>
    `;
  } catch (err) {
    console.error('Erro ao carregar dados:', err);
    el.innerHTML = '<p style="color:var(--error)">Erro ao carregar estatísticas.</p>';
  }
}

// Retorna a data de um objeto Date como string YYYY-MM-DD
function obterDataISO(date) {
  return date.getFullYear() + '-' +
    String(date.getMonth() + 1).padStart(2, '0') + '-' +
    String(date.getDate()).padStart(2, '0');
}

// Formata YYYY-MM-DD para "Ter, 01/06/2025"
function formatarDataBR(dateStr) {
  const d = new Date(dateStr + 'T12:00:00');
  const dia = String(d.getDate()).padStart(2, '0');
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  return `${DIAS_SEMANA_CURTO[d.getDay()]}, ${dia}/${mes}/${d.getFullYear()}`;
}

// Escapa HTML para evitar XSS ao inserir texto dinâmico
function escaparHTML(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Exibe uma notificação toast temporária na parte inferior da tela
function mostrarToast(mensagem, tipo = 'info') {
  // Remove toast anterior se existir
  document.querySelector('.toast')?.remove();

  const toast = document.createElement('div');
  toast.className = `toast toast-${tipo}`;
  toast.textContent = mensagem;
  document.body.appendChild(toast);

  // Pequeno delay para acionar a transição CSS
  requestAnimationFrame(() => {
    requestAnimationFrame(() => toast.classList.add('toast-visivel'));
  });

  setTimeout(() => {
    toast.classList.remove('toast-visivel');
    setTimeout(() => toast.remove(), 350);
  }, 3200);
}
