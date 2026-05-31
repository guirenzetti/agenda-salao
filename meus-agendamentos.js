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

const DIAS_SEMANA = [
  'Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira',
  'Quinta-feira', 'Sexta-feira', 'Sábado'
];

let _clienteId = null;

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
    .select('nome')
    .eq('id', _clienteId)
    .single();

  if (perfil?.nome) {
    document.getElementById('saudacao').textContent =
      `Olá, ${perfil.nome.split(' ')[0]}! `;
  }

  atualizarHeader(perfil);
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

    // Histórico: passados OU cancelados
    const historico = (todos || []).filter(ag => {
      if (ag.status === 'cancelado') return true;
      return new Date(`${ag.data}T${ag.horario}`) <= agora;
    }).reverse(); // mais recentes primeiro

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
        <a href="index.html" class="btn-primario">Agendar agora</a>
      </div>`;
    return;
  }

  el.innerHTML = agendamentos
    .map((ag, i) => renderizarCard(ag, podeCancelar, i))
    .join('');
}

function renderizarCard(ag, podeCancelar, i = 0) {
  const horario = ag.horario.substring(0, 5);
  const duracao = SERVICOS_DURACAO[ag.servico_nome];
  const d       = new Date(ag.data + 'T12:00:00');
  const MESES   = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
  const DIAS    = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];

  const dadosAttr = escaparAttr(JSON.stringify({
    id: ag.id, servico: ag.servico_nome, data: ag.data,
    horario, nome: ag.nome_cliente, whatsapp: ag.whatsapp,
  }));

  return `
    <div class="card-meu-ag" style="animation-delay:${i * 0.08}s">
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
          <button class="btn-cancelar" onclick='cancelarAgendamento(${dadosAttr})'>
            Cancelar
          </button>
        ` : ''}
      </div>
    </div>`;
}

// ─── Cancelamento ────────────────────────────────────────────

async function cancelarAgendamento(dados) {
  const confirm1 = confirm(
    `Cancelar agendamento?\n\n` +
    `Serviço: ${dados.servico}\n` +
    `Data: ${formatarDataExibicao(dados.data)} às ${dados.horario}\n\n` +
    `Esta ação não pode ser desfeita.`
  );
  if (!confirm1) return;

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

    mostrarToast('Agendamento cancelado.', 'aviso');
    await carregarAgendamentos();

  } catch (err) {
    console.error('Erro ao cancelar agendamento:', err);
    mostrarToast('Erro ao cancelar. Tente novamente.', 'erro');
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

function formatarDataExibicao(dateStr) {
  const d = new Date(dateStr + 'T12:00:00');
  return `${DIAS_SEMANA[d.getDay()]}, ${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()}`;
}

function formatarDuracao(minutos) {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  if (h === 0) return `${m}min`;
  if (m === 0) return `${h}h`;
  return `${h}h${m}min`;
}

function escaparHTML(str) {
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function escaparAttr(str) {
  return String(str).replace(/'/g, '&#39;');
}

// ─── Header com dropdown do usuário ──────────────────────────

function atualizarHeader(perfil) {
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
        <a href="index.html#agendar" class="user-dropdown-item">
          <span class="user-dropdown-item-icon">🗓</span>
          Agendar horário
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

async function sairConta() {
  await db.auth.signOut();
  window.location.href = 'index.html';
}

document.addEventListener('click', () => {
  const menu = document.getElementById('user-dropdown-menu');
  const btn  = document.getElementById('user-dropdown-btn');
  if (menu) menu.classList.add('hidden');
  if (btn)  btn.classList.remove('aberto');
});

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
