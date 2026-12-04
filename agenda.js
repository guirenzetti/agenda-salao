// ============================================================
// agenda.js — Interface da seção "Agendar"
// Carta de serviços → dia → horário → revisão.
// Regras e banco continuam em app.js (getDuracao, buscarDisponibilidade,
// criarAgendamento). Aqui só se decide o que mostrar e quando.
// ============================================================
(function () {
  'use strict';

  // Categorias, variações e preços vêm de catalogo.js (compartilhado com a seção Serviços)
  const TESTE_MECHAS = 'Teste de Mechas';

  const ETAPAS = [
    { id: 'servicos', nome: 'Serviços' },
    { id: 'dia',      nome: 'Dia' },
    { id: 'horario',  nome: 'Horário' },
    { id: 'revisao',  nome: 'Revisão' },
  ];
  const DIAS_NA_FAIXA = 60;
  const BUSCA_PROXIMO_DIAS = 21;

  const MESES        = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const SEMANA_CURTA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const SEMANA_INICIAL = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
  const SEMANA_NOME  = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

  const mqDesktop = window.matchMedia('(min-width: 960px)');
  const mqReduz   = window.matchMedia('(prefers-reduced-motion: reduce)');

  const $  = (sel, raiz = document) => raiz.querySelector(sel);
  const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];
  const esc = s => escaparHTML(s);
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  // ─── Estado ──────────────────────────────────────────────────
  const estado = {
    servicos: [],        // nomes reais, na ordem de SERVICOS
    data: null,          // 'AAAA-MM-DD'
    horario: null,       // 'HH:MM'
    etapa: 0,            // celular: etapa visível
    filtro: 'todos',
    variante: {},        // id do item → nome da variante preferida
    disp: null,          // resultado de buscarDisponibilidade
    carregando: false,
    erroDisp: false,
    proximo: null,       // { iso, primeiro } próximo dia com vaga
    buscandoProximo: false,
    enviando: false,
    sucesso: false,
    calAno: 0,
    calMes: 0,
  };
  let CATALOGO = [];
  const itensPorLi = new Map();
  let tokenDisp = 0;
  let secaoVisivel = false;
  let focoAntesDoSheet = null;

  // ─── Catálogo / serviços ─────────────────────────────────────
  const { servico, opcoes, preco, reais, textoPreco } = window.Catalogo;
  const montarCatalogo = () => window.Catalogo.montar();

  function itemSelecionado(it) { return opcoes(it).some(v => estado.servicos.includes(v.nome)); }

  function nomeAtivo(it) {
    if (!it.variantes) return it.nome;
    const sel = it.variantes.find(v => estado.servicos.includes(v.nome));
    if (sel) return sel.nome;
    return (it.variantes.find(v => v.nome === estado.variante[it.id]) || it.variantes[0]).nome;
  }

  function exibicao(nome) {
    for (const c of CATALOGO) for (const it of c.itens) {
      const v = it.variantes && it.variantes.find(x => x.nome === nome);
      if (v) return { titulo: it.titulo, detalhe: v.rotulo, item: it };
    }
    return { titulo: nome, detalhe: null, item: null };
  }

  // ─── Preço e duração ─────────────────────────────────────────
  function totais() {
    const dur = estado.servicos.length ? getDuracao(estado.servicos.join(' + ')) : 0;
    let valor = 0, aPartir = false;
    estado.servicos.forEach(n => { const p = preco(n); valor += p.valor; aPartir = aPartir || p.aPartir; });
    return { dur, valor, aPartir };
  }

  function horaFim() {
    if (!estado.horario) return null;
    return minutosParaHora(horaParaMinutos(estado.horario) + totais().dur);
  }
  function horaFalada(hhmm) {
    const [h, m] = hhmm.split(':');
    return `${parseInt(h, 10)}h${m !== '00' ? m : ''}`;
  }

  // ─── Datas ───────────────────────────────────────────────────
  const dataDe    = iso => new Date(iso + 'T12:00:00');
  const hojeISO   = () => obterDataISO(new Date());
  const diaAberto = iso => DIAS_FUNCIONAMENTO.includes(dataDe(iso).getDay());

  function dataExtenso(iso) {
    const d = dataDe(iso);
    return `${DIAS_SEMANA[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`;
  }
  function dataCurta(iso) {
    const d = dataDe(iso);
    const amanha = new Date(); amanha.setDate(amanha.getDate() + 1);
    if (iso === hojeISO()) return 'Hoje';
    if (iso === obterDataISO(amanha)) return 'Amanhã';
    return `${cap(SEMANA_CURTA[d.getDay()])}, ${d.getDate()} ${MESES_CURTOS[d.getMonth()]}`;
  }

  // ─── Mudanças de estado ──────────────────────────────────────
  function sincronizarCampos() {
    $('#servico').value = estado.servicos.join(' + ');
    $('#data').value = estado.data || '';
    $('#horario-selecionado').value = estado.horario || '';
  }

  function definirServicos(lista) {
    const ordem = n => SERVICOS.findIndex(s => s.nome === n);
    estado.servicos = [...new Set(lista)].sort((a, b) => ordem(a) - ordem(b));
    estado.horario = null;
    esconderAlerta();
    atualizarCarta();
    if (estado.data) carregarHorarios(); else renderHorarios();
    atualizarTudo();
  }

  function alternarItem(it) {
    if (itemSelecionado(it)) {
      const remover = opcoes(it).map(v => v.nome);
      definirServicos(estado.servicos.filter(n => !remover.includes(n)));
    } else {
      definirServicos([...estado.servicos, nomeAtivo(it)]);
    }
  }

  function escolherVariante(it, nome) {
    estado.variante[it.id] = nome;
    const outros = estado.servicos.filter(n => !it.variantes.some(v => v.nome === n));
    definirServicos([...outros, nome]);
  }

  function selecionarData(iso, { rolarFaixa = true } = {}) {
    if (!iso || iso < hojeISO() || !diaAberto(iso)) return;
    estado.data = iso;
    estado.horario = null;
    const d = dataDe(iso);
    estado.calAno = d.getFullYear();
    estado.calMes = d.getMonth();
    esconderAlerta();
    atualizarFaixa(rolarFaixa);
    if (!$('#ag-mes').hidden) renderMes();
    carregarHorarios();
    atualizarTudo();
    // No computador, leva os olhos aos horários
    if (mqDesktop.matches && estado.servicos.length) {
      const alvo = $('#ag-etapa-horario');
      const r = alvo.getBoundingClientRect();
      if (r.top > window.innerHeight * 0.75) alvo.scrollIntoView({ behavior: comportamento(), block: 'center' });
    }
  }

  function selecionarHorario(h) {
    estado.horario = h;
    esconderAlerta();
    $$('.ag-hora').forEach(b => {
      const sel = b.dataset.hora === h;
      b.setAttribute('aria-pressed', String(sel));
      b.classList.toggle('sel', sel);
    });
    atualizarTudo();
  }

  const comportamento = () => (mqReduz.matches ? 'auto' : 'smooth');

  // ─── Carta de serviços ───────────────────────────────────────
  function renderCarta() {
    $('#ag-chips').innerHTML = [{ id: 'todos', nome: 'Todos' }, ...CATALOGO].map(c =>
      `<button type="button" class="ag-chip" data-cat="${c.id}" aria-pressed="false">${esc(c.nome)}</button>`
    ).join('');

    const carta = $('#ag-carta');
    carta.innerHTML = CATALOGO.map(c => `
      <div class="ag-grupo" data-cat="${c.id}">
        <h4 class="ag-grupo-titulo">${esc(c.nome)}</h4>
        <ul class="ag-lista" role="list">
          ${c.itens.map(htmlItem).join('')}
        </ul>
      </div>`).join('');

    itensPorLi.clear();
    const lis = $$('.ag-item', carta);
    let i = 0;
    CATALOGO.forEach(c => c.itens.forEach(it => { lis[i].style.setProperty('--i', i); itensPorLi.set(lis[i++], it); }));
    atualizarCarta();
  }

  function htmlItem(it) {
    const seg = it.variantes ? `
      <div class="ag-seg" role="radiogroup" aria-label="Tamanho — ${esc(it.titulo)}">
        ${it.variantes.map(v => `
          <button type="button" class="ag-seg-op" role="radio" aria-checked="false" data-nome="${esc(v.nome)}">
            ${esc(v.rotulo)}<small>${formatarDuracao(servico(v.nome).duracao)}</small>
          </button>`).join('')}
      </div>` : '';
    return `
      <li class="ag-item${it.variantes ? ' ag-item--variantes' : ''}">
        <button type="button" class="ag-item-btn" aria-pressed="false">
          <span class="ag-check" aria-hidden="true"><i class="ti ti-check"></i></span>
          <span class="ag-item-corpo">
            <span class="ag-item-linha">
              <span class="ag-item-nome">${esc(it.titulo || it.nome)}</span>
              <span class="ag-item-pontos" aria-hidden="true"></span>
              <span class="ag-item-preco"></span>
            </span>
            <span class="ag-item-dur"></span>
          </span>
        </button>${seg}
      </li>`;
  }

  function atualizarCarta() {
    itensPorLi.forEach((it, li) => {
      const sel = itemSelecionado(it);
      const ativo = nomeAtivo(it);
      const p = preco(ativo);
      li.classList.toggle('sel', sel);
      $('.ag-item-btn', li).setAttribute('aria-pressed', String(sel));
      $('.ag-item-preco', li).innerHTML = p.valor
        ? `${p.aPartir ? '<small>a partir de</small>' : ''}${reais(p.valor)}`
        : '<span class="ag-gratis">Grátis</span>';
      $('.ag-item-dur', li).textContent = formatarDuracao(servico(ativo).duracao) + (it.variantes ? ` · ${it.variantes.find(v => v.nome === ativo).rotulo.toLowerCase()}` : '');
      $$('.ag-seg-op', li).forEach(b => {
        const marcado = b.dataset.nome === ativo;
        b.setAttribute('aria-checked', String(marcado));
        b.tabIndex = marcado ? 0 : -1;
      });
    });

    $$('.ag-chip').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cat === estado.filtro)));
    $$('.ag-grupo').forEach(g => { g.hidden = estado.filtro !== 'todos' && g.dataset.cat !== estado.filtro; });
    $('#ag-carta').classList.toggle('filtrada', estado.filtro !== 'todos');

    // Sugestão do teste de mechas (gratuito) para quem escolhe mechas
    const dica = $('#ag-dica');
    const temMechas = CATALOGO.some(c => c.itens.some(it => it.id === 'mechas' && itemSelecionado(it)));
    const mostrar = temMechas && servico(TESTE_MECHAS) && !estado.servicos.includes(TESTE_MECHAS);
    if (mostrar && dica.hidden) {
      dica.innerHTML = `
        <i class="ti ti-sparkles" aria-hidden="true"></i>
        <div>
          <p><strong>Primeira vez com mechas?</strong> O teste de mechas é grátis, leva 30 min e mostra se os fios estão prontos. O ideal é fazer antes, em outro dia.</p>
          <button type="button" class="ag-link-btn" data-acao="so-teste">Agendar só o teste agora</button>
        </div>`;
    }
    dica.hidden = !mostrar;
  }

  // ─── Faixa de dias e mês inteiro ─────────────────────────────
  function renderFaixa() {
    const hoje = new Date();
    let html = '';
    for (let i = 0; i < DIAS_NA_FAIXA; i++) {
      const d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + i);
      const iso = obterDataISO(d);
      const aberto = diaAberto(iso);
      const rotulo = `${dataExtenso(iso)}${i === 0 ? ' (hoje)' : ''}${aberto ? '' : ' — fechado'}`;
      html += `
        <button type="button" class="ag-dia${aberto ? '' : ' fechado'}${i === 0 ? ' hoje' : ''}${d.getDate() === 1 ? ' inicio-mes' : ''}"
          data-iso="${iso}" aria-pressed="false" aria-label="${rotulo}" ${aberto ? '' : 'disabled'}>
          <span class="ag-dia-sem">${i === 0 ? 'Hoje' : SEMANA_CURTA[d.getDay()]}</span>
          <span class="ag-dia-num">${d.getDate()}</span>
          <span class="ag-dia-mes">${MESES_CURTOS[d.getMonth()]}</span>
        </button>`;
    }
    const faixa = $('#ag-faixa');
    faixa.innerHTML = html;
    faixa.addEventListener('scroll', atualizarMesDaFaixa, { passive: true });
    atualizarMesDaFaixa();
  }

  function atualizarFaixa(rolar) {
    let alvo = null;
    $$('.ag-dia').forEach(b => {
      const sel = b.dataset.iso === estado.data;
      b.setAttribute('aria-pressed', String(sel));
      b.classList.toggle('sel', sel);
      if (sel) alvo = b;
    });
    if (alvo && rolar) {
      const faixa = $('#ag-faixa');
      const esquerda = alvo.offsetLeft - (faixa.clientWidth - alvo.offsetWidth) / 2;
      faixa.scrollTo({ left: Math.max(0, esquerda), behavior: comportamento() });
    }
    atualizarMesDaFaixa();
  }

  let _mesFrame = null;
  function atualizarMesDaFaixa() {
    if (_mesFrame) return;
    _mesFrame = requestAnimationFrame(() => {
      _mesFrame = null;
      const faixa = $('#ag-faixa');
      const primeiro = $$('.ag-dia', faixa).find(b => b.offsetLeft + b.offsetWidth / 2 >= faixa.scrollLeft) || $('.ag-dia', faixa);
      if (!primeiro) return;
      const d = dataDe(primeiro.dataset.iso);
      $('#ag-mes-atual').textContent = `${cap(MESES[d.getMonth()])} ${d.getFullYear()}`;
      $$('.ag-faixa-nav').forEach(b => {
        b.disabled = b.dataset.faixa === '-1'
          ? faixa.scrollLeft <= 2
          : faixa.scrollLeft + faixa.clientWidth >= faixa.scrollWidth - 2;
      });
    });
  }

  function alternarMes(abrir) {
    const mes = $('#ag-mes');
    const btn = $('#ag-ver-mes');
    abrir = abrir ?? mes.hidden;
    if (abrir) {
      const base = estado.data ? dataDe(estado.data) : new Date();
      estado.calAno = base.getFullYear();
      estado.calMes = base.getMonth();
      renderMes();
    }
    mes.hidden = !abrir;
    btn.setAttribute('aria-expanded', String(abrir));
    $('span', btn).textContent = abrir ? 'Fechar mês' : 'Ver mês inteiro';
    $('i', btn).className = `ti ${abrir ? 'ti-x' : 'ti-calendar-month'}`;
  }

  function renderMes() {
    const hoje = new Date();
    const hISO = hojeISO();
    const primeiroDia = new Date(estado.calAno, estado.calMes, 1).getDay();
    const diasNoMes = new Date(estado.calAno, estado.calMes + 1, 0).getDate();
    const podeVoltar = estado.calAno * 12 + estado.calMes > hoje.getFullYear() * 12 + hoje.getMonth();

    let html = `
      <div class="ag-mes-nav">
        <button type="button" class="ag-icone-btn" data-mes="-1" aria-label="Mês anterior" ${podeVoltar ? '' : 'disabled'}><i class="ti ti-chevron-left" aria-hidden="true"></i></button>
        <span class="ag-mes-titulo" aria-live="polite">${cap(MESES[estado.calMes])} ${estado.calAno}</span>
        <button type="button" class="ag-icone-btn" data-mes="1" aria-label="Próximo mês"><i class="ti ti-chevron-right" aria-hidden="true"></i></button>
      </div>
      <div class="ag-mes-grade">
        ${SEMANA_INICIAL.map((l, i) => `<abbr class="ag-mes-sem" title="${SEMANA_NOME[i]}">${l}</abbr>`).join('')}
        ${'<span></span>'.repeat(primeiroDia)}`;
    for (let d = 1; d <= diasNoMes; d++) {
      const iso = `${estado.calAno}-${String(estado.calMes + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const ok = iso >= hISO && diaAberto(iso);
      const cls = ['ag-mes-dia'];
      if (iso === hISO) cls.push('hoje');
      if (iso === estado.data) cls.push('sel');
      html += `<button type="button" class="${cls.join(' ')}" data-iso="${iso}" aria-pressed="${iso === estado.data}" aria-label="${dataExtenso(iso)}${ok ? '' : ' — indisponível'}" ${ok ? '' : 'disabled'}>${d}</button>`;
    }
    html += '</div>';
    $('#ag-mes').innerHTML = html;
  }

  // ─── Horários ────────────────────────────────────────────────
  async function carregarHorarios() {
    const token = ++tokenDisp;
    estado.horario = null;
    estado.proximo = null;
    estado.buscandoProximo = false;
    estado.erroDisp = false;
    if (!estado.data || !estado.servicos.length) {
      estado.disp = null;
      estado.carregando = false;
      renderHorarios();
      return;
    }
    estado.carregando = true;
    renderHorarios();
    try {
      const r = await buscarDisponibilidade(estado.data, estado.servicos.join(' + '));
      if (token !== tokenDisp) return;
      estado.disp = r;
    } catch (err) {
      if (token !== tokenDisp) return;
      console.error('Erro ao buscar horários:', err);
      estado.disp = null;
      estado.erroDisp = true;
    }
    estado.carregando = false;
    renderHorarios();
    atualizarTudo();
    if (estado.disp && (estado.disp.tipo === 'lotado' || estado.disp.tipo === 'bloqueado')) procurarProximoDia(token);
  }

  async function procurarProximoDia(token) {
    estado.buscandoProximo = true;
    renderHorarios();
    const servicoNome = estado.servicos.join(' + ');
    const base = dataDe(estado.data);
    for (let i = 1; i <= BUSCA_PROXIMO_DIAS; i++) {
      const d = new Date(base); d.setDate(base.getDate() + i);
      const iso = obterDataISO(d);
      if (!diaAberto(iso)) continue;
      try {
        const r = await buscarDisponibilidade(iso, servicoNome);
        if (token !== tokenDisp) return;
        if (r.tipo === 'ok') { estado.proximo = { iso, primeiro: r.horarios[0] }; break; }
      } catch (e) { break; }
    }
    if (token !== tokenDisp) return;
    estado.buscandoProximo = false;
    renderHorarios();
  }

  function htmlVazio(icone, titulo, extra = '') {
    return `
      <div class="ag-vazio">
        <span class="ag-vazio-icone" aria-hidden="true"><i class="ti ${icone}"></i></span>
        <p class="ag-vazio-titulo">${titulo}</p>
        ${extra}
      </div>`;
  }

  function renderHorarios() {
    const el = $('#ag-horarios');
    el.removeAttribute('aria-busy');
    const t = totais();

    if (!estado.servicos.length || !estado.data) {
      el.innerHTML = htmlVazio('ti-clock-hour-4', !estado.servicos.length
        ? 'Escolha os serviços e o dia para ver os horários livres.'
        : 'Escolha o dia para ver os horários livres.');
      return;
    }
    if (estado.carregando) {
      el.setAttribute('aria-busy', 'true');
      el.innerHTML = `
        <p class="ag-horarios-info">Procurando horários livres…</p>
        <div class="ag-esqueleto" aria-hidden="true">${'<span></span>'.repeat(8)}</div>`;
      return;
    }
    if (estado.erroDisp) {
      el.innerHTML = htmlVazio('ti-wifi-off', 'Não conseguimos carregar os horários agora.',
        '<button type="button" class="ag-btn-sec" data-acao="recarregar"><i class="ti ti-refresh" aria-hidden="true"></i>Tentar de novo</button>');
      return;
    }
    const d = estado.disp;
    if (!d) { el.innerHTML = ''; return; }

    if (d.tipo === 'longo') {
      el.innerHTML = htmlVazio('ti-hourglass-high',
        `A combinação escolhida soma ${formatarDuracao(t.dur)} e não cabe em um dia de atendimento.`,
        '<button type="button" class="ag-btn-sec" data-ir="0">Rever serviços</button>');
      return;
    }
    if (d.tipo !== 'ok') {
      const titulo = d.tipo === 'bloqueado'
        ? `Não teremos atendimento em ${dataCurta(estado.data).toLowerCase()}.`
        : `${dataCurta(estado.data)} não tem horário livre para ${formatarDuracao(t.dur)} de serviço.`;
      let extra;
      if (estado.buscandoProximo) extra = '<p class="ag-vazio-busca"><span class="ag-girando" aria-hidden="true"></span>Procurando o próximo dia livre…</p>';
      else if (estado.proximo) extra = `<button type="button" class="ag-btn-sec" data-acao="ir-proximo">Ver ${dataCurta(estado.proximo.iso).toLowerCase()} · a partir das ${estado.proximo.primeiro}<i class="ti ti-arrow-right" aria-hidden="true"></i></button>`;
      else extra = '<p class="ag-vazio-busca">Não achamos vaga nas próximas semanas para essa combinação. Tente outro dia no mês inteiro ou menos serviços.</p>';
      el.innerHTML = htmlVazio('ti-calendar-off', titulo, extra);
      return;
    }

    const turnos = [['Manhã', 0, 720, 'ti-sun-low'], ['Tarde', 720, 1080, 'ti-sun'], ['Noite', 1080, 1440, 'ti-moon']];
    let n = 0;
    el.innerHTML = `
      <p class="ag-horarios-info">${d.horarios.length} ${d.horarios.length > 1 ? 'horários livres' : 'horário livre'} em ${dataCurta(estado.data).toLowerCase()} para ${formatarDuracao(t.dur)} de serviço</p>
      ${turnos.map(([nome, a, b, icone]) => {
        const hs = d.horarios.filter(h => { const m = horaParaMinutos(h); return m >= a && m < b; });
        if (!hs.length) return '';
        return `
          <div class="ag-turno" role="group" aria-label="${nome}">
            <h4 class="ag-turno-titulo"><i class="ti ${icone}" aria-hidden="true"></i>${nome}</h4>
            <div class="ag-horas">
              ${hs.map(h => `<button type="button" class="ag-hora${h === estado.horario ? ' sel' : ''}" data-hora="${h}" aria-pressed="${h === estado.horario}" style="--i:${n++}">${h}</button>`).join('')}
            </div>
          </div>`;
      }).join('')}`;
  }

  // ─── Resumo (lateral, revisão e bottom sheet) ────────────────
  function htmlResumo(contexto) {
    const t = totais();
    const editar = (etapa, alvo) => contexto === 'sheet' ? ''
      : `<button type="button" class="ag-editar" data-ir="${etapa}" aria-label="Editar ${alvo}">Editar</button>`;

    const servicosHTML = estado.servicos.length ? `
      <ul class="ag-rs-lista" role="list">
        ${estado.servicos.map(n => {
          const ex = exibicao(n);
          const nomeLeitura = ex.titulo + (ex.detalhe ? ` (${ex.detalhe})` : '');
          return `
            <li class="ag-rs-item">
              <div class="ag-rs-texto">
                <span class="ag-rs-nome">${esc(ex.titulo)}${ex.detalhe ? ` <em>· ${esc(ex.detalhe.toLowerCase())}</em>` : ''}</span>
                <span class="ag-rs-meta">${formatarDuracao(servico(n).duracao)} · ${textoPreco(preco(n))}</span>
              </div>
              <button type="button" class="ag-remover" data-remover="${esc(n)}" aria-label="Remover ${esc(nomeLeitura)}"><i class="ti ti-x" aria-hidden="true"></i></button>
            </li>`;
        }).join('')}
      </ul>` : '<p class="ag-rs-vazio">Nenhum serviço escolhido ainda.</p>';

    const fim = horaFim();
    return `
      <div class="ag-rs-bloco">
        <div class="ag-rs-cab"><span class="ag-rs-rotulo">Serviços</span>${editar(0, 'serviços')}</div>
        ${servicosHTML}
      </div>
      <div class="ag-rs-bloco">
        <div class="ag-rs-cab"><span class="ag-rs-rotulo">Dia</span>${editar(1, 'dia')}</div>
        <p class="ag-rs-valor${estado.data ? '' : ' vazio'}">${estado.data ? dataExtenso(estado.data) : 'A escolher'}</p>
      </div>
      <div class="ag-rs-bloco">
        <div class="ag-rs-cab"><span class="ag-rs-rotulo">Horário</span>${editar(2, 'horário')}</div>
        ${estado.horario
          ? `<p class="ag-rs-valor">${estado.horario} – ${fim}</p><p class="ag-rs-nota"><i class="ti ti-clock" aria-hidden="true"></i>Termina por volta de ${horaFalada(fim)}</p>`
          : '<p class="ag-rs-valor vazio">A escolher</p>'}
      </div>
      ${estado.servicos.length ? `
        <div class="ag-rs-totais">
          <div class="ag-rs-total"><span>Duração total</span><strong>${formatarDuracao(t.dur)}</strong></div>
          <div class="ag-rs-total ag-rs-total--valor"><span>Valor estimado</span><strong>${textoPreco(t)}</strong></div>
          ${t.aPartir ? '<p class="ag-rs-obs">O valor final é combinado no salão, conforme comprimento e técnica.</p>' : ''}
        </div>` : ''}`;
  }

  // Motivo pelo qual ainda não dá para seguir (null = pode seguir)
  function motivo(ate) {
    if (!estado.servicos.length) return 'Escolha pelo menos um serviço';
    if (ate >= 1 && !estado.data) return 'Escolha o dia';
    if (ate >= 2 && !estado.horario) return 'Escolha um horário';
    return null;
  }

  function atualizarTudo() {
    sincronizarCampos();
    const t = totais();
    const n = estado.servicos.length;

    $('#ag-resumo-lateral').innerHTML = htmlResumo('lateral');
    $('#ag-revisao').innerHTML = htmlResumo('revisao');
    if (!$('#ag-sheet').hidden) $('#ag-resumo-sheet').innerHTML = htmlResumo('sheet');

    // Botão da lateral (computador)
    const falta = motivo(3);
    const btn = $('#btn-agendar');
    btn.disabled = !!falta || estado.enviando;
    btn.classList.toggle('pronto', !falta);
    btn.classList.toggle('enviando', estado.enviando);
    btn.innerHTML = estado.enviando
      ? '<span class="ag-girando" aria-hidden="true"></span>Confirmando…'
      : '<i class="ti ti-calendar-check" aria-hidden="true"></i>Confirmar agendamento';
    $('#ag-motivo-lateral').textContent = falta ? falta : 'Tudo certo. Você recebe a confirmação na hora.';
    $('#ag-motivo-lateral').classList.toggle('ok', !falta);

    // Barra do rodapé (celular)
    const naRevisao = estado.etapa === 3;
    const faltaEtapa = motivo(estado.etapa);
    $('#ag-barra-linha1').textContent = n
      ? `${n} ${n > 1 ? 'serviços' : 'serviço'} · ${formatarDuracao(t.dur)}`
      : 'Nenhum serviço escolhido';
    $('#ag-barra-linha2').textContent = faltaEtapa
      || (estado.horario ? `${dataCurta(estado.data)}, ${estado.horario} – ${horaFim()}`
        : cap(textoPreco(t)) + (estado.data ? ` · ${dataCurta(estado.data)}` : ''));
    $('#ag-barra-linha2').classList.toggle('falta', !!faltaEtapa);
    $('#ag-barra-info').disabled = !n;
    $('#ag-barra-info').setAttribute('aria-label', n ? 'Ver detalhes do agendamento' : 'Nenhum serviço escolhido');
    const acao = $('#ag-barra-acao');
    acao.disabled = !!faltaEtapa || estado.enviando;
    acao.classList.toggle('confirmar', naRevisao);
    acao.innerHTML = estado.enviando
      ? '<span class="ag-girando" aria-hidden="true"></span>Confirmando…'
      : naRevisao ? 'Confirmar' : 'Continuar<i class="ti ti-arrow-right" aria-hidden="true"></i>';

    atualizarProgresso();
  }

  function atualizarProgresso() {
    const i = estado.etapa;
    $('#ag-progresso-texto').textContent = `Etapa ${i + 1} de ${ETAPAS.length} · ${ETAPAS[i].nome}`;
    $$('.ag-progresso-barras i').forEach((b, k) => { b.classList.toggle('feita', k < i); b.classList.toggle('atual', k === i); });
    $('#ag-voltar').hidden = i === 0;
  }

  // ─── Navegação entre etapas ──────────────────────────────────
  function irParaEtapa(i, { focar = true, rolar = true } = {}) {
    i = Math.max(0, Math.min(ETAPAS.length - 1, i));
    const form = $('#form-agendamento');

    if (mqDesktop.matches) {
      // Tudo numa página: só rola até a parte certa
      const alvo = i === 3 ? $('#ag-etapa-lateral') : $(`#ag-etapa-${ETAPAS[i].id}`);
      if (rolar) alvo.scrollIntoView({ behavior: comportamento(), block: 'start' });
      if (focar) $('.ag-etapa-titulo, .ag-lateral-titulo', alvo)?.focus({ preventScroll: true });
      return;
    }

    estado.etapa = i;
    form.dataset.etapa = ETAPAS[i].id;
    if (i === 1) atualizarFaixa(true);
    atualizarTudo();
    if (rolar) {
      // Mantém o progresso logo abaixo do cabeçalho fixo
      const cab = document.querySelector('.site-header');
      const limite = (cab ? cab.getBoundingClientRect().bottom : 0) + 12;
      const topo = form.getBoundingClientRect().top;
      if (topo < limite || topo > window.innerHeight * 0.4) {
        window.scrollTo({ top: window.scrollY + topo - limite, behavior: comportamento() });
      }
    }
    if (focar) $(`#ag-t-${ETAPAS[i].id}`).focus({ preventScroll: true });
  }

  function avancar() {
    if (estado.enviando) return;
    if (estado.etapa === 3) return confirmar();
    if (motivo(estado.etapa)) return;
    irParaEtapa(estado.etapa + 1);
  }

  // ─── Bottom sheet ────────────────────────────────────────────
  function abrirSheet() {
    if (!estado.servicos.length) return;
    focoAntesDoSheet = document.activeElement;
    const s = $('#ag-sheet');
    $('#ag-resumo-sheet').innerHTML = htmlResumo('sheet');
    s.hidden = false;
    document.body.classList.add('ag-travado');
    requestAnimationFrame(() => requestAnimationFrame(() => s.classList.add('aberto')));
    $('#ag-sheet-fechar').focus();
  }

  function fecharSheet() {
    const s = $('#ag-sheet');
    if (s.hidden) return;
    s.classList.remove('aberto');
    document.body.classList.remove('ag-travado');
    setTimeout(() => { s.hidden = true; }, mqReduz.matches ? 0 : 230);
    if (focoAntesDoSheet && document.contains(focoAntesDoSheet)) focoAntesDoSheet.focus();
  }

  // ─── Confirmação ─────────────────────────────────────────────
  function mostrarAlerta(msg) {
    const a = $('#ag-alerta');
    a.innerHTML = `<i class="ti ti-alert-circle" aria-hidden="true"></i><span>${esc(msg)}</span>`;
    a.hidden = false;
    a.scrollIntoView({ behavior: comportamento(), block: 'center' });
  }
  function esconderAlerta() { $('#ag-alerta').hidden = true; }

  async function confirmar() {
    if (estado.enviando || motivo(3)) return;
    estado.enviando = true;
    esconderAlerta();
    atualizarTudo();

    const r = await criarAgendamento({
      servicoNome: estado.servicos.join(' + '),
      data: estado.data,
      horario: estado.horario,
    });

    estado.enviando = false;
    if (r.ok) { mostrarSucesso(r.nome); return; }
    if (r.erro === 'sessao' || r.erro === 'andamento') { atualizarTudo(); return; }

    if (r.erro === 'passado') {
      estado.data = null;
      estado.horario = null;
      atualizarFaixa(false);
      renderHorarios();
      atualizarTudo();
      irParaEtapa(1, { focar: false });
      mostrarAlerta('Essa data já passou. Escolha outro dia, por favor.');
    } else if (r.erro === 'conflito') {
      await carregarHorarios();
      atualizarTudo();
      irParaEtapa(2, { focar: false });
      mostrarAlerta('Esse horário acabou de ser reservado por outra pessoa. Escolha outro, por favor.');
    } else {
      atualizarTudo();
      mostrarAlerta('Não conseguimos confirmar agora. Verifique sua internet e tente de novo — nada foi reservado.');
    }
  }

  function mostrarSucesso(nome) {
    estado.sucesso = true;
    const fim = horaFim();
    const primeiroNome = (nome || '').split(' ')[0];
    const t = totais();
    const wrap = $('#confirmacao .confirmacao-wrap');
    wrap.innerHTML = `
      <div class="ag-sucesso">
        <span class="ag-sucesso-icone" aria-hidden="true"><i class="ti ti-check"></i></span>
        <p class="ag-sucesso-pre">${primeiroNome ? `Tudo certo, ${esc(primeiroNome)}!` : 'Tudo certo!'}</p>
        <h3 class="ag-sucesso-titulo confirmacao-titulo" tabindex="-1">Horário confirmado</h3>
        <p class="ag-sucesso-quando">${dataExtenso(estado.data)}<br><strong>${estado.horario} – ${fim}</strong></p>
        <ul class="ag-sucesso-servicos" role="list">
          ${estado.servicos.map(n => { const ex = exibicao(n); return `<li>${esc(ex.titulo)}${ex.detalhe ? ` · ${esc(ex.detalhe.toLowerCase())}` : ''}</li>`; }).join('')}
        </ul>
        <p class="ag-sucesso-valor">${formatarDuracao(t.dur)} · ${textoPreco(t)}</p>
        <p class="ag-sucesso-nota">Para remarcar ou cancelar, é só abrir <a href="meus-agendamentos.html">Meus Agendamentos</a>.</p>
        <div class="ag-sucesso-acoes">
          <a href="meus-agendamentos.html" class="btn-primario">Ver meus agendamentos</a>
          <button type="button" class="btn-secundario" data-acao="novo">Agendar outro horário</button>
        </div>
      </div>`;
    $('#secao-form').classList.add('hidden');
    $('#confirmacao').classList.remove('hidden');
    atualizarBarraVisivel();
    $('#confirmacao').scrollIntoView({ behavior: comportamento(), block: 'start' });
    $('.ag-sucesso-titulo', wrap).focus({ preventScroll: true });
  }

  function novoAgendamento() {
    estado.sucesso = false;
    estado.servicos = [];
    estado.data = null;
    estado.horario = null;
    estado.disp = null;
    estado.filtro = 'todos';
    tokenDisp++;
    $('#confirmacao').classList.add('hidden');
    $('#secao-form').classList.remove('hidden');
    atualizarCarta();
    atualizarFaixa(false);
    $('#ag-faixa').scrollLeft = 0;
    alternarMes(false);
    renderHorarios();
    esconderAlerta();
    estado.etapa = 0;
    irParaEtapa(0, { focar: true, rolar: false });
    atualizarTudo();
    $('#agendar').scrollIntoView({ behavior: comportamento(), block: 'start' });
    atualizarBarraVisivel();
  }

  // ─── Barra do rodapé só aparece com a seção na tela ──────────
  function atualizarBarraVisivel() {
    const mostrar = secaoVisivel && !estado.sucesso && !$('#secao-form').classList.contains('hidden');
    $('#ag-barra').classList.toggle('visivel', mostrar);
  }

  // ─── Eventos ─────────────────────────────────────────────────
  function ligarEventos() {
    const form = $('#form-agendamento');
    form.addEventListener('submit', e => e.preventDefault());

    form.addEventListener('click', e => {
      const alvo = e.target.closest('button');
      if (!alvo || alvo.disabled) return;

      if (alvo.matches('.ag-chip')) {
        estado.filtro = alvo.dataset.cat;
        atualizarCarta();
        return;
      }
      if (alvo.matches('.ag-item-btn')) return alternarItem(itensPorLi.get(alvo.closest('.ag-item')));
      if (alvo.matches('.ag-seg-op')) return escolherVariante(itensPorLi.get(alvo.closest('.ag-item')), alvo.dataset.nome);
      if (alvo.matches('.ag-dia')) return selecionarData(alvo.dataset.iso);
      if (alvo.matches('.ag-mes-dia')) { selecionarData(alvo.dataset.iso); alternarMes(false); return; }
      if (alvo.matches('#ag-ver-mes')) return alternarMes();
      if (alvo.dataset.mes) {
        estado.calMes += Number(alvo.dataset.mes);
        if (estado.calMes < 0)  { estado.calMes = 11; estado.calAno--; }
        if (estado.calMes > 11) { estado.calMes = 0;  estado.calAno++; }
        renderMes();
        return;
      }
      if (alvo.dataset.faixa) {
        const faixa = $('#ag-faixa');
        faixa.scrollBy({ left: Number(alvo.dataset.faixa) * faixa.clientWidth * 0.8, behavior: comportamento() });
        return;
      }
      if (alvo.matches('.ag-hora')) return selecionarHorario(alvo.dataset.hora);
      if (alvo.matches('#ag-voltar')) return irParaEtapa(estado.etapa - 1);
      if (alvo.matches('#ag-barra-acao')) return avancar();
      if (alvo.matches('#ag-barra-info')) return abrirSheet();
      if (alvo.matches('#btn-agendar')) return confirmar();
      tratarAcaoComum(alvo);
    });

    // Setas no seletor de variação (padrão de radiogroup)
    form.addEventListener('keydown', e => {
      const op = e.target.closest('.ag-seg-op');
      if (!op || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      e.preventDefault();
      const ops = $$('.ag-seg-op', op.parentElement);
      const dir = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
      const prox = ops[(ops.indexOf(op) + dir + ops.length) % ops.length];
      escolherVariante(itensPorLi.get(op.closest('.ag-item')), prox.dataset.nome);
      prox.focus();
    });

    // Bottom sheet
    const sheet = $('#ag-sheet');
    sheet.addEventListener('click', e => {
      if (e.target.closest('[data-fechar-sheet]')) return fecharSheet();
      const alvo = e.target.closest('button');
      if (alvo) tratarAcaoComum(alvo);
    });
    document.addEventListener('keydown', e => {
      if (sheet.hidden) return;
      if (e.key === 'Escape') { e.preventDefault(); fecharSheet(); return; }
      if (e.key === 'Tab') { // mantém o foco dentro do sheet
        const focaveis = $$('button:not([disabled]), a[href]', sheet);
        if (!focaveis.length) return;
        const primeiro = focaveis[0], ultimo = focaveis[focaveis.length - 1];
        if (e.shiftKey && document.activeElement === primeiro) { e.preventDefault(); ultimo.focus(); }
        else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro.focus(); }
      }
    });

    // Tela de sucesso
    $('#confirmacao').addEventListener('click', e => {
      if (e.target.closest('[data-acao="novo"]')) novoAgendamento();
    });

    // Barra do rodapé: só com a seção visível
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(entradas => {
        secaoVisivel = entradas[0].isIntersecting;
        atualizarBarraVisivel();
      }, { rootMargin: '-35% 0px -10% 0px' }).observe($('#agendar'));
    } else {
      secaoVisivel = true;
    }
    // O formulário aparece depois do login (verificarAuth em app.js)
    new MutationObserver(atualizarBarraVisivel).observe($('#secao-form'), { attributes: true, attributeFilter: ['class'] });

    // Troca entre celular e computador
    mqDesktop.addEventListener('change', () => {
      fecharSheet();
      if (!mqDesktop.matches) irParaEtapa(estado.etapa, { focar: false, rolar: false });
      atualizarTudo();
    });
  }

  // Ações que aparecem em mais de um lugar (resumo, revisão, sheet, estados vazios)
  function tratarAcaoComum(alvo) {
    if (alvo.dataset.remover) {
      definirServicos(estado.servicos.filter(n => n !== alvo.dataset.remover));
      if (!estado.servicos.length) {
        fecharSheet();
        if (!mqDesktop.matches) irParaEtapa(0);
      } else if (!$('#ag-sheet').hidden) {
        $('#ag-sheet-fechar').focus();
      }
      return;
    }
    if (alvo.dataset.ir !== undefined) { fecharSheet(); irParaEtapa(Number(alvo.dataset.ir)); return; }
    switch (alvo.dataset.acao) {
      case 'so-teste':   definirServicos([TESTE_MECHAS]); break;
      case 'recarregar': carregarHorarios(); break;
      case 'ir-proximo': if (estado.proximo) selecionarData(estado.proximo.iso); break;
    }
  }

  // ─── API pública ─────────────────────────────────────────────
  function iniciar() {
    if (!$('#form-agendamento')) return;
    CATALOGO = montarCatalogo();
    const hoje = new Date();
    estado.calAno = hoje.getFullYear();
    estado.calMes = hoje.getMonth();
    renderCarta();
    renderFaixa();
    renderHorarios();
    ligarEventos();
    irParaEtapa(0, { focar: false, rolar: false });
    atualizarTudo();
  }

  // Vindo do modal de um serviço: deixa só ele escolhido
  function escolherApenas(nome) {
    if (!servico(nome)) return;
    const ex = exibicao(nome);
    if (ex.item) estado.variante[ex.item.id] = nome;
    estado.filtro = 'todos';
    definirServicos([nome]);
    if (!mqDesktop.matches) irParaEtapa(0, { focar: false, rolar: false });
  }

  window.Agenda = { iniciar, escolherApenas };
})();
