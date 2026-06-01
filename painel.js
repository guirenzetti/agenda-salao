// ============================================================
// painel.js — Lógica do painel administrativo da Ju Rosa
// ============================================================

// ─── Admin autorizado ────────────────────────────────────────
const ADMIN_EMAIL = 'jrrenzetti@gmail.com';

// ─── Constantes ──────────────────────────────────────────────
const HORARIOS = [
  '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '12:00', '12:30', '13:00', '13:30', '14:00', '14:30',
  '15:00', '15:30', '16:00', '16:30', '17:00'
];
const DIAS_SEMANA_CURTO = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

// ─── Estado do painel ────────────────────────────────────────
let dataAtual = obterDataISO(new Date()); // Data exibida na aba de agendamentos

// ─── Inicialização ───────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  verificarSessao();
  configurarEventos();
});

// Verifica sessão ativa do Supabase
async function verificarSessao() {
  const { data: { session } } = await db.auth.getSession();
  if (session?.user?.email === ADMIN_EMAIL) {
    mostrarPainel();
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
  document.getElementById('btn-hoje').addEventListener('click', () => {
    dataAtual = obterDataISO(new Date());
    carregarAgendamentos();
  });

  // Formulário de bloqueio de horário
  document.getElementById('form-bloquear').addEventListener('submit', async e => {
    e.preventDefault();
    await adicionarBloqueio();
  });

  // Toggle: bloquear dia inteiro oculta o campo de horário
  document.getElementById('bloquear-dia-inteiro').addEventListener('change', e => {
    document.getElementById('campo-horario-bloquear').style.display =
      e.target.checked ? 'none' : 'block';
  });

  // Data de bloqueio: carrega bloqueios existentes ao mudar
  document.getElementById('bloquear-data').addEventListener('change', e => {
    if (e.target.value) carregarBloqueiosDia(e.target.value);
  });

  // Preenche o select de horários na seção de bloqueio
  const selectHorario = document.getElementById('bloquear-horario');
  selectHorario.innerHTML =
    '<option value="">Selecione um horário</option>' +
    HORARIOS.map(h => `<option value="${h}">${h}</option>`).join('');
}

// ═══════════════════════════════════════════════════════════════
// AUTENTICAÇÃO
// ═══════════════════════════════════════════════════════════════

async function fazerLogin(email, senha) {
  const erroEl = document.getElementById('erro-login');
  erroEl.style.display = 'none';

  if (email !== ADMIN_EMAIL) {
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
}

// ═══════════════════════════════════════════════════════════════
// ABA: AGENDAMENTOS
// ═══════════════════════════════════════════════════════════════

// Avança ou retrocede um dia na navegação
function mudarData(dias) {
  const d = new Date(dataAtual + 'T12:00:00');
  d.setDate(d.getDate() + dias);
  dataAtual = obterDataISO(d);
  carregarAgendamentos();
}

// Busca e exibe os agendamentos do dia atual
async function carregarAgendamentos() {
  const lista    = document.getElementById('lista-agendamentos');
  const tituloEl = document.getElementById('titulo-data');

  // Atualiza o título com a data formatada
  const hoje    = obterDataISO(new Date());
  const isHoje  = dataAtual === hoje;
  tituloEl.textContent = isHoje
    ? `Hoje — ${formatarDataBR(dataAtual)}`
    : formatarDataBR(dataAtual);

  lista.innerHTML = '<div class="carregando">Carregando...</div>';

  try {
    const { data: agendamentos, error } = await db
      .from('agendamentos')
      .select('*')
      .eq('data', dataAtual)
      .order('horario', { ascending: true });

    if (error) throw error;

    if (!agendamentos?.length) {
      lista.innerHTML = '<div class="sem-dados">Nenhum agendamento para este dia.</div>';
      return;
    }

    lista.innerHTML = agendamentos.map(renderizarCardAgendamento).join('');
  } catch (err) {
    console.error('Erro ao carregar agendamentos:', err);
    lista.innerHTML = '<div class="carregando">Erro ao carregar. Tente novamente.</div>';
  }
}

// Gera o HTML de um card de agendamento
function renderizarCardAgendamento(ag) {
  const statusConfig = {
    confirmado: { texto: 'Confirmado', classe: 'status-confirmado' },
    cancelado:  { texto: 'Cancelado',  classe: 'status-cancelado' }
  };

  const s       = statusConfig[ag.status] || statusConfig.confirmado;
  const horario = ag.horario.substring(0, 5);
  const numWA   = ag.whatsapp.replace(/\D/g, '');

  return `
    <div class="card-agendamento ag-${ag.status}">
      <div class="ag-horario">${horario}</div>

      <div class="ag-info">
        <div class="ag-nome">${escaparHTML(ag.nome_cliente)}</div>
        <div class="ag-servico">${escaparHTML(ag.servico_nome)}</div>
        <div class="ag-whatsapp">
          <a href="https://wa.me/55${numWA}" target="_blank" rel="noopener">
            📱 ${escaparHTML(ag.whatsapp)}
          </a>
        </div>
        ${ag.observacoes ? `<div style="font-size:0.82rem; color:var(--text-muted); margin-top:4px;">💬 ${escaparHTML(ag.observacoes)}</div>` : ''}
      </div>

      <div class="ag-acoes">
        <span class="badge ${s.classe}">${s.texto}</span>
        ${ag.status !== 'cancelado' ? `
          <button class="btn-cancelar" onclick="alterarStatus('${ag.id}', 'cancelado')">
            ✕ Cancelar
          </button>
        ` : ''}
      </div>
    </div>
  `;
}

// Altera o status de um agendamento (confirmar ou cancelar)
async function alterarStatus(id, novoStatus) {
  const verbo = novoStatus === 'confirmado' ? 'confirmar' : 'cancelar';
  if (!confirm(`Deseja ${verbo} este agendamento?`)) return;

  try {
    const { error } = await db
      .from('agendamentos')
      .update({ status: novoStatus })
      .eq('id', id);

    if (error) throw error;

    mostrarToast(
      novoStatus === 'confirmado' ? 'Agendamento confirmado! ✓' : 'Agendamento cancelado.',
      novoStatus === 'confirmado' ? 'sucesso' : 'aviso'
    );
    await carregarAgendamentos();
  } catch (err) {
    console.error('Erro ao atualizar status:', err);
    mostrarToast('Erro ao atualizar. Tente novamente.', 'erro');
  }
}

// ═══════════════════════════════════════════════════════════════
// ABA: BLOQUEAR HORÁRIOS
// ═══════════════════════════════════════════════════════════════

function inicializarAbaBloqueio() {
  const hoje = obterDataISO(new Date());
  const inputData = document.getElementById('bloquear-data');
  inputData.min = hoje;
  if (!inputData.value) {
    inputData.value = hoje;
    carregarBloqueiosDia(hoje);
  } else {
    carregarBloqueiosDia(inputData.value);
  }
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

    if (!bloqueios?.length) {
      lista.innerHTML = '<p class="sem-dados-pequeno">Nenhum bloqueio neste dia.</p>';
      return;
    }

    lista.innerHTML = bloqueios.map(b => `
      <div class="item-bloqueio">
        <div class="bloqueio-info">
          <span class="bloqueio-horario">
            ${b.dia_inteiro ? '🔒 Dia inteiro' : '🕐 ' + (b.horario?.substring(0, 5) || '—')}
          </span>
          ${b.motivo ? `<span class="bloqueio-motivo">${escaparHTML(b.motivo)}</span>` : ''}
        </div>
        <button class="btn-remover" onclick="removerBloqueio('${b.id}', '${data}')">✕</button>
      </div>
    `).join('');
  } catch (err) {
    console.error('Erro ao carregar bloqueios:', err);
    lista.innerHTML = '<p class="sem-dados-pequeno" style="color:var(--error)">Erro ao carregar.</p>';
  }
}

// Adiciona um novo bloqueio de horário no banco
async function adicionarBloqueio() {
  const data      = document.getElementById('bloquear-data').value;
  const diaInteiro = document.getElementById('bloquear-dia-inteiro').checked;
  const horario   = document.getElementById('bloquear-horario').value;
  const motivo    = document.getElementById('bloquear-motivo').value.trim();

  if (!data) return mostrarToast('Selecione uma data.', 'erro');
  if (!diaInteiro && !horario) return mostrarToast('Selecione um horário ou marque "Dia inteiro".', 'erro');

  try {
    const { error } = await db
      .from('horarios_bloqueados')
      .insert([{
        data,
        horario:    diaInteiro ? null : horario + ':00',
        dia_inteiro: diaInteiro,
        motivo:     motivo || null
      }]);

    if (error) throw error;

    mostrarToast('Horário bloqueado com sucesso!', 'sucesso');

    // Reseta o formulário (mantém a data selecionada)
    document.getElementById('bloquear-dia-inteiro').checked = false;
    document.getElementById('campo-horario-bloquear').style.display = 'block';
    document.getElementById('bloquear-horario').value = '';
    document.getElementById('bloquear-motivo').value = '';

    await carregarBloqueiosDia(data);
  } catch (err) {
    console.error('Erro ao bloquear horário:', err);
    mostrarToast('Erro ao bloquear. Tente novamente.', 'erro');
  }
}

// Remove um bloqueio de horário existente
async function removerBloqueio(id, data) {
  if (!confirm('Remover este bloqueio?')) return;

  try {
    const { error } = await db
      .from('horarios_bloqueados')
      .delete()
      .eq('id', id);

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
    .replace(/"/g, '&quot;');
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
