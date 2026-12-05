// ============================================================
// painel.js — Painel da Ju (painel.html)
// Telas: Hoje · Agenda · Bloquear · Clientes · Resumo · Histórico.
// Navegação por #hash (o "voltar" do celular funciona). Detalhes
// abrem num painel que sobe de baixo (celular) ou ao lado (computador).
// Tabelas usadas: agendamentos, clientes, horarios_bloqueados — as
// permissões reais ficam nas políticas RLS do Supabase.
// ============================================================
(function () {
  'use strict';

  // ─── Regras do salão (espelham app.js / meus-agendamentos.js) ────────
  const HORARIOS = [
    '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
    '12:00', '12:30', '13:00', '13:30', '14:00', '14:30',
    '15:00', '15:30', '16:00', '16:30', '17:00',
  ];
  const DIAS_FUNCIONAMENTO = [2, 3, 4, 5, 6];   // terça a sábado
  const INICIO_DIA = 9 * 60;                     // 09:00
  const FIM_DIA    = 18 * 60;                    // referência da linha do tempo
  const FIM_MAXIMO = 20 * 60;                    // nenhum serviço termina depois das 20h
  const DURACAO = {
    'Teste de Mechas': 30,
    'Mechas/Reflexo/Luzes': 330,
    'Mechas/Reflexo/Luzes Meia Cabeça': 210,
    'Coloração': 120,
    'Hidratação': 90,
    'Corte': 60,
    'Escova Temporária': 180,
    'Corte Bordado': 90,
  };
  const LIMITE_INICIO = {
    'Mechas/Reflexo/Luzes': '14:00',
    'Mechas/Reflexo/Luzes Meia Cabeça': '15:00',
  };
  // Preços de tabela (estimativa; o valor real é combinado no salão)
  const PRECOS = {
    'Teste de Mechas':                  { valor: 0,   aPartir: false },
    'Mechas/Reflexo/Luzes':             { valor: 600, aPartir: true },
    'Mechas/Reflexo/Luzes Meia Cabeça': { valor: 300, aPartir: true },
    'Coloração':                        { valor: 160, aPartir: false },
    'Hidratação':                       { valor: 90,  aPartir: true },
    'Corte':                            { valor: 85,  aPartir: false },
    'Escova Temporária':                { valor: 290, aPartir: true },
    'Corte Bordado':                    { valor: 85,  aPartir: false },
  };

  // ─── Datas no fuso de São Paulo ──────────────────────────────────────
  const TZ = 'America/Sao_Paulo';
  const DIAS   = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const DIAS_C = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const MESES  = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const MESES_C = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const fmtSP = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  });

  function agora() {
    const p = Object.fromEntries(fmtSP.formatToParts(new Date()).map(x => [x.type, x.value]));
    return { iso: `${p.year}-${p.month}-${p.day}`, min: (Number(p.hour) % 24) * 60 + Number(p.minute) };
  }
  const hoje = () => agora().iso;
  const dUTC = iso => new Date(iso + 'T12:00:00Z');
  const isoDe = d => d.toISOString().slice(0, 10);
  const somaDias = (iso, n) => { const d = dUTC(iso); d.setUTCDate(d.getUTCDate() + n); return isoDe(d); };
  const diaSemana = iso => dUTC(iso).getUTCDay();
  const aberto = iso => DIAS_FUNCIONAMENTO.includes(diaSemana(iso));
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  function inicioSemana(iso) {           // segunda-feira da semana
    const dow = diaSemana(iso);
    return somaDias(iso, dow === 0 ? -6 : 1 - dow);
  }
  function fimMes(ano, mes) { return isoDe(new Date(Date.UTC(ano, mes + 1, 0, 12))); }
  function iniMes(ano, mes) { return `${ano}-${String(mes + 1).padStart(2, '0')}-01`; }

  // "sexta, 4 de dezembro" (+ ano quando não for o atual)
  function extenso(iso, { ano = false } = {}) {
    const d = dUTC(iso);
    const mostraAno = ano || d.getUTCFullYear() !== dUTC(hoje()).getUTCFullYear();
    return `${DIAS[d.getUTCDay()]}, ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}${mostraAno ? ' de ' + d.getUTCFullYear() : ''}`;
  }
  // "sex, 4 dez"
  function curto(iso) {
    const d = dUTC(iso);
    return `${DIAS_C[d.getUTCDay()]}, ${d.getUTCDate()} ${MESES_C[d.getUTCMonth()]}`;
  }
  // "Hoje" / "Amanhã" / "sex, 4 dez"
  function relativo(iso) {
    const h = hoje();
    if (iso === h) return 'Hoje';
    if (iso === somaDias(h, 1)) return 'Amanhã';
    if (iso === somaDias(h, -1)) return 'Ontem';
    return cap(curto(iso));
  }

  const hm = t => String(t || '').slice(0, 5);
  const paraMin = t => { const [h, m] = hm(t).split(':').map(Number); return h * 60 + m; };
  const paraHora = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const horaFalada = m => { const h = Math.floor(m / 60), r = m % 60; return `${h}h${r ? String(r).padStart(2, '0') : ''}`; };
  function duracaoTexto(min) {
    const h = Math.floor(min / 60), m = min % 60;
    if (!h) return `${m} min`;
    return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
  }
  function faltaTexto(min) {
    if (min < 60) return `em ${min} min`;
    const h = Math.floor(min / 60), m = min % 60;
    return `em ${h}h${m ? String(m).padStart(2, '0') : ''}`;
  }

  // ─── Agendamentos: leitura ───────────────────────────────────────────
  const servicosDe = ag => String(ag.servico_nome || '').split(' + ').map(s => s.trim()).filter(Boolean);
  const duracaoDe = nome => String(nome).split(' + ').reduce((t, s) => t + (DURACAO[s.trim()] ?? 30), 0);
  const durAg = ag => duracaoDe(ag.servico_nome);
  function limiteDe(nome) {
    const l = String(nome).split(' + ').map(s => LIMITE_INICIO[s.trim()]).filter(Boolean).sort();
    return l[0] || null;
  }
  function precoDe(nome) {
    let valor = 0, aPartir = false;
    String(nome).split(' + ').forEach(s => { const p = PRECOS[s.trim()]; if (p) { valor += p.valor; aPartir = aPartir || p.aPartir; } });
    return { valor, aPartir };
  }
  const reais = v => 'R$ ' + v.toLocaleString('pt-BR');
  const textoPreco = p => p.valor ? `${p.aPartir ? 'a partir de ' : ''}${reais(p.valor)}` : 'Grátis';

  // Status mostrado num dia. "Reagendado" não é gravado no banco: é um
  // agendamento que tem data_original. No dia antigo ele aparece como "Remarcado".
  function statusDe(ag, dia) {
    if (ag.status === 'cancelado') return 'cancelado';
    if (dia && ag.data_original === dia && ag.data !== dia) return 'remarcado';
    if (ag.data_original) return 'reagendado';
    return 'confirmado';
  }
  const ROTULO = { confirmado: 'Confirmado', reagendado: 'Reagendado', remarcado: 'Remarcado', cancelado: 'Cancelado' };
  const GRUPO_FILTRO = { confirmado: 'confirmado', reagendado: 'reagendado', remarcado: 'reagendado', cancelado: 'cancelado' };
  const selo = st => `<span class="pn-selo pn-selo--${st}">${ROTULO[st]}</span>`;

  // Hora exibida num dia (no dia antigo de um remarcado, vale o horário antigo)
  const horaNoDia = (ag, dia) => (statusDe(ag, dia) === 'remarcado' && ag.horario_original) ? hm(ag.horario_original) : hm(ag.horario);

  // Itens de um dia: os que estão nele + os que saíram dele (remarcados)
  function itensDoDia(lista, dia) {
    return lista
      .filter(ag => ag.data === dia || (ag.data_original === dia && ag.data !== dia && ag.status !== 'cancelado'))
      .sort((a, b) => horaNoDia(a, dia).localeCompare(horaNoDia(b, dia)));
  }
  const ativo = ag => ag.status !== 'cancelado';
  function jaPassou(ag) {
    const a = agora();
    return ag.data < a.iso || (ag.data === a.iso && paraMin(ag.horario) + durAg(ag) <= a.min);
  }

  function linkWhats(numero, nome) {
    let n = String(numero || '').replace(/\D/g, '');
    if (!n) return null;
    if (!(n.startsWith('55') && n.length >= 12)) n = '55' + n;
    const primeiro = String(nome || '').trim().split(/\s+/)[0] || '';
    const msg = `Olá${primeiro ? ', ' + primeiro : ''}! Aqui é a Ju, do salão Ju Rosa.`;
    return `https://wa.me/${n}?text=${encodeURIComponent(msg)}`;
  }
  function foneBonito(numero) {
    const n = String(numero || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
    if (n.length === 11) return `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}`;
    if (n.length === 10) return `(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}`;
    return String(numero || '');
  }

  // ─── Utilitários de tela ─────────────────────────────────────────────
  const $  = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const semAcento = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const mqLado  = window.matchMedia('(min-width: 1180px)');   // lista + detalhe lado a lado
  const mqReduz = window.matchMedia('(prefers-reduced-motion: reduce)');

  function esqueleto(n = 3) {
    return `<div class="pn-esqueleto" aria-hidden="true">${'<div class="pn-esqueleto-item"><span></span><span></span></div>'.repeat(n)}</div><p class="pn-sr">Carregando…</p>`;
  }
  function vazio(texto, icone = 'ti-calendar-off', extra = '') {
    return `<div class="pn-vazio"><i class="ti ${icone}" aria-hidden="true"></i><p>${texto}</p>${extra}</div>`;
  }
  function erro(texto = 'Não foi possível carregar. Verifique a internet.') {
    return `<div class="pn-vazio pn-vazio--erro" role="alert"><i class="ti ti-wifi-off" aria-hidden="true"></i><p>${texto}</p>
      <button type="button" class="pn-btn pn-btn--fantasma pn-btn--pequeno" data-acao="recarregar"><i class="ti ti-refresh" aria-hidden="true"></i>Tentar de novo</button></div>`;
  }

  // ─── Banco ───────────────────────────────────────────────────────────
  const AGS = new Map();            // cache id → agendamento (o detalhe lê daqui)
  const guardar = lista => { (lista || []).forEach(ag => AGS.set(ag.id, ag)); return lista || []; };

  async function agsDoDia(dia) {
    const { data, error } = await db.from('agendamentos').select('*')
      .or(`data.eq.${dia},data_original.eq.${dia}`)
      .order('horario', { ascending: true });
    if (error) throw error;
    return guardar(data);
  }
  async function agsIntervalo(de, ate, { comOriginais = true } = {}) {
    let q = db.from('agendamentos').select('*');
    q = comOriginais
      ? q.or(`and(data.gte.${de},data.lte.${ate}),and(data_original.gte.${de},data_original.lte.${ate})`)
      : q.gte('data', de).lte('data', ate);
    const { data, error } = await q.order('data', { ascending: true }).order('horario', { ascending: true });
    if (error) throw error;
    return guardar(data);
  }
  async function bloqueiosIntervalo(de, ate) {
    const { data, error } = await db.from('horarios_bloqueados').select('*')
      .gte('data', de).lte('data', ate)
      .order('data', { ascending: true }).order('horario', { ascending: true, nullsFirst: true });
    if (error) throw error;
    return data || [];
  }

  // Horários livres para remarcar (mesmas regras do site; ignora o próprio agendamento)
  async function horariosLivres(dia, servicoNome, ignorarId) {
    if (!aberto(dia)) return { tipo: 'fechado', horarios: [] };
    const dur = duracaoDe(servicoNome);
    const limite = limiteDe(servicoNome);
    const [r1, r2] = await Promise.all([
      db.from('agendamentos').select('id, horario, servico_nome, status').eq('data', dia).neq('status', 'cancelado'),
      db.from('horarios_bloqueados').select('horario, dia_inteiro').eq('data', dia),
    ]);
    if (r1.error || r2.error) throw (r1.error || r2.error);
    if ((r2.data || []).some(b => b.dia_inteiro)) return { tipo: 'bloqueado', horarios: [] };

    const ocupados = new Set();
    (r1.data || []).filter(a => a.id !== ignorarId && a.status !== 'cancelado').forEach(a => {
      const ini = paraMin(a.horario), d = duracaoDe(a.servico_nome);
      for (let m = 0; m < d; m += 30) ocupados.add(paraHora(ini + m));
      ocupados.add(paraHora(ini + d));     // intervalo de 30 min depois de cada atendimento
    });
    (r2.data || []).forEach(b => { if (!b.dia_inteiro && b.horario) ocupados.add(hm(b.horario)); });
    const a = agora();
    if (dia === a.iso) HORARIOS.forEach(h => { if (paraMin(h) <= a.min + 30) ocupados.add(h); });

    const valido = h => {
      const ini = paraMin(h);
      if (ini + dur > FIM_MAXIMO) return false;
      if (limite && ini > paraMin(limite)) return false;
      for (let m = 0; m < dur; m += 30) if (ocupados.has(paraHora(ini + m))) return false;
      const buf = paraHora(ini + dur);
      return !(HORARIOS.includes(buf) && ocupados.has(buf));
    };
    const horarios = HORARIOS.filter(valido);
    return { tipo: horarios.length ? 'ok' : 'lotado', horarios };
  }

  // ─── Avisos (toast) ──────────────────────────────────────────────────
  let toastTimer = null;
  function toast(msg, tipo = 'ok', acao = null) {
    const el = $('#pn-toast');
    clearTimeout(toastTimer);
    el.className = `pn-toast pn-toast--${tipo}`;
    el.innerHTML = `<i class="ti ${tipo === 'erro' ? 'ti-alert-circle' : 'ti-circle-check'}" aria-hidden="true"></i><span>${esc(msg)}</span>${acao ? `<button type="button" class="pn-toast-acao">${esc(acao.texto)}</button>` : ''}`;
    if (acao) $('.pn-toast-acao', el).addEventListener('click', () => { el.classList.remove('visivel'); acao.fn(); }, { once: true });
    requestAnimationFrame(() => el.classList.add('visivel'));
    toastTimer = setTimeout(() => el.classList.remove('visivel'), acao ? 6000 : 3500);
  }

  // ─── Confirmação ─────────────────────────────────────────────────────
  function confirmar({ titulo, texto, sim }) {
    return new Promise(resolve => {
      const caixa = $('#pn-confirma');
      const antes = document.activeElement;
      $('#pn-confirma-titulo').textContent = titulo;
      $('#pn-confirma-texto').innerHTML = texto;
      $('#pn-confirma-sim').textContent = sim;
      caixa.hidden = false;
      requestAnimationFrame(() => caixa.classList.add('aberto'));
      $('[data-confirma="nao"].pn-btn', caixa).focus();
      const fim = valor => {
        caixa.classList.remove('aberto');
        caixa.hidden = true;
        caixa.removeEventListener('click', clique);
        document.removeEventListener('keydown', tecla, true);
        if (antes && document.contains(antes)) antes.focus();
        resolve(valor);
      };
      const clique = e => { const b = e.target.closest('[data-confirma]'); if (b) fim(b.dataset.confirma === 'sim'); };
      const tecla = e => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fim(false); }
        if (e.key === 'Tab') prenderFoco(e, $('.pn-confirma-caixa', caixa));
      };
      caixa.addEventListener('click', clique);
      document.addEventListener('keydown', tecla, true);
    });
  }

  // ─── Calendário próprio (o do navegador não aceita estilo) ─────────
  // escolherData({ valor, min, max, fechado(iso), titulo }) → Promise<iso | null>
  function escolherData({ valor, min = null, max = null, fechado = null, titulo = 'Escolher data' } = {}) {
    return new Promise(resolve => {
      const caixa = $('#pn-cal'), grade = $('#pn-cal-grade');
      const antes = document.activeElement;
      const h = hoje();
      let foco = valor || h;
      if (min && foco < min) foco = min;
      if (max && foco > max) foco = max;
      let ano = +foco.slice(0, 4), mes = +foco.slice(5, 7) - 1;
      const pode = iso => !(min && iso < min) && !(max && iso > max) && !(fechado && fechado(iso));
      const isoDe = (a, m, d) => `${a}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      $('#pn-cal-pre').textContent = titulo;

      function desenhar(focar) {
        $('#pn-cal-titulo').textContent = cap(MESES[mes]) + ' ' + ano;
        const pri = new Date(Date.UTC(ano, mes, 1)).getUTCDay();
        const qtd = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
        let s = '<span></span>'.repeat(pri);
        for (let d = 1; d <= qtd; d++) {
          const iso = isoDe(ano, mes, d), ok = pode(iso);
          const cls = ['pn-cal-dia'];
          if (iso === h) cls.push('hoje');
          if (iso === valor) cls.push('sel');
          if (!ok) cls.push('fora');
          s += `<button type="button" class="${cls.join(' ')}" data-cal-dia="${iso}" tabindex="${iso === foco ? 0 : -1}" aria-pressed="${iso === valor}" aria-label="${esc(cap(extenso(iso)))}${iso === h ? ' (hoje)' : ''}${ok ? '' : ' — indisponível'}" ${ok ? '' : 'aria-disabled="true"'}>${d}</button>`;
        }
        grade.innerHTML = s;
        const [ma, mm] = min ? [+min.slice(0, 4), +min.slice(5, 7) - 1] : [-Infinity, 0];
        const [xa, xm] = max ? [+max.slice(0, 4), +max.slice(5, 7) - 1] : [Infinity, 0];
        $('[data-cal-mes="-1"]', caixa).disabled = ano * 12 + mes <= ma * 12 + mm;
        $('[data-cal-mes="1"]', caixa).disabled = ano * 12 + mes >= xa * 12 + xm;
        if (focar) $(`[data-cal-dia="${foco}"]`, grade)?.focus();
      }
      function irPara(iso, focar = true) {
        if (min && iso < min) iso = min;
        if (max && iso > max) iso = max;
        foco = iso; ano = +iso.slice(0, 4); mes = +iso.slice(5, 7) - 1;
        desenhar(focar);
      }
      function mudarMes(n) {
        const dia = Math.min(+foco.slice(8, 10), new Date(Date.UTC(ano, mes + n + 1, 0)).getUTCDate());
        const d = new Date(Date.UTC(ano, mes + n, dia));
        irPara(d.toISOString().slice(0, 10), false);
      }
      function escolher(iso) {
        if (!pode(iso)) return;
        fim(iso);
      }
      const fim = v => {
        caixa.classList.remove('aberto');
        caixa.hidden = true;
        caixa.removeEventListener('click', clique);
        document.removeEventListener('keydown', tecla, true);
        if (antes && document.contains(antes)) antes.focus();
        resolve(v);
      };
      const clique = e => {
        const d = e.target.closest('[data-cal-dia]');
        if (d) return escolher(d.dataset.calDia);
        const m = e.target.closest('[data-cal-mes]');
        if (m) return mudarMes(+m.dataset.calMes);
        const a = e.target.closest('[data-cal]');
        if (a?.dataset.cal === 'fechar') return fim(null);
        if (a?.dataset.cal === 'hoje') return pode(h) ? escolher(h) : irPara(h);
      };
      const tecla = e => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return fim(null); }
        if (e.key === 'Tab') { e.stopPropagation(); return prenderFoco(e, $('.pn-cal-caixa', caixa)); }
        if (!e.target.closest || !e.target.closest('#pn-cal-grade')) return;
        const passos = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
        if (e.key in passos) { e.preventDefault(); e.stopPropagation(); return irPara(somaDias(foco, passos[e.key])); }
        if (e.key === 'PageUp' || e.key === 'PageDown') { e.preventDefault(); e.stopPropagation(); mudarMes(e.key === 'PageUp' ? -1 : 1); return $(`[data-cal-dia="${foco}"]`, grade)?.focus(); }
        if (e.key === 'Home') { e.preventDefault(); return irPara(somaDias(foco, -diaSemana(foco))); }
        if (e.key === 'End') { e.preventDefault(); return irPara(somaDias(foco, 6 - diaSemana(foco))); }
      };
      desenhar(false);
      caixa.hidden = false;
      requestAnimationFrame(() => caixa.classList.add('aberto'));
      $(`[data-cal-dia="${foco}"]`, grade)?.focus();
      caixa.addEventListener('click', clique);
      document.addEventListener('keydown', tecla, true);
    });
  }
  const dataCurta = iso => iso ? `${dUTC(iso).getUTCDate()} ${MESES_C[dUTC(iso).getUTCMonth()]} ${iso.slice(0, 4)}` : '—';

  function prenderFoco(e, raiz) {
    const f = $$('button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])', raiz).filter(x => x.offsetParent !== null);
    if (!f.length) return;
    const p = f[0], u = f[f.length - 1];
    if (e.shiftKey && document.activeElement === p) { e.preventDefault(); u.focus(); }
    else if (!e.shiftKey && document.activeElement === u) { e.preventDefault(); p.focus(); }
  }

  // ═════════════════════════ ACESSO ═════════════════════════════════════
  function mostrar(estado) {
    document.body.dataset.estado = estado;
    $('#pn-verificando').hidden = estado !== 'verificando';
    $('#tela-login').hidden = estado !== 'login';
    $('#painel-principal').hidden = estado !== 'painel';
  }

  async function verificarSessao() {
    const { data: { session } } = await db.auth.getSession();
    if (session && ehContaAdmin(session.user?.email)) return entrarNoPainel();
    mostrar('login');
    if (session) {
      erroLogin('Esta área é exclusiva da administradora do salão.');
      $('#btn-sair-outra').hidden = false;
    }
  }

  function erroLogin(msg) {
    const el = $('#erro-login');
    el.textContent = msg;
    el.hidden = !msg;
  }

  async function fazerLogin(e) {
    e.preventDefault();
    const email = $('#email-login').value.trim();
    const senha = $('#senha-login').value;
    erroLogin('');
    if (!email || !senha) return erroLogin('Preencha o e-mail e a senha.');
    if (!ehContaAdmin(email)) return erroLogin('Acesso não autorizado.');
    const btn = $('#btn-entrar');
    btn.disabled = true; btn.textContent = 'Entrando…';
    const { error } = await db.auth.signInWithPassword({ email, password: senha });
    btn.disabled = false; btn.textContent = 'Entrar';
    if (error) {
      erroLogin('E-mail ou senha incorretos.');
      $('#senha-login').value = '';
      $('#senha-login').focus();
      return;
    }
    entrarNoPainel();
  }

  async function sair() {
    await db.auth.signOut();
    AGS.clear();
    fecharFolha();
    history.replaceState(null, '', location.pathname);
    $('#email-login').value = '';
    $('#senha-login').value = '';
    $('#btn-sair-outra').hidden = true;
    erroLogin('');
    mostrar('login');
  }

  function entrarNoPainel() {
    mostrar('painel');
    rotear();
  }

  // ═════════════════════════ NAVEGAÇÃO ══════════════════════════════════
  const TELAS = ['hoje', 'agenda', 'bloquear', 'clientes', 'resumo', 'historico', 'mais'];
  let telaAtual = null;

  function rotear() {
    let tela = location.hash.replace('#', '');
    if (!TELAS.includes(tela)) tela = 'hoje';
    if (tela === 'mais' && window.matchMedia('(min-width: 900px)').matches) tela = 'resumo';
    const trocou = tela !== telaAtual;
    telaAtual = tela;
    fecharFolha({ devolverFoco: false });
    $$('.pn-tela').forEach(s => { s.hidden = s.dataset.tela !== tela; });
    $$('.pn-nav-item[data-tela]').forEach(a => {
      const ativoNav = a.dataset.tela === tela || (a.dataset.tela === 'mais' && ['resumo', 'historico'].includes(tela));
      if (ativoNav) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    if (trocou) {
      window.scrollTo(0, 0);
      $('#t-' + tela)?.focus({ preventScroll: true });
    }
    carregarTela(tela);
  }

  function carregarTela(tela) {
    if (tela === 'hoje') return carregarHoje();
    if (tela === 'agenda') return carregarAgenda();
    if (tela === 'bloquear') return carregarBloquear();
    if (tela === 'clientes') return carregarClientes();
    if (tela === 'resumo') return carregarResumo();
    if (tela === 'historico') return carregarHistorico();
  }
  const recarregar = () => carregarTela(telaAtual);

  function irPara(tela) {
    if (location.hash === '#' + tela) rotear();
    else location.hash = tela;
  }

  // ═════════════════════════ ITEM DE AGENDAMENTO ════════════════════════
  function htmlItem(ag, dia, { data = false } = {}) {
    const st = statusDe(ag, dia);
    const ini = paraMin(horaNoDia(ag, dia));
    const dur = durAg(ag);
    let meta = '';
    if (st === 'remarcado') meta = `foi para ${curto(ag.data)} às ${hm(ag.horario)}`;
    else if (st === 'reagendado') meta = `antes: ${curto(ag.data_original)}${ag.horario_original ? ' às ' + hm(ag.horario_original) : ''}`;
    else meta = duracaoTexto(dur);
    const passou = ag.data === hoje() && st !== 'cancelado' && jaPassou(ag) ? ' pn-ag--passou' : '';
    return `
      <li>
        <button type="button" class="pn-ag pn-ag--${st}${passou}" data-abrir="${esc(ag.id)}" data-dia="${dia}">
          <span class="pn-ag-hora"><strong>${paraHora(ini)}</strong>${st !== 'remarcado' && st !== 'cancelado' ? `<small>${paraHora(ini + dur)}</small>` : ''}</span>
          <span class="pn-ag-corpo">
            <span class="pn-ag-nome">${esc(ag.nome_cliente)}</span>
            <span class="pn-ag-serv">${esc(servicosDe(ag).join(' + '))}</span>
            <span class="pn-ag-meta">${st !== 'confirmado' ? selo(st) : ''}<span>${data ? esc(curto(ag.data)) + ' · ' : ''}${esc(meta)}</span></span>
          </span>
          <i class="ti ti-chevron-right pn-ag-seta" aria-hidden="true"></i>
        </button>
      </li>`;
  }
  function htmlBloqueio(b) {
    return `
      <li class="pn-bl">
        <span class="pn-ag-hora"><strong>${b.dia_inteiro ? 'Dia' : hm(b.horario)}</strong></span>
        <span class="pn-ag-corpo">
          <span class="pn-ag-nome"><i class="ti ti-lock" aria-hidden="true"></i>${b.dia_inteiro ? 'Dia inteiro bloqueado' : 'Horário bloqueado'}</span>
          ${b.motivo ? `<span class="pn-ag-serv">${esc(b.motivo)}</span>` : ''}
        </span>
      </li>`;
  }

  // ═════════════════════════ DETALHE ════════════════════════════════════
  // O detalhe aparece ao lado da lista (computador largo) ou no painel deslizante.
  const det = { id: null, dia: null, modo: 'detalhe', alvo: null, remarcar: null, voltar: null, origem: null };

  function asideDaTela() {
    if (!mqLado.matches) return null;
    const mapa = { agenda: '#agenda-lado', historico: '#hist-lado' };
    return mapa[telaAtual] ? $(mapa[telaAtual]) : null;
  }

  function abrirDetalhe(id, dia, { voltar = null, origem = null } = {}) {
    const ag = AGS.get(id);
    if (!ag) return;
    const lado = voltar ? null : asideDaTela();
    Object.assign(det, { id, dia: dia || ag.data, modo: 'detalhe', remarcar: null, voltar, alvo: lado || 'folha' });
    if (!lado) det.origem = origem || document.activeElement;
    $$('.pn-ag[aria-current]').forEach(b => b.removeAttribute('aria-current'));
    $$(`.pn-ag[data-abrir="${CSS.escape(id)}"]`).forEach(b => b.setAttribute('aria-current', 'true'));
    desenharDetalhe();
  }

  function pintar(html) {
    if (det.alvo === 'folha') abrirFolha(html);
    else if (det.alvo) { det.alvo.innerHTML = html; }
  }

  function desenharDetalhe() {
    const ag = AGS.get(det.id);
    if (!ag) return;
    pintar(det.modo === 'remarcar' ? htmlRemarcar(ag) : htmlDetalhe(ag, det.dia));
    if (det.modo === 'remarcar' && det.remarcar && !det.remarcar.carregado) carregarHorasRemarcar();
  }

  function htmlDetalhe(ag, dia) {
    const st = statusDe(ag, dia);
    const ini = paraMin(ag.horario);
    const dur = durAg(ag);
    const preco = precoDe(ag.servico_nome);
    const wa = linkWhats(ag.whatsapp, ag.nome_cliente);
    const idTitulo = det.alvo === 'folha' ? 'pn-folha-titulo' : 'pn-lado-titulo';
    let historico = '';
    if (ag.data_original) {
      historico = st === 'remarcado'
        ? `<p class="pn-det-nota"><i class="ti ti-arrow-forward-up" aria-hidden="true"></i><span>Saiu de ${esc(extenso(ag.data_original))}${ag.horario_original ? ' às ' + hm(ag.horario_original) : ''}. Agora está marcado para <strong>${esc(extenso(ag.data))} às ${hm(ag.horario)}</strong>.</span></p>`
        : `<p class="pn-det-nota"><i class="ti ti-arrow-back-up" aria-hidden="true"></i><span>Remarcado. Antes era ${esc(extenso(ag.data_original))}${ag.horario_original ? ' às ' + hm(ag.horario_original) : ''}.</span></p>`;
    }
    const podeRemarcar = ag.status !== 'cancelado' && ag.data >= hoje();
    return `
      <div class="pn-det">
        ${det.voltar ? `<button type="button" class="pn-link pn-link--voltar" data-acao="det-voltar"><i class="ti ti-arrow-left" aria-hidden="true"></i>${esc(det.voltar.texto)}</button>` : ''}
        <p class="pn-det-selo">${selo(st === 'remarcado' ? 'reagendado' : st)}</p>
        <h2 class="pn-det-nome" id="${idTitulo}" tabindex="-1">${esc(ag.nome_cliente)}</h2>
        <p class="pn-det-quando">${esc(cap(extenso(ag.data)))}<br><strong>${paraHora(ini)} – ${paraHora(ini + dur)}</strong> · ${duracaoTexto(dur)}</p>
        ${wa ? `<a class="pn-btn pn-btn--whats pn-btn--bloco" href="${wa}" target="_blank" rel="noopener noreferrer"><i class="ti ti-brand-whatsapp" aria-hidden="true"></i>WhatsApp · ${esc(foneBonito(ag.whatsapp))}<span class="pn-sr"> (abre em outra aba)</span></a>` : ''}
        ${historico}
        <h3 class="pn-det-sub">Serviços</h3>
        <ul class="pn-det-servicos" role="list">
          ${servicosDe(ag).map(s => `<li><span>${esc(s)}</span><span>${duracaoTexto(DURACAO[s] ?? 30)} · ${esc(textoPreco(PRECOS[s] || { valor: 0 }))}</span></li>`).join('')}
        </ul>
        <dl class="pn-det-dados">
          <div><dt>Duração total</dt><dd>${duracaoTexto(dur)}</dd></div>
          <div><dt>Valor estimado</dt><dd>${esc(textoPreco(preco))}</dd></div>
        </dl>
        ${ag.observacoes ? `<h3 class="pn-det-sub">Observação</h3><p class="pn-det-obs">${esc(ag.observacoes)}</p>` : ''}
        ${ag.cliente_id ? `<button type="button" class="pn-link pn-link--seta" data-acao="ver-cliente" data-cliente="${esc(ag.cliente_id)}">Ver cliente e histórico<i class="ti ti-arrow-right" aria-hidden="true"></i></button>` : ''}
        <div class="pn-det-acoes">
          ${podeRemarcar ? `<button type="button" class="pn-btn pn-btn--secundario" data-acao="remarcar"><i class="ti ti-calendar-repeat" aria-hidden="true"></i>Remarcar</button>` : ''}
          ${ag.status !== 'cancelado' ? `<button type="button" class="pn-btn pn-btn--perigo-fantasma" data-acao="cancelar"><i class="ti ti-x" aria-hidden="true"></i>Cancelar</button>` : ''}
          ${ag.status === 'cancelado' ? `<button type="button" class="pn-btn pn-btn--perigo-fantasma" data-acao="excluir"><i class="ti ti-trash" aria-hidden="true"></i>Excluir</button>` : ''}
        </div>
      </div>`;
  }

  // ─── Remarcar ────────────────────────────────────────────────────────
  function iniciarRemarcar() {
    const ag = AGS.get(det.id);
    let dia = ag.data >= hoje() ? ag.data : hoje();
    if (!aberto(dia)) dia = proximoDiaAberto(dia);
    det.modo = 'remarcar';
    det.remarcar = { dia, hora: null, res: null, carregado: false, erro: false };
    desenharDetalhe();
  }
  function proximoDiaAberto(iso) { let d = iso; for (let i = 0; i < 14 && !aberto(d); i++) d = somaDias(d, 1); return d; }

  async function carregarHorasRemarcar() {
    const r = det.remarcar, ag = AGS.get(det.id);
    r.carregado = true; r.res = null; r.erro = false;
    const dia = r.dia;
    try {
      const res = await horariosLivres(dia, ag.servico_nome, ag.id);
      if (det.remarcar !== r || r.dia !== dia) return;
      r.res = res;
    } catch (e) {
      console.error(e);
      if (det.remarcar !== r) return;
      r.erro = true;
    }
    desenharDetalhe();
  }

  function htmlRemarcar(ag) {
    const r = det.remarcar;
    const idTitulo = det.alvo === 'folha' ? 'pn-folha-titulo' : 'pn-lado-titulo';
    const h = hoje();
    let dias = '';
    for (let i = 0; i < 28; i++) {
      const iso = somaDias(h, i);
      const ab = aberto(iso);
      dias += `<button type="button" class="pn-dia${iso === r.dia ? ' sel' : ''}" data-remarcar-dia="${iso}" aria-pressed="${iso === r.dia}" ${ab ? '' : 'disabled'} aria-label="${esc(extenso(iso))}${ab ? '' : ' — fechado'}">
        <span>${i === 0 ? 'hoje' : DIAS_C[diaSemana(iso)]}</span><strong>${dUTC(iso).getUTCDate()}</strong></button>`;
    }
    let horas;
    if (r.erro) horas = erro('Não foi possível ver os horários livres.');
    else if (!r.res) horas = esqueleto(1);
    else if (r.res.tipo === 'fechado') horas = vazio('O salão não abre neste dia.');
    else if (r.res.tipo === 'bloqueado') horas = vazio('Este dia está bloqueado.', 'ti-lock');
    else if (r.res.tipo === 'lotado') horas = vazio('Sem horário livre para este atendimento neste dia.');
    else horas = `<div class="pn-horas" role="group" aria-label="Horários livres">${r.res.horarios.map(x =>
      `<button type="button" class="pn-hora${x === r.hora ? ' sel' : ''}" data-remarcar-hora="${x}" aria-pressed="${x === r.hora}">${x}</button>`).join('')}</div>`;

    const dur = durAg(ag);
    return `
      <div class="pn-det">
        <button type="button" class="pn-link pn-link--voltar" data-acao="remarcar-voltar"><i class="ti ti-arrow-left" aria-hidden="true"></i>Voltar aos detalhes</button>
        <h2 class="pn-det-nome" id="${idTitulo}" tabindex="-1">Remarcar</h2>
        <p class="pn-det-quando">${esc(ag.nome_cliente)} · ${esc(servicosDe(ag).join(' + '))} (${duracaoTexto(dur)})<br>
          Hoje marcado: <strong>${esc(curto(ag.data))} às ${hm(ag.horario)}</strong></p>
        <h3 class="pn-det-sub">Novo dia</h3>
        <div class="pn-faixa pn-faixa--compacta" role="group" aria-label="Dias">${dias}</div>
        <button type="button" class="pn-link pn-data-escolher" data-acao="remarcar-data"><i class="ti ti-calendar" aria-hidden="true"></i><span>Outra data</span></button>
        <h3 class="pn-det-sub">Novo horário · ${esc(curto(r.dia))}</h3>
        ${horas}
        <div class="pn-det-acoes pn-det-acoes--fixas">
          <button type="button" class="pn-btn pn-btn--primario pn-btn--bloco" data-acao="remarcar-salvar" ${r.hora ? '' : 'disabled'}>
            ${r.hora ? `Remarcar para ${esc(curto(r.dia))} às ${r.hora}` : 'Escolha o novo horário'}
          </button>
        </div>
      </div>`;
  }

  async function salvarRemarcacao() {
    const ag = AGS.get(det.id), r = det.remarcar;
    if (!ag || !r?.hora) return;
    const btn = document.querySelector('[data-acao="remarcar-salvar"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Salvando…'; }
    const updates = { data: r.dia, horario: r.hora + ':00' };
    if (!ag.data_original) { updates.data_original = ag.data; updates.horario_original = ag.horario; }
    const { error } = await db.from('agendamentos').update(updates).eq('id', ag.id);
    if (error) {
      console.error(error);
      const conflito = error.code === '23505' || error.code === '23P01';
      toast(conflito ? 'Esse horário acabou de ser ocupado. Escolha outro.' : 'Não foi possível remarcar. Tente de novo.', 'erro');
      r.hora = null; r.carregado = false;
      desenharDetalhe();
      return;
    }
    AGS.set(ag.id, { ...ag, ...updates });
    toast(`Remarcado para ${curto(r.dia)} às ${r.hora}.`);
    det.modo = 'detalhe'; det.remarcar = null; det.dia = r.dia;
    desenharDetalhe();
    recarregar();
  }

  // ─── Cancelar / excluir ──────────────────────────────────────────────
  function resumoAg(ag) {
    return `<p><strong>${esc(ag.nome_cliente)}</strong><br>${esc(servicosDe(ag).join(' + '))}<br>${esc(cap(extenso(ag.data)))} às ${hm(ag.horario)}</p>`;
  }

  async function cancelarAg() {
    const ag = AGS.get(det.id);
    if (!ag) return;
    const ok = await confirmar({ titulo: 'Cancelar este agendamento?', texto: resumoAg(ag) + '<p class="pn-confirma-obs">O horário fica livre para outras clientes.</p>', sim: 'Sim, cancelar' });
    if (!ok) return;
    AGS.set(ag.id, { ...ag, status: 'cancelado' });     // otimista: a tela muda na hora
    desenharDetalhe(); redesenharLocal();
    const { error } = await db.from('agendamentos').update({ status: 'cancelado' }).eq('id', ag.id);
    if (error) {
      console.error(error);
      AGS.set(ag.id, ag);
      desenharDetalhe(); redesenharLocal();
      return toast('Não foi possível cancelar. Tente de novo.', 'erro');
    }
    toast('Agendamento cancelado.');
    recarregar();
  }

  async function excluirAg() {
    const ag = AGS.get(det.id);
    if (!ag) return;
    const ok = await confirmar({ titulo: 'Excluir de vez?', texto: resumoAg(ag) + '<p class="pn-confirma-obs">O registro some do histórico. Isso não pode ser desfeito.</p>', sim: 'Sim, excluir' });
    if (!ok) return;
    const { error } = await db.from('agendamentos').delete().eq('id', ag.id);
    if (error) { console.error(error); return toast('Não foi possível excluir. Tente de novo.', 'erro'); }
    AGS.delete(ag.id);
    fecharDetalhe();
    toast('Agendamento excluído.');
    recarregar();
  }

  // Redesenha a tela atual a partir do cache (sem ir ao banco)
  function redesenharLocal() {
    const atual = l => l.map(a => AGS.get(a.id) || a);
    if (telaAtual === 'agenda') { agenda.ags = atual(agenda.ags); desenharListaAgenda(); }
    else if (telaAtual === 'hoje') { hojeEstado.ags = atual(hojeEstado.ags); desenharHoje(); }
    else if (telaAtual === 'historico') { hist.ags = atual(hist.ags); desenharHistorico(); }
  }

  function fecharDetalhe() {
    if (det.alvo === 'folha') fecharFolha();
    else if (det.alvo) det.alvo.innerHTML = htmlLadoVazio();
    det.id = null;
  }
  const htmlLadoVazio = () => `<div class="pn-lado-vazio"><i class="ti ti-hand-finger" aria-hidden="true"></i><p>Toque num agendamento para ver os detalhes aqui.</p></div>`;

  // ─── Painel deslizante (folha) ───────────────────────────────────────
  let folhaAberta = false;
  function abrirFolha(html) {
    const f = $('#pn-folha');
    $('#pn-folha-corpo').innerHTML = html;
    if (!folhaAberta) {
      folhaAberta = true;
      f.hidden = false;
      document.body.classList.add('pn-travado');
      requestAnimationFrame(() => f.classList.add('aberto'));
    }
    const t = $('#pn-folha-titulo') || $('.pn-folha-fechar');
    t.focus({ preventScroll: true });
  }
  function fecharFolha({ devolverFoco = true } = {}) {
    if (!folhaAberta) return;
    folhaAberta = false;
    const f = $('#pn-folha');
    f.classList.remove('aberto');
    document.body.classList.remove('pn-travado');
    const esconder = () => { if (!folhaAberta) { f.hidden = true; $('#pn-folha-corpo').innerHTML = ''; } };
    if (mqReduz.matches) esconder(); else setTimeout(esconder, 220);
    if (det.alvo === 'folha') det.id = null;
    $$('.pn-ag[aria-current]').forEach(b => b.removeAttribute('aria-current'));
    if (devolverFoco && det.origem && document.contains(det.origem)) det.origem.focus({ preventScroll: true });
  }

  // ═════════════════════════ TELA: HOJE ═════════════════════════════════
  const hojeEstado = { ags: [], bls: [], carregadoEm: 0 };

  async function carregarHoje({ silencioso = false } = {}) {
    const h = hoje();
    $('#hoje-data').textContent = cap(extenso(h, { ano: false }));
    const a = agora();
    $('#t-hoje').textContent = `${a.min < 12 * 60 ? 'Bom dia' : a.min < 18 * 60 ? 'Boa tarde' : 'Boa noite'}, Ju`;
    if (!silencioso) {
      $('#hoje-proximo').innerHTML = '<div class="pn-destaque pn-destaque--carregando">' + esqueleto(1) + '</div>';
      $('#hoje-linha').innerHTML = esqueleto(4);
      $('#hoje-extras').innerHTML = '';
      $('#hoje-proximos').innerHTML = '<li>' + esqueleto(3) + '</li>';
    }
    try {
      const ate = somaDias(h, 21);
      const [ags, bls] = await Promise.all([agsIntervalo(h, ate), bloqueiosIntervalo(h, ate)]);
      Object.assign(hojeEstado, { ags, bls, carregadoEm: Date.now() });
      desenharHoje();
    } catch (e) {
      console.error(e);
      $('#hoje-proximo').innerHTML = '';
      $('#hoje-linha').innerHTML = erro();
      $('#hoje-proximos').innerHTML = '';
    }
  }

  function desenharHoje() {
    const h = hoje(), a = agora();
    const { ags, bls } = hojeEstado;
    const doDia = itensDoDia(ags, h);
    const ativos = doDia.filter(ag => ag.data === h && ativo(ag));
    const blsHoje = bls.filter(b => b.data === h);
    const diaTodo = blsHoje.find(b => b.dia_inteiro);

    // Próximo atendimento (ou o que está acontecendo agora)
    const emCurso = ativos.find(ag => paraMin(ag.horario) <= a.min && a.min < paraMin(ag.horario) + durAg(ag));
    const proximo = ativos.find(ag => paraMin(ag.horario) > a.min);
    const futuroOutroDia = ags.filter(ag => ag.data > h && ativo(ag)).sort((x, y) => (x.data + x.horario).localeCompare(y.data + y.horario))[0];
    let destaque = '';
    const cartao = (ag, rotulo, quando) => {
      const ini = paraMin(ag.horario), dur = durAg(ag);
      const wa = linkWhats(ag.whatsapp, ag.nome_cliente);
      return `
        <article class="pn-destaque" aria-label="${esc(rotulo)}">
          <p class="pn-destaque-rotulo"><span class="pn-ponto" aria-hidden="true"></span>${esc(rotulo)} · <strong>${esc(quando)}</strong></p>
          <button type="button" class="pn-destaque-corpo" data-abrir="${esc(ag.id)}" data-dia="${ag.data}">
            <span class="pn-destaque-hora">${paraHora(ini)}<small>até ${paraHora(ini + dur)}</small></span>
            <span class="pn-destaque-info">
              <span class="pn-destaque-nome">${esc(ag.nome_cliente)}</span>
              <span class="pn-destaque-serv">${esc(servicosDe(ag).join(' + '))} · ${duracaoTexto(dur)}</span>
            </span>
          </button>
          ${wa ? `<a class="pn-icone-btn pn-icone-btn--whats" href="${wa}" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp de ${esc(ag.nome_cliente)} (abre em outra aba)"><i class="ti ti-brand-whatsapp" aria-hidden="true"></i></a>` : ''}
        </article>`;
    };
    if (emCurso) destaque = cartao(emCurso, 'Agora', `termina às ${horaFalada(paraMin(emCurso.horario) + durAg(emCurso))}`);
    else if (proximo) destaque = cartao(proximo, 'Próxima cliente', faltaTexto(paraMin(proximo.horario) - a.min));
    else if (futuroOutroDia) destaque = cartao(futuroOutroDia, ativos.length ? 'Hoje acabou. Próxima' : 'Próximo atendimento', `${relativo(futuroOutroDia.data).toLowerCase()} às ${horaFalada(paraMin(futuroOutroDia.horario))}`);
    else destaque = `<div class="pn-destaque pn-destaque--vazio"><p>Nenhum atendimento marcado nas próximas semanas.</p></div>`;
    $('#hoje-proximo').innerHTML = destaque;

    // Linha do tempo
    const linha = $('#hoje-linha');
    if (!aberto(h) && !ativos.length) {
      linha.innerHTML = vazio('Hoje o salão não abre. Bom descanso!', 'ti-mood-smile');
    } else if (diaTodo && !ativos.length) {
      linha.innerHTML = vazio(`Dia inteiro bloqueado${diaTodo.motivo ? ': ' + esc(diaTodo.motivo) : ''}.`, 'ti-lock');
    } else if (!ativos.length && !blsHoje.length) {
      linha.innerHTML = vazio('Nenhum atendimento hoje.', 'ti-calendar-off');
    } else {
      linha.innerHTML = htmlLinhaDoTempo(ativos, blsHoje.filter(b => !b.dia_inteiro), a.min);
    }

    // Cancelados e remarcados de hoje
    const cancelados = doDia.filter(ag => ag.data === h && ag.status === 'cancelado');
    const remarcados = doDia.filter(ag => statusDe(ag, h) === 'remarcado');
    const bloco = (titulo, lista) => lista.length ? `
      <details class="pn-recolhe">
        <summary>${titulo} <span class="pn-contador">${lista.length}</span></summary>
        <ul class="pn-lista" role="list">${lista.map(ag => htmlItem(ag, h)).join('')}</ul>
      </details>` : '';
    $('#hoje-extras').innerHTML = bloco('Cancelados hoje', cancelados) + bloco('Remarcados para outro dia', remarcados);

    // Próximos dias
    let html = '', n = 0;
    for (let i = 1; i <= 21 && n < 6; i++) {
      const iso = somaDias(h, i);
      if (!aberto(iso)) continue;
      n++;
      const lista = ags.filter(ag => ag.data === iso && ativo(ag)).sort((x, y) => x.horario.localeCompare(y.horario));
      const bl = bls.filter(b => b.data === iso);
      const todo = bl.some(b => b.dia_inteiro);
      let resumo;
      if (todo) resumo = '<span class="pn-dias-bloq"><i class="ti ti-lock" aria-hidden="true"></i>Dia bloqueado</span>';
      else if (!lista.length) resumo = '<span class="pn-dias-livre">Livre</span>';
      else resumo = `<span>${lista.slice(0, 4).map(ag => `${hm(ag.horario)} ${esc(ag.nome_cliente.split(' ')[0])}`).join(' · ')}${lista.length > 4 ? ` · +${lista.length - 4}` : ''}</span>`;
      html += `
        <li>
          <button type="button" class="pn-dias-item" data-ir-dia="${iso}">
            <span class="pn-dias-data"><strong>${relativo(iso)}</strong>${/^(Hoje|Amanhã)$/.test(relativo(iso)) ? `<small>${esc(curto(iso))}</small>` : ''}</span>
            <span class="pn-dias-qtd${lista.length ? '' : ' zero'}">${lista.length}<small>${lista.length === 1 ? 'cliente' : 'clientes'}</small></span>
            <span class="pn-dias-resumo">${resumo}</span>
            <i class="ti ti-chevron-right" aria-hidden="true"></i>
          </button>
        </li>`;
    }
    $('#hoje-proximos').innerHTML = html;
  }

  // Blocos com altura proporcional à duração; intervalos livres viram "livre 14h–15h"
  function htmlLinhaDoTempo(ativos, bls, agoraMin) {
    const eventos = [
      ...ativos.map(ag => ({ tipo: 'ag', ini: paraMin(ag.horario), fim: paraMin(ag.horario) + durAg(ag), ag })),
      ...bls.map(b => ({ tipo: 'bl', ini: paraMin(b.horario), fim: paraMin(b.horario) + 30, b })),
    ].sort((x, y) => x.ini - y.ini);
    const fimDia = Math.max(FIM_DIA, ...eventos.map(e => e.fim));
    const h = hoje();
    let cursor = INICIO_DIA, html = '';
    const livre = (de, ate) => {
      if (ate - de < 30) return '';
      const passou = ate <= agoraMin ? ' passou' : '';
      return `<li class="pn-tl pn-tl--livre${passou}"><span class="pn-tl-hora">${paraHora(de)}</span><span class="pn-tl-livre">livre ${horaFalada(de)}–${horaFalada(ate)}</span></li>`;
    };
    for (const e of eventos) {
      if (e.ini > cursor) html += livre(cursor, e.ini);
      const altura = Math.max(64, Math.round((e.fim - e.ini) * 1.15));
      const passou = e.fim <= agoraMin ? ' passou' : (e.ini <= agoraMin && agoraMin < e.fim ? ' agora' : '');
      if (e.tipo === 'ag') {
        const ag = e.ag;
        html += `
          <li class="pn-tl pn-tl--ag${passou}" style="--altura:${altura}px">
            <span class="pn-tl-hora">${paraHora(e.ini)}</span>
            <button type="button" class="pn-tl-bloco${ag.data_original ? ' reagendado' : ''}" data-abrir="${esc(ag.id)}" data-dia="${h}">
              <span class="pn-tl-nome">${esc(ag.nome_cliente)}${passou === ' agora' ? ' <span class="pn-tl-agora">agora</span>' : ''}</span>
              <span class="pn-tl-serv">${esc(servicosDe(ag).join(' + '))}</span>
              <span class="pn-tl-faixa">${paraHora(e.ini)} – ${paraHora(e.fim)} · ${duracaoTexto(e.fim - e.ini)}${ag.data_original ? ' · reagendado' : ''}</span>
            </button>
          </li>`;
      } else {
        html += `
          <li class="pn-tl pn-tl--bl${passou}">
            <span class="pn-tl-hora">${paraHora(e.ini)}</span>
            <span class="pn-tl-bloqueio"><i class="ti ti-lock" aria-hidden="true"></i>Bloqueado${e.b.motivo ? ' · ' + esc(e.b.motivo) : ''}</span>
          </li>`;
      }
      cursor = Math.max(cursor, e.fim);
    }
    if (fimDia > cursor) html += livre(cursor, fimDia);
    return `<ol class="pn-tl-lista" role="list">${html}</ol>`;
  }

  // ═════════════════════════ TELA: AGENDA ═══════════════════════════════
  const agenda = { dia: null, visao: 'dia', filtro: 'todos', ags: [], bls: [], faixaDe: null, contagem: {} };

  function intervaloAgenda() {
    if (agenda.visao === 'semana') { const de = inicioSemana(agenda.dia); return [de, somaDias(de, 6)]; }
    return [agenda.dia, agenda.dia];
  }

  async function carregarAgenda() {
    if (!agenda.dia) agenda.dia = hoje();
    desenharCabAgenda();
    desenharFaixaAgenda();
    if (!det.id || det.alvo !== $('#agenda-lado')) $('#agenda-lado').innerHTML = htmlLadoVazio();
    $('#agenda-lista').innerHTML = esqueleto(4);
    $('#agenda-filtros').innerHTML = '';
    const [de, ate] = intervaloAgenda();
    const pedido = `${de}|${ate}|${agenda.visao}`;
    agenda.pedido = pedido;
    try {
      const [ags, bls] = await Promise.all([
        agenda.visao === 'dia' ? agsDoDia(de) : agsIntervalo(de, ate),
        bloqueiosIntervalo(de, ate),
      ]);
      if (agenda.pedido !== pedido) return;
      agenda.ags = ags; agenda.bls = bls;
      desenharListaAgenda();
      contarFaixa();
    } catch (e) {
      console.error(e);
      if (agenda.pedido === pedido) $('#agenda-lista').innerHTML = erro();
    }
  }

  function desenharCabAgenda() {
    $$('#tela-agenda [data-visao]').forEach(b => { const on = b.dataset.visao === agenda.visao; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
    let titulo;
    if (agenda.visao === 'semana') {
      const [de, ate] = intervaloAgenda();
      const a = dUTC(de), b = dUTC(ate);
      titulo = a.getUTCMonth() === b.getUTCMonth()
        ? `${a.getUTCDate()} a ${b.getUTCDate()} de ${MESES[b.getUTCMonth()]}`
        : `${a.getUTCDate()} ${MESES_C[a.getUTCMonth()]} a ${b.getUTCDate()} ${MESES_C[b.getUTCMonth()]}`;
    } else {
      titulo = (agenda.dia === hoje() ? 'Hoje · ' : agenda.dia === somaDias(hoje(), 1) ? 'Amanhã · ' : '') + cap(extenso(agenda.dia));
    }
    $('#agenda-titulo').textContent = titulo;
    $$('#tela-agenda [data-mover]').forEach(b => b.setAttribute('aria-label', agenda.visao === 'semana'
      ? (b.dataset.mover === '-1' ? 'Semana anterior' : 'Próxima semana')
      : (b.dataset.mover === '-1' ? 'Dia anterior' : 'Próximo dia')));
  }

  function desenharFaixaAgenda() {
    const h = hoje();
    // A faixa vai de 2 semanas antes até ~2 meses depois; se o dia escolhido sair dela, recentraliza
    if (!agenda.faixaDe || agenda.dia < agenda.faixaDe || agenda.dia > somaDias(agenda.faixaDe, 74)) {
      agenda.faixaDe = somaDias(agenda.dia < h ? agenda.dia : h, -14);
    }
    const [de, ate] = intervaloAgenda();
    let html = '';
    for (let i = 0; i < 75; i++) {
      const iso = somaDias(agenda.faixaDe, i);
      const sel = iso >= de && iso <= ate;
      const n = agenda.contagem[iso];
      html += `<button type="button" class="pn-dia${sel ? ' sel' : ''}${aberto(iso) ? '' : ' fechado'}${iso === h ? ' hoje' : ''}${iso < h ? ' passado' : ''}"
        data-agenda-dia="${iso}" aria-pressed="${iso === agenda.dia}" aria-label="${esc(extenso(iso))}${iso === h ? ' (hoje)' : ''}${n ? `, ${n} ${n > 1 ? 'atendimentos' : 'atendimento'}` : ''}">
        <span>${iso === h ? 'hoje' : DIAS_C[diaSemana(iso)]}</span><strong>${dUTC(iso).getUTCDate()}</strong><i class="pn-dia-pontos" aria-hidden="true">${n ? '•'.repeat(Math.min(n, 4)) : ''}</i></button>`;
    }
    const faixa = $('#agenda-faixa');
    faixa.innerHTML = html;
    const alvo = $(`[data-agenda-dia="${agenda.dia}"]`, faixa);
    if (alvo) faixa.scrollLeft = Math.max(0, alvo.offsetLeft - faixa.clientWidth / 2 + alvo.offsetWidth / 2);
  }

  // Pontinhos na faixa: quantos atendimentos cada dia tem
  async function contarFaixa() {
    const de = agenda.faixaDe, ate = somaDias(de, 74);
    try {
      const { data, error } = await db.from('agendamentos').select('data, status').gte('data', de).lte('data', ate).neq('status', 'cancelado');
      if (error) throw error;
      const c = {};
      (data || []).forEach(x => { if (x.status !== 'cancelado') c[x.data] = (c[x.data] || 0) + 1; });
      agenda.contagem = c;
      pintarContagem();
    } catch (e) { console.error(e); }
  }
  function pintarContagem() {
    $$('#agenda-faixa .pn-dia').forEach(b => {
      const n = agenda.contagem[b.dataset.agendaDia] || 0;
      $('.pn-dia-pontos', b).textContent = n ? '•'.repeat(Math.min(n, 4)) : '';
      const base = b.getAttribute('aria-label').replace(/, \d+ atendimentos?$/, '');
      b.setAttribute('aria-label', base + (n ? `, ${n} ${n > 1 ? 'atendimentos' : 'atendimento'}` : ''));
    });
  }

  function desenharListaAgenda() {
    const [de, ate] = intervaloAgenda();
    const dias = [];
    for (let d = de; d <= ate; d = somaDias(d, 1)) dias.push(d);

    // Contagem por status (todos os dias do intervalo)
    const cont = { todos: 0, confirmado: 0, reagendado: 0, cancelado: 0 };
    dias.forEach(d => itensDoDia(agenda.ags, d).forEach(ag => { cont.todos++; cont[GRUPO_FILTRO[statusDe(ag, d)]]++; }));
    const filtros = [['todos', 'Todos'], ['confirmado', 'Confirmados'], ['reagendado', 'Reagendados'], ['cancelado', 'Cancelados']];
    $('#agenda-filtros').innerHTML = filtros.map(([k, r]) =>
      `<button type="button" class="pn-chip pn-chip--${k}" data-filtro="${k}" aria-pressed="${agenda.filtro === k}">${r}<span>${cont[k]}</span></button>`).join('');

    const passa = (ag, d) => agenda.filtro === 'todos' || GRUPO_FILTRO[statusDe(ag, d)] === agenda.filtro;
    let html = '';
    for (const d of dias) {
      const itens = itensDoDia(agenda.ags, d).filter(ag => passa(ag, d));
      const bls = agenda.bls.filter(b => b.data === d);
      const todo = bls.find(b => b.dia_inteiro);
      const avulsos = agenda.filtro === 'todos' ? bls.filter(b => !b.dia_inteiro) : [];
      // Agendamentos e bloqueios misturados na ordem do horário
      const linhas = [
        ...itens.map(ag => ({ h: horaNoDia(ag, d), html: htmlItem(ag, d) })),
        ...avulsos.map(b => ({ h: hm(b.horario), html: htmlBloqueio(b) })),
      ].sort((x, y) => x.h.localeCompare(y.h));
      let corpo = '';
      if (todo) corpo += `<div class="pn-faixa-bloq"><i class="ti ti-lock" aria-hidden="true"></i>Dia inteiro bloqueado${todo.motivo ? ' · ' + esc(todo.motivo) : ''}</div>`;
      if (linhas.length) corpo += `<ul class="pn-lista" role="list">${linhas.map(l => l.html).join('')}</ul>`;
      else if (!todo) corpo += agenda.visao === 'dia'
        ? vazio(!aberto(d) ? 'O salão não abre neste dia.' : agenda.filtro === 'todos' ? (d === hoje() ? 'Nenhum atendimento hoje.' : 'Nenhum atendimento neste dia.') : 'Nada com este status neste dia.')
        : `<p class="pn-dia-vazio">${aberto(d) ? 'Sem atendimentos' : 'Fechado'}</p>`;
      html += agenda.visao === 'semana'
        ? `<section class="pn-grupo-dia${d === hoje() ? ' hoje' : ''}"><h2 class="pn-grupo-titulo">${esc(relativo(d))}<small>${esc(extenso(d))}</small></h2>${corpo}</section>`
        : corpo;
    }
    $('#agenda-lista').innerHTML = html;
    if (det.id && det.alvo && det.alvo !== 'folha' && det.alvo.isConnected && telaAtual === 'agenda') {
      $$(`.pn-ag[data-abrir="${CSS.escape(det.id)}"]`).forEach(b => b.setAttribute('aria-current', 'true'));
    }
  }

  function mudarDiaAgenda(iso) {
    agenda.dia = iso;
    carregarAgenda();
  }

  // ═════════════════════════ TELA: BLOQUEAR ═════════════════════════════
  const bloq = { dia: null, modo: 'horarios', sel: new Set(), bls: [], ags: [], pedido: null };

  async function carregarBloquear() {
    const h = hoje();
    if (!bloq.dia || bloq.dia < h) bloq.dia = aberto(h) ? h : proximoDiaAberto(h);
    desenharFaixaBloq();
    carregarDiaBloq();
    carregarProximosBloq();
  }

  function desenharFaixaBloq() {
    const h = hoje();
    let html = '';
    for (let i = 0; i < 42; i++) {
      const iso = somaDias(h, i), ab = aberto(iso);
      html += `<button type="button" class="pn-dia${iso === bloq.dia ? ' sel' : ''}${ab ? '' : ' fechado'}" data-bloq-dia="${iso}" aria-pressed="${iso === bloq.dia}" ${ab ? '' : 'disabled'} aria-label="${esc(extenso(iso))}${ab ? '' : ' — fechado'}">
        <span>${i === 0 ? 'hoje' : DIAS_C[diaSemana(iso)]}</span><strong>${dUTC(iso).getUTCDate()}</strong></button>`;
    }
    const f = $('#bloq-faixa');
    f.innerHTML = html;
    const alvo = $(`[data-bloq-dia="${bloq.dia}"]`, f);
    if (alvo) f.scrollLeft = Math.max(0, alvo.offsetLeft - f.clientWidth / 2 + alvo.offsetWidth / 2);
    $('#bloq-dia-texto').textContent = cap(extenso(bloq.dia));
  }

  async function carregarDiaBloq() {
    const dia = bloq.dia;
    bloq.pedido = dia;
    bloq.sel.clear();
    $('#lista-bloqueios').innerHTML = esqueleto(2);
    $('#bloq-horarios').innerHTML = esqueleto(1);
    $('#bloq-aviso').innerHTML = '';
    atualizarBotaoBloq();
    try {
      const [blsR, ags] = await Promise.all([
        db.from('horarios_bloqueados').select('*').eq('data', dia).order('horario', { ascending: true, nullsFirst: true }),
        agsDoDia(dia),
      ]);
      if (blsR.error) throw blsR.error;
      if (bloq.pedido !== dia) return;
      bloq.bls = blsR.data || [];
      bloq.ags = ags.filter(ag => ag.data === dia && ativo(ag));
      desenharDiaBloq();
    } catch (e) {
      console.error(e);
      if (bloq.pedido === dia) { $('#lista-bloqueios').innerHTML = erro(); $('#bloq-horarios').innerHTML = ''; }
    }
  }

  function desenharDiaBloq() {
    const todo = bloq.bls.find(b => b.dia_inteiro);
    const aviso = $('#bloq-aviso');
    if (todo) {
      aviso.innerHTML = `<div class="pn-alerta pn-alerta--bloq"><i class="ti ti-lock" aria-hidden="true"></i><p>Este dia inteiro já está bloqueado${todo.motivo ? ` (${esc(todo.motivo)})` : ''}.</p>
        <button type="button" class="pn-btn pn-btn--fantasma pn-btn--pequeno" data-remover-bloq="${esc(todo.id)}">Desfazer</button></div>`;
    } else if (bloq.ags.length) {
      aviso.innerHTML = `<div class="pn-alerta"><i class="ti ti-info-circle" aria-hidden="true"></i><p>Este dia tem ${bloq.ags.length} ${bloq.ags.length > 1 ? 'atendimentos' : 'atendimento'} (${bloq.ags.map(ag => hm(ag.horario)).join(', ')}). Bloquear não cancela ninguém.</p></div>`;
    } else aviso.innerHTML = '';
    $('#bloq-campos').hidden = !!todo;

    // Grade de horários
    const bloqueados = new Set(bloq.bls.filter(b => !b.dia_inteiro && b.horario).map(b => hm(b.horario)));
    const ocupados = new Map();
    bloq.ags.forEach(ag => { const ini = paraMin(ag.horario), d = durAg(ag); for (let m = 0; m < d; m += 30) ocupados.set(paraHora(ini + m), ag.nome_cliente.split(' ')[0]); });
    $('#bloq-horarios').innerHTML = HORARIOS.map(h => {
      if (bloqueados.has(h)) return `<button type="button" class="pn-hora bloqueada" disabled aria-label="${h}, já bloqueado"><i class="ti ti-lock" aria-hidden="true"></i>${h}</button>`;
      const quem = ocupados.get(h);
      return `<button type="button" class="pn-hora${bloq.sel.has(h) ? ' sel' : ''}${quem ? ' ocupada' : ''}" data-bloq-hora="${h}" aria-pressed="${bloq.sel.has(h)}"${quem ? ` aria-label="${h}, horário de ${esc(quem)}"` : ''}>${h}${quem ? `<small>${esc(quem)}</small>` : ''}</button>`;
    }).join('');
    aplicarModoBloq();

    // Lista do dia
    $('#lista-bloqueios').innerHTML = bloq.bls.length
      ? `<ul class="pn-lista pn-lista--bloq" role="list">${bloq.bls.map(b => htmlItemBloqueio(b)).join('')}</ul>`
      : vazio('Nenhum bloqueio neste dia.', 'ti-lock-open');
  }

  function htmlItemBloqueio(b, { data = false } = {}) {
    return `
      <li class="pn-blq">
        <span class="pn-blq-info">
          <strong>${data ? esc(cap(curto(b.data))) + ' · ' : ''}${b.dia_inteiro ? 'Dia inteiro' : hm(b.horario)}</strong>
          ${b.motivo ? `<small>${esc(b.motivo)}</small>` : ''}
        </span>
        <button type="button" class="pn-icone-btn pn-icone-btn--perigo" data-remover-bloq="${esc(b.id)}" aria-label="Remover bloqueio de ${esc(curto(b.data))}, ${b.dia_inteiro ? 'dia inteiro' : hm(b.horario)}"><i class="ti ti-trash" aria-hidden="true"></i></button>
      </li>`;
  }

  function aplicarModoBloq() {
    $$('#tela-bloquear [data-modo]').forEach(b => { const on = b.dataset.modo === bloq.modo; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
    $('#bloq-horarios').hidden = bloq.modo === 'dia';
    $('#bloq-horarios-dica').textContent = bloq.modo === 'dia'
      ? 'O dia todo fica fechado para agendamentos. Bloqueios avulsos deste dia são substituídos.'
      : 'Toque nos horários. Pode marcar vários.';
    atualizarBotaoBloq();
  }

  function atualizarBotaoBloq() {
    const btn = $('#btn-bloquear');
    if (bloq.modo === 'dia') { btn.disabled = false; btn.textContent = `Bloquear ${curto(bloq.dia)} inteiro`; return; }
    const n = bloq.sel.size;
    btn.disabled = !n;
    btn.textContent = n ? `Bloquear ${n} ${n > 1 ? 'horários' : 'horário'}` : 'Escolha os horários';
  }

  async function salvarBloqueio(e) {
    e.preventDefault();
    const dia = bloq.dia;
    const motivo = $('#bloq-motivo').value.trim() || null;
    const btn = $('#btn-bloquear');
    if (bloq.modo !== 'dia' && !bloq.sel.size) return;
    btn.disabled = true; btn.textContent = 'Bloqueando…';
    try {
      if (bloq.modo === 'dia') {
        const avulsos = bloq.bls.filter(b => !b.dia_inteiro);
        const { data, error } = await db.from('horarios_bloqueados').insert([{ data: dia, horario: null, dia_inteiro: true, motivo }]).select('id');
        if (error) throw error;
        // Como antes: o dia inteiro substitui os bloqueios avulsos do dia
        await db.from('horarios_bloqueados').delete().eq('data', dia).eq('dia_inteiro', false);
        const ids = (data || []).map(x => x.id);
        toast(`${cap(curto(dia))} bloqueado o dia inteiro.`, 'ok', { texto: 'Desfazer', fn: () => desfazerBloqueio(ids, dia, avulsos) });
      } else {
        const horas = [...bloq.sel].sort();
        const { data, error } = await db.from('horarios_bloqueados').insert(horas.map(h => ({ data: dia, horario: h + ':00', dia_inteiro: false, motivo }))).select('id');
        if (error) throw error;
        const ids = (data || []).map(x => x.id);
        toast(horas.length > 1 ? `${horas.length} horários bloqueados.` : `${horas[0]} bloqueado.`, 'ok', { texto: 'Desfazer', fn: () => desfazerBloqueio(ids, dia, []) });
      }
      $('#bloq-motivo').value = '';
      bloq.modo = 'horarios';
      await carregarDiaBloq();
      carregarProximosBloq();
    } catch (err) {
      console.error(err);
      toast('Não foi possível bloquear. Tente de novo.', 'erro');
      atualizarBotaoBloq();
    }
  }

  async function desfazerBloqueio(ids, dia, restaurar) {
    try {
      if (ids.length) { const { error } = await db.from('horarios_bloqueados').delete().in('id', ids); if (error) throw error; }
      if (restaurar.length) {
        const { error } = await db.from('horarios_bloqueados').insert(restaurar.map(b => ({ data: b.data, horario: b.horario, dia_inteiro: false, motivo: b.motivo })));
        if (error) throw error;
      }
      toast('Bloqueio desfeito.');
    } catch (e) { console.error(e); toast('Não foi possível desfazer.', 'erro'); }
    if (telaAtual === 'bloquear') { if (bloq.dia === dia) carregarDiaBloq(); carregarProximosBloq(); }
    else recarregar();
  }

  async function removerBloqueio(id) {
    const b = [...bloq.bls, ...(bloq.proximos || [])].find(x => x.id === id);
    const desc = b ? `${cap(extenso(b.data))} · ${b.dia_inteiro ? 'dia inteiro' : hm(b.horario)}${b.motivo ? ' · ' + esc(b.motivo) : ''}` : '';
    const ok = await confirmar({ titulo: 'Remover este bloqueio?', texto: `<p>${desc}</p><p class="pn-confirma-obs">O horário volta a ficar disponível para as clientes.</p>`, sim: 'Sim, remover' });
    if (!ok) return;
    const { error } = await db.from('horarios_bloqueados').delete().eq('id', id);
    if (error) { console.error(error); return toast('Não foi possível remover. Tente de novo.', 'erro'); }
    toast('Bloqueio removido.');
    carregarDiaBloq();
    carregarProximosBloq();
  }

  async function removerTodosBloqueios() {
    const ok = await confirmar({
      titulo: 'Remover TODOS os bloqueios?',
      texto: '<p>Todos os bloqueios, de todos os dias, serão apagados e esses horários voltam a ficar disponíveis.</p><p class="pn-confirma-obs">Isso não pode ser desfeito.</p>',
      sim: 'Sim, remover todos',
    });
    if (!ok) return;
    const { error } = await db.from('horarios_bloqueados').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    if (error) { console.error(error); return toast('Não foi possível remover. Tente de novo.', 'erro'); }
    toast('Todos os bloqueios foram removidos.');
    carregarDiaBloq();
    carregarProximosBloq();
  }

  async function carregarProximosBloq() {
    const el = $('#bloq-proximos');
    el.innerHTML = esqueleto(2);
    try {
      const lista = await bloqueiosIntervalo(hoje(), somaDias(hoje(), 365));
      bloq.proximos = lista;
      $('#btn-remover-todos').hidden = !lista.length;
      if (!lista.length) { el.innerHTML = vazio('Nenhum bloqueio marcado.', 'ti-lock-open'); return; }
      // Agrupa por dia: "ter, 8 dez — 10:00, 10:30"
      const porDia = new Map();
      lista.forEach(b => { if (!porDia.has(b.data)) porDia.set(b.data, []); porDia.get(b.data).push(b); });
      el.innerHTML = `<ul class="pn-lista" role="list">${[...porDia.entries()].slice(0, 20).map(([d, bs]) => {
        const todo = bs.find(b => b.dia_inteiro);
        const motivos = [...new Set(bs.map(b => b.motivo).filter(Boolean))];
        return `<li><button type="button" class="pn-blq-dia" data-bloq-dia="${d}">
          <strong>${esc(cap(curto(d)))}</strong>
          <span>${todo ? 'Dia inteiro' : bs.map(b => hm(b.horario)).join(', ')}${motivos.length ? ' · ' + esc(motivos.join(', ')) : ''}</span>
          <i class="ti ti-chevron-right" aria-hidden="true"></i></button></li>`;
      }).join('')}</ul>`;
    } catch (e) { console.error(e); el.innerHTML = erro(); }
  }

  // ═════════════════════════ TELA: CLIENTES ═════════════════════════════
  const cli = { lista: [], porId: new Map(), carregado: false, sel: null };

  async function carregarClientes() {
    const el = $('#clientes-lista');
    if (!cli.carregado) el.innerHTML = esqueleto(5);
    if (mqLado.matches && !cli.sel) $('#clientes-lado').innerHTML = `<div class="pn-lado-vazio"><i class="ti ti-user" aria-hidden="true"></i><p>Escolha uma cliente para ver o histórico.</p></div>`;
    try {
      const [rc, ra, rs] = await Promise.all([
        db.from('clientes').select('id, nome, whatsapp, created_at').order('nome', { ascending: true }),
        db.from('agendamentos').select('*').order('data', { ascending: false }).order('horario', { ascending: false }),
        db.auth.getSession(),
      ]);
      if (rc.error) throw rc.error;
      // A conta da própria Ju pode ter um perfil antigo em "clientes": não entra na lista
      const idDaJu = rs?.data?.session?.user?.id;
      if (ra.error) throw ra.error;
      const ags = guardar(ra.data);
      const porId = new Map();
      (rc.data || []).filter(c => c.id !== idDaJu).forEach(c => porId.set(c.id, { ...c, ags: [] }));
      ags.forEach(ag => {
        if (!ag.cliente_id || ag.cliente_id === idDaJu) return;
        if (!porId.has(ag.cliente_id)) porId.set(ag.cliente_id, { id: ag.cliente_id, nome: ag.nome_cliente, whatsapp: ag.whatsapp, created_at: null, ags: [] });
        porId.get(ag.cliente_id).ags.push(ag);
      });
      cli.porId = porId;
      cli.lista = [...porId.values()].sort((a, b) => semAcento(a.nome).localeCompare(semAcento(b.nome)));
      cli.carregado = true;
      $('#clientes-total').textContent = `${cli.lista.length} ${cli.lista.length === 1 ? 'cliente cadastrada' : 'clientes cadastradas'}`;
      desenharClientes();
      if (cli.abrir && porId.has(cli.abrir)) { const id = cli.abrir; cli.abrir = null; abrirCliente(id); }
      else if (cli.sel && mqLado.matches && porId.has(cli.sel)) abrirCliente(cli.sel);
    } catch (e) { console.error(e); el.innerHTML = erro(); }
  }

  function resumoCliente(c) {
    const h = hoje();
    const feitos = c.ags.filter(ag => ativo(ag) && jaPassou(ag));
    const proximo = c.ags.filter(ag => ativo(ag) && ag.data >= h && !jaPassou(ag)).sort((a, b) => (a.data + a.horario).localeCompare(b.data + b.horario))[0];
    const ultimo = feitos.sort((a, b) => (b.data + b.horario).localeCompare(a.data + a.horario))[0];
    return { feitos: feitos.length, proximo, ultimo, cancelados: c.ags.filter(ag => ag.status === 'cancelado').length };
  }

  function desenharClientes() {
    const termo = semAcento($('#clientes-busca').value.trim());
    const dig = termo.replace(/\D/g, '');
    const lista = cli.lista.filter(c => !termo || semAcento(c.nome).includes(termo) || (dig.length >= 3 && String(c.whatsapp).replace(/\D/g, '').includes(dig)));
    const el = $('#clientes-lista');
    if (!lista.length) { el.innerHTML = vazio(termo ? 'Nenhuma cliente encontrada.' : 'Nenhuma cliente cadastrada ainda.', 'ti-user-search'); return; }
    el.innerHTML = `<ul class="pn-lista" role="list">${lista.map(c => {
      const r = resumoCliente(c);
      const info = r.proximo ? `próximo: ${curto(r.proximo.data)} às ${hm(r.proximo.horario)}` : r.ultimo ? `última vez: ${curto(r.ultimo.data)}` : 'ainda sem atendimentos';
      return `<li><button type="button" class="pn-cli${cli.sel === c.id ? ' sel' : ''}" data-cliente="${esc(c.id)}" ${cli.sel === c.id ? 'aria-current="true"' : ''}>
        <span class="pn-cli-avatar" aria-hidden="true">${esc((c.nome || '?').trim().charAt(0).toUpperCase())}</span>
        <span class="pn-cli-corpo"><span class="pn-cli-nome">${esc(c.nome)}</span><span class="pn-cli-info">${esc(info)}</span></span>
        <span class="pn-cli-qtd">${r.feitos}<small>${r.feitos === 1 ? 'visita' : 'visitas'}</small></span>
      </button></li>`;
    }).join('')}</ul>`;
  }

  function abrirCliente(id) {
    const c = cli.porId.get(id);
    if (!c) return;
    cli.sel = id;
    const r = resumoCliente(c);
    const wa = linkWhats(c.whatsapp, c.nome);
    const h = hoje();
    const futuros = c.ags.filter(ag => ag.data >= h && ativo(ag) && !jaPassou(ag)).sort((a, b) => (a.data + a.horario).localeCompare(b.data + b.horario));
    const passados = c.ags.filter(ag => !futuros.includes(ag));
    const lado = telaAtual === 'clientes' && mqLado.matches ? $('#clientes-lado') : null;
    const idTitulo = lado ? 'pn-lado-titulo' : 'pn-folha-titulo';
    const html = `
      <div class="pn-det">
        <h2 class="pn-det-nome" id="${idTitulo}" tabindex="-1">${esc(c.nome)}</h2>
        <p class="pn-det-quando">${[c.whatsapp ? esc(foneBonito(c.whatsapp)) : '', c.created_at ? `cliente desde ${esc(MESES[new Date(c.created_at).getMonth()])} de ${new Date(c.created_at).getFullYear()}` : ''].filter(Boolean).join(' · ')}</p>
        ${wa ? `<a class="pn-btn pn-btn--whats pn-btn--bloco" href="${wa}" target="_blank" rel="noopener noreferrer"><i class="ti ti-brand-whatsapp" aria-hidden="true"></i>Conversar no WhatsApp<span class="pn-sr"> (abre em outra aba)</span></a>` : ''}
        <dl class="pn-det-dados pn-det-dados--3">
          <div><dt>Atendimentos</dt><dd>${r.feitos}</dd></div>
          <div><dt>Marcados</dt><dd>${futuros.length}</dd></div>
          <div><dt>Cancelados</dt><dd>${r.cancelados}</dd></div>
        </dl>
        <h3 class="pn-det-sub">Próximos</h3>
        ${futuros.length ? `<ul class="pn-lista" role="list">${futuros.map(ag => htmlItem(ag, ag.data, { data: true })).join('')}</ul>` : '<p class="pn-dia-vazio">Nada marcado.</p>'}
        <h3 class="pn-det-sub">Histórico</h3>
        ${passados.length ? `<ul class="pn-lista" role="list">${passados.map(ag => htmlItem(ag, ag.data, { data: true })).join('')}</ul>` : '<p class="pn-dia-vazio">Sem histórico ainda.</p>'}
      </div>`;
    if (lado) {
      lado.innerHTML = html;
      $$('#clientes-lista .pn-cli').forEach(b => { const on = b.dataset.cliente === id; b.classList.toggle('sel', on); if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
      det.alvo = null;
    } else {
      det.origem = document.activeElement;
      det.alvo = 'folha';
      det.id = null;
      abrirFolha(html);
    }
    det.voltarCliente = id;
  }

  // ═════════════════════════ TELA: RESUMO ═══════════════════════════════
  const resumo = { ano: null, mes: null };

  async function carregarResumo() {
    if (resumo.ano === null) { const d = dUTC(hoje()); resumo.ano = d.getUTCFullYear(); resumo.mes = d.getUTCMonth(); }
    const { ano, mes } = resumo;
    $('#resumo-mes').textContent = `${cap(MESES[mes])} de ${ano}`;
    const el = $('#dados-conteudo');
    el.innerHTML = `<div class="pn-metricas">${'<div class="pn-metrica pn-metrica--carregando">' + esqueleto(1) + '</div>'.repeat(1)}</div>` + esqueleto(3);
    const de = iniMes(ano, mes), ate = fimMes(ano, mes), h = hoje();
    const pedido = de;
    resumo.pedido = pedido;
    try {
      const [doMes, proxR] = await Promise.all([
        agsIntervalo(de, ate, { comOriginais: false }),
        db.from('agendamentos').select('*').gte('data', h).neq('status', 'cancelado').order('data').order('horario').limit(8),
      ]);
      if (proxR.error) throw proxR.error;
      if (resumo.pedido !== pedido) return;
      const proximos = guardar(proxR.data).filter(ag => !jaPassou(ag)).slice(0, 5);
      const validos = doMes.filter(ativo);
      const realizados = validos.filter(jaPassou);
      const porVir = validos.filter(ag => !jaPassou(ag));
      const cancelados = doMes.filter(ag => ag.status === 'cancelado');
      const clientes = new Set(realizados.map(ag => ag.cliente_id || ag.nome_cliente)).size;
      const taxa = doMes.length ? Math.round((cancelados.length / doMes.length) * 100) : 0;
      const hojeN = validos.filter(ag => ag.data === h).length;
      const contagem = {};
      validos.forEach(ag => servicosDe(ag).forEach(s => { contagem[s] = (contagem[s] || 0) + 1; }));
      const ranking = Object.entries(contagem).sort((a, b) => b[1] - a[1]);
      const max = ranking[0]?.[1] || 1;
      const estimativa = validos.reduce((t, ag) => t + precoDe(ag.servico_nome).valor, 0);
      const estimativaVir = porVir.reduce((t, ag) => t + precoDe(ag.servico_nome).valor, 0);
      const ehMesAtual = de <= h && h <= ate;

      el.innerHTML = `
        <div class="pn-metricas">
          <button type="button" class="pn-metrica pn-metrica--principal" data-hist="realizados">
            <span class="pn-metrica-num">${realizados.length}</span>
            <span class="pn-metrica-rotulo">${realizados.length === 1 ? 'atendimento realizado' : 'atendimentos realizados'}</span>
            ${porVir.length ? `<span class="pn-metrica-extra">+ ${porVir.length} por vir neste mês</span>` : ''}
          </button>
          <div class="pn-metrica">
            <span class="pn-metrica-num">${clientes}</span>
            <span class="pn-metrica-rotulo">${clientes === 1 ? 'cliente atendida' : 'clientes atendidas'}</span>
          </div>
          <button type="button" class="pn-metrica" data-hist="cancelado">
            <span class="pn-metrica-num">${taxa}<small>%</small></span>
            <span class="pn-metrica-rotulo">de cancelamento</span>
            <span class="pn-metrica-extra">${cancelados.length} de ${doMes.length} ${doMes.length === 1 ? 'agendamento' : 'agendamentos'}</span>
          </button>
          ${ehMesAtual ? `<button type="button" class="pn-metrica" data-ir="hoje">
            <span class="pn-metrica-num">${hojeN}</span>
            <span class="pn-metrica-rotulo">${hojeN === 1 ? 'atendimento hoje' : 'atendimentos hoje'}</span>
          </button>` : ''}
        </div>

        <div class="pn-colunas pn-colunas--resumo">
          <section class="pn-bloco" aria-labelledby="r-servicos">
            <div class="pn-bloco-cab"><h2 class="pn-bloco-titulo" id="r-servicos">Serviços mais pedidos</h2></div>
            ${ranking.length ? `<ol class="pn-barras" role="list">${ranking.slice(0, 6).map(([s, n], i) => `
              <li class="${i === 0 ? 'topo' : ''}">
                <span class="pn-barras-nome">${esc(s)}</span>
                <span class="pn-barras-trilho" aria-hidden="true"><span style="width:${Math.max(4, Math.round((n / max) * 100))}%"></span></span>
                <span class="pn-barras-num">${n}<span class="pn-sr"> ${n === 1 ? 'vez' : 'vezes'}</span></span>
              </li>`).join('')}</ol>` : vazio('Nenhum serviço neste mês.', 'ti-scissors')}
          </section>

          <section class="pn-bloco" aria-labelledby="r-proximos">
            <div class="pn-bloco-cab"><h2 class="pn-bloco-titulo" id="r-proximos">Próximos agendamentos</h2></div>
            ${proximos.length ? `<ul class="pn-lista" role="list">${proximos.map(ag => htmlItem(ag, ag.data, { data: true })).join('')}</ul>` : vazio('Nenhum agendamento futuro.')}
          </section>
        </div>

        <p class="pn-estimativa">
          Estimativa pelos preços de tabela: <strong>${reais(estimativa)}</strong> no mês${ehMesAtual && estimativaVir ? ` (${reais(estimativaVir)} ainda por vir)` : ''}.
          <small>Serviços "a partir de" contam pelo menor valor; não é controle de caixa.</small>
        </p>`;
    } catch (e) { console.error(e); el.innerHTML = erro(); }
  }

  // ═════════════════════════ TELA: HISTÓRICO ════════════════════════════
  const hist = { periodo: 'mes', status: 'todos', de: null, ate: null, ags: [], pedido: null };
  const PERIODOS = [['semana', 'Esta semana'], ['mes', 'Este mês'], ['mes-passado', 'Mês passado'], ['ano', 'Este ano'], ['livre', 'Escolher período']];
  const STATUS_HIST = [['todos', 'Todos'], ['realizados', 'Realizados'], ['futuros', 'Futuros'], ['reagendado', 'Reagendados'], ['cancelado', 'Cancelados']];

  function intervaloHist() {
    const h = hoje(), d = dUTC(h), ano = d.getUTCFullYear(), mes = d.getUTCMonth();
    switch (hist.periodo) {
      case 'semana': { const de = inicioSemana(h); return [de, somaDias(de, 6)]; }
      case 'mes-passado': { const m = mes === 0 ? 11 : mes - 1, a = mes === 0 ? ano - 1 : ano; return [iniMes(a, m), fimMes(a, m)]; }
      case 'ano': return [`${ano}-01-01`, `${ano}-12-31`];
      case 'livre': return [hist.de || iniMes(ano, mes), hist.ate || fimMes(ano, mes)];
      default: return [iniMes(ano, mes), fimMes(ano, mes)];
    }
  }

  async function carregarHistorico() {
    $('#hist-periodos').innerHTML = PERIODOS.map(([k, r]) => `<button type="button" class="pn-chip" data-periodo="${k}" aria-pressed="${hist.periodo === k}">${r}</button>`).join('');
    const [de, ate] = intervaloHist();
    $('#hist-livre').hidden = hist.periodo !== 'livre';
    if (hist.periodo === 'livre') { hist.de = de; hist.ate = ate; $('#hist-de span').textContent = dataCurta(de); $('#hist-ate span').textContent = dataCurta(ate); }
    if (!det.id || det.alvo !== $('#hist-lado')) $('#hist-lado').innerHTML = htmlLadoVazio();
    $('#hist-lista').innerHTML = esqueleto(5);
    const pedido = `${de}|${ate}`;
    hist.pedido = pedido;
    if (de > ate) { $('#hist-lista').innerHTML = vazio('A data inicial precisa ser antes da final.', 'ti-calendar-x'); return; }
    try {
      const ags = await agsIntervalo(de, ate, { comOriginais: false });
      if (hist.pedido !== pedido) return;
      hist.ags = ags;
      desenharHistorico();
    } catch (e) { console.error(e); if (hist.pedido === pedido) $('#hist-lista').innerHTML = erro(); }
  }

  function categoriaHist(ag) {
    if (ag.status === 'cancelado') return 'cancelado';
    return jaPassou(ag) ? 'realizados' : 'futuros';
  }

  function desenharHistorico() {
    const termo = semAcento($('#hist-busca').value.trim());
    const base = hist.ags.filter(ag => !termo || semAcento(ag.nome_cliente).includes(termo) || semAcento(ag.servico_nome).includes(termo));
    const cont = { todos: base.length, realizados: 0, futuros: 0, reagendado: 0, cancelado: 0 };
    base.forEach(ag => { cont[categoriaHist(ag)]++; if (ag.data_original && ativo(ag)) cont.reagendado++; });
    $('#hist-status').innerHTML = STATUS_HIST.map(([k, r]) => `<button type="button" class="pn-chip pn-chip--${k}" data-hstatus="${k}" aria-pressed="${hist.status === k}">${r}<span>${cont[k]}</span></button>`).join('');
    const lista = base.filter(ag => hist.status === 'todos' || (hist.status === 'reagendado' ? ag.data_original && ativo(ag) : categoriaHist(ag) === hist.status));
    const el = $('#hist-lista');
    if (!lista.length) { el.innerHTML = vazio(termo ? 'Nada encontrado com essa busca.' : 'Nenhum agendamento neste período.', 'ti-history'); return; }
    // Futuros em ordem crescente; o resto, do mais recente para o mais antigo
    const ordenada = lista.slice().sort((a, b) => (hist.status === 'futuros' ? 1 : -1) * (a.data + a.horario).localeCompare(b.data + b.horario));
    const grupos = new Map();
    ordenada.forEach(ag => { if (!grupos.has(ag.data)) grupos.set(ag.data, []); grupos.get(ag.data).push(ag); });
    el.innerHTML = [...grupos.entries()].map(([d, ags]) => `
      <section class="pn-grupo-dia${d === hoje() ? ' hoje' : ''}">
        <h2 class="pn-grupo-titulo">${esc(relativo(d))}<small>${esc(extenso(d))}</small></h2>
        <ul class="pn-lista" role="list">${ags.sort((a, b) => a.horario.localeCompare(b.horario)).map(ag => htmlItem(ag, d)).join('')}</ul>
      </section>`).join('');
  }

  // ═════════════════════════ EVENTOS ════════════════════════════════════

  // Setas do teclado nos grupos de opção (Dia/Semana, Alguns horários/Dia inteiro)
  function setasRadio(e) {
    const op = e.target.closest('[role="radio"]');
    if (!op || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    const ops = $$('[role="radio"]', op.parentElement);
    const dir = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
    const prox = ops[(ops.indexOf(op) + dir + ops.length) % ops.length];
    e.preventDefault();
    prox.click();
    prox.focus();
  }

  function ligarEventos() {
    $('#form-login').addEventListener('submit', fazerLogin);
    $('#btn-sair-outra').addEventListener('click', sair);
    window.addEventListener('hashchange', () => { if (document.body.dataset.estado === 'painel') rotear(); });
    document.addEventListener('keydown', setasRadio);

    document.addEventListener('click', e => {
      if (document.body.dataset.estado !== 'painel') return;
      const t = e.target;

      // Abrir agendamento
      const ab = t.closest('[data-abrir]');
      if (ab) {
        const dentroFolha = ab.closest('#pn-folha');
        const voltarCli = dentroFolha && det.voltarCliente && !det.id ? det.voltarCliente : null;
        const dentroLadoCli = ab.closest('#clientes-lado');
        abrirDetalhe(ab.dataset.abrir, ab.dataset.dia, {
          voltar: voltarCli ? { texto: 'Voltar para ' + (cli.porId.get(voltarCli)?.nome.split(' ')[0] || 'cliente'), cliente: voltarCli } : null,
          origem: dentroFolha ? det.origem : ab,
        });
        if (dentroLadoCli) det.alvo = 'folha';
        return;
      }
      const acao = t.closest('[data-acao]')?.dataset.acao;
      if (acao) {
        switch (acao) {
          case 'sair': return sair();
          case 'recarregar': return recarregar();
          case 'remarcar': return iniciarRemarcar();
          case 'remarcar-voltar': det.modo = 'detalhe'; det.remarcar = null; return desenharDetalhe();
          case 'remarcar-salvar': return salvarRemarcacao();
          case 'remarcar-data': return escolherData({ valor: det.remarcar?.dia, min: hoje(), fechado: d => !aberto(d), titulo: 'Novo dia' }).then(v => {
            if (!v || !det.remarcar) return;
            Object.assign(det.remarcar, { dia: v, hora: null, carregado: false, res: null });
            desenharDetalhe();
          });
          case 'cancelar': return cancelarAg();
          case 'excluir': return excluirAg();
          case 'det-voltar': { const c = det.voltar?.cliente; det.voltar = null; det.id = null; if (c) abrirCliente(c); return; }
          case 'ver-cliente': {
            const id = t.closest('[data-cliente]').dataset.cliente;
            cli.sel = id;
            if (cli.porId.has(id)) { det.id = null; return abrirCliente(id); }
            // Lista de clientes ainda não carregada: vai para a tela de clientes e abre ela lá
            cli.abrir = id;
            fecharFolha({ devolverFoco: false });
            return irPara('clientes');
          }
        }
      }
      if (t.closest('[data-fechar]')) return fecharFolha();

      // Remarcar: dia e hora
      const rd = t.closest('[data-remarcar-dia]');
      if (rd && det.remarcar) { det.remarcar.dia = rd.dataset.remarcarDia; det.remarcar.hora = null; det.remarcar.carregado = false; det.remarcar.res = null; return desenharDetalhe(); }
      const rh = t.closest('[data-remarcar-hora]');
      if (rh && det.remarcar) { det.remarcar.hora = rh.dataset.remarcarHora; desenharDetalhe(); $('[data-acao="remarcar-salvar"]')?.focus(); return; }

      // Hoje
      const irDia = t.closest('[data-ir-dia]');
      if (irDia) { agenda.dia = irDia.dataset.irDia; agenda.visao = 'dia'; agenda.filtro = 'todos'; return irPara('agenda'); }

      // Agenda
      const vis = t.closest('[data-visao]');
      if (vis) { agenda.visao = vis.dataset.visao; return carregarAgenda(); }
      const mov = t.closest('[data-mover]');
      if (mov) { agenda.dia = somaDias(agenda.dia, Number(mov.dataset.mover) * (agenda.visao === 'semana' ? 7 : 1)); return carregarAgenda(); }
      if (t.closest('#agenda-hoje')) return mudarDiaAgenda(hoje());
      const ad = t.closest('[data-agenda-dia]');
      if (ad) return mudarDiaAgenda(ad.dataset.agendaDia);
      const fil = t.closest('[data-filtro]');
      if (fil) { agenda.filtro = fil.dataset.filtro; return desenharListaAgenda(); }

      // Bloquear
      const bd = t.closest('[data-bloq-dia]');
      if (bd) { bloq.dia = bd.dataset.bloqDia; bloq.modo = 'horarios'; desenharFaixaBloq(); carregarDiaBloq(); if (bd.classList.contains('pn-blq-dia')) $('#tela-bloquear').scrollIntoView({ behavior: mqReduz.matches ? 'auto' : 'smooth' }); return; }
      const modo = t.closest('[data-modo]');
      if (modo) { bloq.modo = modo.dataset.modo; return aplicarModoBloq(); }
      const bh = t.closest('[data-bloq-hora]');
      if (bh) {
        const h = bh.dataset.bloqHora;
        if (bloq.sel.has(h)) bloq.sel.delete(h); else bloq.sel.add(h);
        bh.classList.toggle('sel', bloq.sel.has(h));
        bh.setAttribute('aria-pressed', String(bloq.sel.has(h)));
        return atualizarBotaoBloq();
      }
      const rb = t.closest('[data-remover-bloq]');
      if (rb) return removerBloqueio(rb.dataset.removerBloq);
      if (t.closest('#btn-remover-todos')) return removerTodosBloqueios();

      // Clientes
      const cb = t.closest('.pn-cli[data-cliente]');
      if (cb) { det.voltar = null; return abrirCliente(cb.dataset.cliente); }

      // Resumo
      const m = t.closest('[data-mes]');
      if (m) {
        resumo.mes += Number(m.dataset.mes);
        if (resumo.mes < 0) { resumo.mes = 11; resumo.ano--; }
        if (resumo.mes > 11) { resumo.mes = 0; resumo.ano++; }
        return carregarResumo();
      }
      const hl = t.closest('[data-hist]');
      if (hl) {
        hist.periodo = 'livre';
        hist.de = iniMes(resumo.ano, resumo.mes); hist.ate = fimMes(resumo.ano, resumo.mes);
        hist.status = hl.dataset.hist;
        $('#hist-busca').value = '';
        return irPara('historico');
      }
      const ir = t.closest('[data-ir]');
      if (ir) return irPara(ir.dataset.ir);

      // Histórico
      const per = t.closest('[data-periodo]');
      if (per) { hist.periodo = per.dataset.periodo; if (hist.periodo !== 'livre') { hist.de = hist.ate = null; } return carregarHistorico(); }
      const hs = t.closest('[data-hstatus]');
      if (hs) { hist.status = hs.dataset.hstatus; return desenharHistorico(); }
    });

    // Datas: calendário próprio do painel
    $('#agenda-data').addEventListener('click', async () => {
      const v = await escolherData({ valor: agenda.dia, titulo: 'Ir para o dia' });
      if (v) mudarDiaAgenda(v);
    });
    $('#bloquear-data').addEventListener('click', async () => {
      const v = await escolherData({ valor: bloq.dia, min: hoje(), fechado: d => !aberto(d), titulo: 'Dia para bloquear' });
      if (v) { bloq.dia = v; bloq.modo = 'horarios'; desenharFaixaBloq(); carregarDiaBloq(); }
    });
    $('#hist-de').addEventListener('click', async () => {
      const v = await escolherData({ valor: hist.de, max: hist.ate, titulo: 'Histórico a partir de' });
      if (v) { hist.de = v; carregarHistorico(); }
    });
    $('#hist-ate').addEventListener('click', async () => {
      const v = await escolherData({ valor: hist.ate, min: hist.de, titulo: 'Histórico até' });
      if (v) { hist.ate = v; carregarHistorico(); }
    });
    $('#form-bloquear').addEventListener('submit', salvarBloqueio);
    $('#clientes-busca').addEventListener('input', () => { if (cli.carregado) desenharClientes(); });
    $('#hist-busca').addEventListener('input', () => { if (hist.ags) desenharHistorico(); });

    // Painel deslizante: Esc fecha, Tab fica dentro
    document.addEventListener('keydown', e => {
      if (!folhaAberta || !$('#pn-confirma').hidden || !$('#pn-cal').hidden) return;
      if (e.key === 'Escape') { e.preventDefault(); fecharFolha(); }
      if (e.key === 'Tab') prenderFoco(e, $('.pn-folha-caixa'));
    });

    // Ao mudar a largura da tela, o detalhe troca de lugar
    mqLado.addEventListener('change', () => { if (document.body.dataset.estado === 'painel') { fecharFolha({ devolverFoco: false }); det.id = null; carregarTela(telaAtual); } });

    // "Hoje" se atualiza sozinho: contagem regressiva a cada minuto, dados a cada 5 min
    setInterval(() => {
      if (document.body.dataset.estado !== 'painel' || telaAtual !== 'hoje' || document.hidden) return;
      if (Date.now() - hojeEstado.carregadoEm > 5 * 60 * 1000) carregarHoje({ silencioso: true });
      else if (hojeEstado.carregadoEm) desenharHoje();
    }, 60 * 1000);
  }

  // ─── Início ──────────────────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', () => {
    ligarEventos();
    verificarSessao().catch(e => { console.error(e); mostrar('login'); });
  });
})();
