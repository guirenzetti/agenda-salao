// ============================================================
// servicos.js — Seção "Serviços" (vitrine)
// Computador: lista por categoria + cartão de destaque fixo ao lado.
// Celular: a mesma lista vira acordeão (detalhes abrem no lugar).
// Dados em SERVICOS (app.js); apresentação em catalogo.js.
// "Agendar este serviço" usa selecionarServicoEAgendar (app.js).
// ============================================================
(function () {
  'use strict';

  const { servico, opcoes, chave, preco, textoPreco } = window.Catalogo;
  const TESTE_MECHAS = 'Teste de Mechas';
  const mqDesktop = window.matchMedia('(min-width: 960px)');
  const mqReduz   = window.matchMedia('(prefers-reduced-motion: reduce)');
  const $  = (sel, raiz = document) => raiz.querySelector(sel);
  const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];
  const esc = s => escaparHTML(s);

  const estado = {
    filtro: 'todos',
    destaque: null,   // computador: chave do item em destaque
    aberto: null,     // celular: chave do item aberto (ou null)
    variante: {},     // id do item → nome da variação escolhida
  };
  let CATALOGO = [];
  const itens = new Map();  // chave → { it, cat }

  // ─── Ajudantes ───────────────────────────────────────────────
  const idSeguro = k => 'sv-' + k.normalize('NFD').replace(/[^\w]+/g, '-').toLowerCase();

  function nomeAtivo(it) {
    if (!it.variantes) return it.nome;
    return (it.variantes.find(v => v.nome === estado.variante[it.id]) || it.variantes[0]).nome;
  }

  function primeiraFrase(texto) {
    const m = String(texto || '').match(/^.+?[.!?](\s|$)/);
    return (m ? m[0] : texto).trim();
  }

  // Duração e preço do item (para variações: faixa "3h30min a 5h30min" e o menor preço)
  function resumoItem(it) {
    const ops = opcoes(it).map(o => servico(o.nome));
    const durs = ops.map(s => s.duracao).sort((a, b) => a - b);
    const dur = durs[0] === durs[durs.length - 1]
      ? formatarDuracao(durs[0])
      : `${formatarDuracao(durs[0])} a ${formatarDuracao(durs[durs.length - 1])}`;
    const precos = opcoes(it).map(o => preco(o.nome)).sort((a, b) => a.valor - b.valor);
    const p = { ...precos[0], aPartir: precos[0].aPartir || precos.length > 1 };
    return { dur, preco: textoPreco(p) };
  }

  function horaFalada(hhmm) {
    const [h, m] = hhmm.split(':');
    return `${parseInt(h, 10)}h${m !== '00' ? m : ''}`;
  }

  // ─── Lista ───────────────────────────────────────────────────
  function renderLista() {
    $('#sv-chips').innerHTML = [{ id: 'todos', nome: 'Todos' }, ...CATALOGO].map(c =>
      `<button type="button" class="sv-chip" data-cat="${c.id}" aria-pressed="false">${esc(c.nome)}</button>`
    ).join('');

    let n = 0;
    $('#sv-lista').innerHTML = CATALOGO.map(c => `
      <div class="sv-grupo" data-cat="${c.id}">
        <div class="sv-grupo-cab">
          <h3 class="sv-grupo-titulo">
            <span class="sv-grupo-nome">${esc(c.nome)}</span>
            <span class="sv-grupo-linha" aria-hidden="true"></span>
            <span class="sv-grupo-qtd">${c.itens.length} ${c.itens.length > 1 ? 'serviços' : 'serviço'}</span>
          </h3>
          ${c.frase ? `<p class="sv-grupo-frase">${esc(c.frase)}</p>` : ''}
        </div>
        <ul class="sv-itens" role="list">
          ${c.itens.map(it => {
            const k = chave(it);
            const id = idSeguro(k);
            const r = resumoItem(it);
            const s = servico(opcoes(it)[0].nome);
            return `
              <li class="sv-item" data-chave="${esc(k)}" style="--i:${n++}">
                <button type="button" class="sv-item-btn" id="${id}-btn" aria-controls="${id}-painel">
                  <span class="sv-item-texto">
                    <span class="sv-item-nome">${esc(it.titulo || it.nome)}</span>
                    <span class="sv-item-resumo">${esc(primeiraFrase(s.descricao))}</span>
                    <span class="sv-item-meta">
                      <span><i class="ti ti-clock" aria-hidden="true"></i>${r.dur}</span>
                      <span class="sv-item-preco">${r.preco}</span>
                    </span>
                  </span>
                  <span class="sv-item-icone" aria-hidden="true"><i class="ti ti-chevron-down"></i></span>
                </button>
                <div class="sv-painel" id="${id}-painel" role="region" aria-labelledby="${id}-btn">
                  <div class="sv-painel-dentro"></div>
                </div>
              </li>`;
          }).join('')}
        </ul>
      </div>`).join('');

    itens.clear();
    CATALOGO.forEach(c => c.itens.forEach(it => itens.set(chave(it), { it, cat: c })));
  }

  // Detalhes de um item (usado no destaque e dentro do acordeão)
  function htmlDetalhe(k, contexto) {
    const { it, cat } = itens.get(k);
    const nome = nomeAtivo(it);
    const s = servico(nome);
    const fatos = [
      ['Duração', formatarDuracao(s.duracao), 'ti-clock'],
      ['Valor', textoPreco(preco(nome)), 'ti-tag'],
    ];
    if (s.horarioLimite) fatos.push(['Início', `até as ${horaFalada(s.horarioLimite)}`, 'ti-sunrise']);

    const seg = it.variantes ? `
      <div class="sv-seg" role="radiogroup" aria-label="Tamanho — ${esc(it.titulo)}">
        ${it.variantes.map(v => {
          const marcado = v.nome === nome;
          return `<button type="button" class="sv-seg-op" role="radio" aria-checked="${marcado}" tabindex="${marcado ? 0 : -1}" data-item="${esc(k)}" data-nome="${esc(v.nome)}">${esc(v.rotulo)}</button>`;
        }).join('')}
      </div>` : '';

    const temTeste = servico(TESTE_MECHAS) && itens.has(TESTE_MECHAS);
    const extra = it.id === 'mechas' && temTeste
      ? `<button type="button" class="sv-det-link" data-ver="${esc(TESTE_MECHAS)}"><i class="ti ti-sparkles" aria-hidden="true"></i>Primeira vez? Conheça o teste de mechas grátis</button>`
      : nome === TESTE_MECHAS
        ? '<p class="sv-det-nota"><i class="ti ti-info-circle" aria-hidden="true"></i>Indicado antes de mechas e coloração: mostra se os fios estão prontos para a química.</p>'
        : '';

    return `
      <div class="sv-det sv-det--${contexto}">
        ${contexto === 'destaque' ? `
          <p class="sv-det-cat">${esc(cat.nome)}</p>
          <h3 class="sv-det-nome">${esc(it.titulo || it.nome)}</h3>` : ''}
        ${seg}
        <dl class="sv-det-fatos">
          ${fatos.map(([rot, val, ic]) => `
            <div class="sv-fato">
              <dt><i class="ti ${ic}" aria-hidden="true"></i>${rot}</dt>
              <dd>${val}</dd>
            </div>`).join('')}
        </dl>
        <p class="sv-det-desc">${esc(s.descricao)}</p>
        ${extra}
        <button type="button" class="sv-det-cta" data-agendar="${esc(nome)}">
          Agendar ${it.variantes ? 'este tamanho' : 'este serviço'}<i class="ti ti-arrow-right" aria-hidden="true"></i>
        </button>
      </div>`;
  }

  // ─── Estado → tela ───────────────────────────────────────────
  function visivel(k) {
    const { cat } = itens.get(k);
    return estado.filtro === 'todos' || cat.id === estado.filtro;
  }
  const primeiroVisivel = () => [...itens.keys()].find(visivel);

  function atualizar({ animarDestaque = false } = {}) {
    const desktop = mqDesktop.matches;

    $$('.sv-chip').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cat === estado.filtro)));
    $$('.sv-grupo').forEach(g => { g.hidden = estado.filtro !== 'todos' && g.dataset.cat !== estado.filtro; });
    $('#sv-lista').classList.toggle('filtrada', estado.filtro !== 'todos');

    if (!estado.destaque || !visivel(estado.destaque)) estado.destaque = primeiroVisivel();
    if (estado.aberto && !visivel(estado.aberto)) estado.aberto = null;

    $$('.sv-item').forEach(li => {
      const k = li.dataset.chave;
      const btn = $('.sv-item-btn', li);
      const painel = $('.sv-painel', li);
      if (desktop) {
        const ativo = k === estado.destaque;
        li.classList.toggle('ativo', ativo);
        li.classList.remove('aberto');
        btn.removeAttribute('aria-expanded');
        btn.setAttribute('aria-pressed', String(ativo));
        btn.setAttribute('aria-controls', 'sv-destaque');
        painel.setAttribute('inert', '');
      } else {
        const aberto = k === estado.aberto;
        li.classList.toggle('aberto', aberto);
        li.classList.remove('ativo');
        btn.removeAttribute('aria-pressed');
        btn.setAttribute('aria-expanded', String(aberto));
        btn.setAttribute('aria-controls', painel.id);
        const dentro = $('.sv-painel-dentro', painel);
        if (aberto) { dentro.innerHTML = htmlDetalhe(k, 'painel'); painel.removeAttribute('inert'); }
        else painel.setAttribute('inert', '');
      }
    });

    if (desktop && estado.destaque) {
      const el = $('#sv-destaque');
      el.innerHTML = `<span class="sv-destaque-marca" aria-hidden="true">✦</span>${htmlDetalhe(estado.destaque, 'destaque')}`;
      if (animarDestaque && !mqReduz.matches) {
        el.classList.remove('trocando');
        void el.offsetWidth;
        el.classList.add('trocando');
      }
    }
  }

  function escolher(k) {
    if (mqDesktop.matches) {
      if (estado.destaque === k) return;
      estado.destaque = k;
      atualizar({ animarDestaque: true });
      // Se o destaque estiver fora da tela (lista longa), traz para perto
      const r = $('#sv-destaque').getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) $('#sv-destaque').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }
    estado.aberto = estado.aberto === k ? null : k;
    atualizar();
    if (estado.aberto) {
      const li = $(`.sv-item[data-chave="${CSS.escape(k)}"]`);
      const cab = document.querySelector('.site-header');
      const limite = (cab ? cab.getBoundingClientRect().bottom : 0) + 8;
      const topo = li.getBoundingClientRect().top;
      if (topo < limite) window.scrollTo({ top: window.scrollY + topo - limite, behavior: mqReduz.matches ? 'auto' : 'smooth' });
    }
  }

  function trocarVariante(k, nome, focar) {
    const { it } = itens.get(k);
    estado.variante[it.id] = nome;
    atualizar();
    if (focar) {
      const raiz = mqDesktop.matches ? $('#sv-destaque') : $(`.sv-item[data-chave="${CSS.escape(k)}"]`);
      $(`.sv-seg-op[data-nome="${CSS.escape(nome)}"]`, raiz)?.focus();
    }
  }

  // ─── Eventos ─────────────────────────────────────────────────
  function ligarEventos() {
    const secao = $('#servicos');

    secao.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.matches('.sv-chip')) { estado.filtro = b.dataset.cat; atualizar({ animarDestaque: true }); return; }
      if (b.matches('.sv-item-btn')) return escolher(b.closest('.sv-item').dataset.chave);
      if (b.matches('.sv-seg-op')) return trocarVariante(b.dataset.item, b.dataset.nome, false);
      if (b.dataset.ver) {
        estado.filtro = itens.get(b.dataset.ver).cat.id === estado.filtro ? estado.filtro : 'todos';
        if (mqDesktop.matches) { estado.destaque = b.dataset.ver; atualizar({ animarDestaque: true }); }
        else { estado.aberto = null; escolher(b.dataset.ver); }
        return;
      }
      if (b.dataset.agendar && typeof selecionarServicoEAgendar === 'function') selecionarServicoEAgendar(b.dataset.agendar);
    });

    // Setas no seletor de tamanho (padrão de radiogroup)
    secao.addEventListener('keydown', e => {
      const op = e.target.closest('.sv-seg-op');
      if (!op || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      e.preventDefault();
      const ops = $$('.sv-seg-op', op.parentElement);
      const dir = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
      const prox = ops[(ops.indexOf(op) + dir + ops.length) % ops.length];
      trocarVariante(prox.dataset.item, prox.dataset.nome, true);
    });

    mqDesktop.addEventListener('change', () => atualizar());
  }

  // ─── Início ──────────────────────────────────────────────────
  function iniciar() {
    if (!$('#sv-lista')) return;
    CATALOGO = window.Catalogo.montar();

    const durs = SERVICOS.map(s => s.duracao);
    $('#sv-numeros').innerHTML = [
      `<span><strong>${SERVICOS.length}</strong> serviços</span>`,
      `<span>de <strong>${formatarDuracao(Math.min(...durs))}</strong> a <strong>${formatarDuracao(Math.max(...durs))}</strong></span>`,
      '<span>terça a sábado</span>',
    ].join('<i aria-hidden="true">·</i>');

    renderLista();
    ligarEventos();
    atualizar();
  }

  window.Servicos = { iniciar };
})();
