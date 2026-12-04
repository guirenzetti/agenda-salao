// ============================================================
// servicos.js — Seção "Serviços" como uma exposição
// Cada categoria é uma "sala"; cada serviço, uma "obra": um quadro
// abstrato desenhado só com CSS (servicos.css) e uma placa de museu
// com nome, texto, duração e valor. É só vitrine: o botão "Agendar"
// leva para a seção Agendar com o serviço já escolhido
// (selecionarServicoEAgendar, em app.js).
// Dados em SERVICOS (app.js); categorias em catalogo.js.
// ============================================================
(function () {
  'use strict';

  const { servico, opcoes, chave, preco, textoPreco, duracaoFalada } = window.Catalogo;
  const TESTE_MECHAS = 'Teste de Mechas';
  const ROMANOS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

  // Qual "pintura" cada serviço ganha (classes em servicos.css).
  // Serviço novo sem pintura própria usa a da sala (ou uma neutra).
  const ARTE = {
    'Corte': 'corte',
    'Corte Bordado': 'bordado',
    'mechas': 'mechas',
    'Coloração': 'coloracao',
    'Teste de Mechas': 'teste',
    'Hidratação': 'hidratacao',
    'Escova Temporária': 'escova',
  };
  // Formato do quadro, para a parede não ficar repetitiva
  const FORMATOS = ['retrato', 'paisagem', 'quadrado'];

  const $  = (sel, raiz = document) => raiz.querySelector(sel);
  const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];
  const esc = s => escaparHTML(s);
  const idDe = k => 'sv-obra-' + k.normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase();

  // ─── Placa de museu ──────────────────────────────────────────
  function htmlFicha(it) {
    if (!it.variantes) {
      const s = servico(it.nome);
      return `
        <dl class="sv-ficha">
          <div><dt>Duração</dt><dd>${duracaoFalada(s.duracao)}</dd></div>
          <div><dt>Valor</dt><dd>${textoPreco(preco(it.nome))}</dd></div>
        </dl>
        <button type="button" class="sv-agendar" data-agendar="${esc(it.nome)}">
          Agendar este serviço<i class="ti ti-arrow-right" aria-hidden="true"></i>
        </button>`;
    }
    // Serviço com tamanhos: uma linha por tamanho, cada uma com seu botão
    return `
      <ul class="sv-tamanhos" role="list">
        ${it.variantes.map(v => {
          const s = servico(v.nome);
          return `
            <li class="sv-tamanho">
              <div class="sv-tamanho-info">
                <strong>${esc(v.rotulo)}</strong>
                <span>${duracaoFalada(s.duracao)} · ${textoPreco(preco(v.nome))}</span>
              </div>
              <button type="button" class="sv-agendar sv-agendar--mini" data-agendar="${esc(v.nome)}"
                aria-label="Agendar ${esc(it.titulo)} — ${esc(v.rotulo.toLowerCase())}">
                Agendar<i class="ti ti-arrow-right" aria-hidden="true"></i>
              </button>
            </li>`;
        }).join('')}
      </ul>`;
  }

  function htmlObra(it, cat, n, temTeste) {
    const k = chave(it);
    const nome = it.titulo || it.nome;
    const s = servico(opcoes(it)[0].nome);
    const arte = ARTE[k] || ARTE[it.nome] || 'neutra';
    const formato = FORMATOS[n % FORMATOS.length];
    const veja = it.id === 'mechas' && temTeste
      ? `<p class="sv-veja"><i class="ti ti-sparkles" aria-hidden="true"></i><span>Primeira vez? Comece pelo <a href="#${idDe(TESTE_MECHAS)}">Teste de Mechas</a>, que é grátis.</span></p>`
      : '';
    return `
      <article class="sv-obra sv-obra--${formato}${n % 2 ? ' sv-obra--espelho' : ''}" id="${idDe(k)}" aria-labelledby="${idDe(k)}-t">
        <div class="sv-quadro sv-quadro--${cat.id}" aria-hidden="true">
          <div class="sv-tela sv-arte-${arte}"></div>
        </div>
        <div class="sv-placa">
          <p class="sv-placa-num">Nº ${String(n + 1).padStart(2, '0')}</p>
          <h4 class="sv-placa-nome" id="${idDe(k)}-t">${esc(nome)}</h4>
          <p class="sv-placa-texto">${esc(s.descricao)}</p>
          ${veja}
          ${htmlFicha(it)}
        </div>
      </article>`;
  }

  // ─── Montagem ────────────────────────────────────────────────
  function montar(CATALOGO) {
    const temTeste = !!servico(TESTE_MECHAS);
    const totalObras = CATALOGO.reduce((t, c) => t + c.itens.length, 0);

    $('#sv-ficha-expo').innerHTML = [
      `<span><strong>${totalObras}</strong> obras</span>`,
      `<span><strong>${CATALOGO.length}</strong> ${CATALOGO.length > 1 ? 'salas' : 'sala'}</span>`,
      '<span>aberta de <strong>terça a sábado</strong></span>',
    ].join('<i aria-hidden="true"></i>');

    $('#sv-indice').innerHTML = `
      <ol class="sv-indice-lista" role="list">
        ${CATALOGO.map((c, i) => `
          <li>
            <a class="sv-porta" href="#sv-sala-${c.id}">
              <span class="sv-porta-num" aria-hidden="true">${ROMANOS[i] || i + 1}</span>
              <span class="sv-porta-texto">
                <span class="sv-porta-rotulo">Sala ${ROMANOS[i] || i + 1}</span>
                <span class="sv-porta-nome">${esc(c.nome)}</span>
                <span class="sv-porta-qtd">${c.itens.length} ${c.itens.length > 1 ? 'obras' : 'obra'}</span>
              </span>
              <i class="ti ti-arrow-down sv-porta-seta" aria-hidden="true"></i>
            </a>
          </li>`).join('')}
      </ol>`;

    let n = 0;
    $('#sv-galeria').innerHTML = CATALOGO.map((c, i) => `
      <section class="sv-sala" id="sv-sala-${c.id}" aria-labelledby="sv-sala-${c.id}-t">
        <header class="sv-sala-cab">
          <span class="sv-sala-num" aria-hidden="true">${ROMANOS[i] || i + 1}</span>
          <div class="sv-sala-textos">
            <p class="sv-sala-rotulo">Sala ${ROMANOS[i] || i + 1}</p>
            <h3 class="sv-sala-nome" id="sv-sala-${c.id}-t">${esc(c.nome)}</h3>
            ${c.frase ? `<p class="sv-sala-frase">${esc(c.frase)}</p>` : ''}
          </div>
        </header>
        <div class="sv-parede">
          ${c.itens.map(it => htmlObra(it, c, n++, temTeste)).join('')}
        </div>
      </section>`).join('');
  }

  // ─── As obras "acendem" quando chegam na tela ────────────────
  function revelar() {
    const obras = $$('.sv-obra');
    const reduz = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduz || !('IntersectionObserver' in window)) return;
    $('#servicos').classList.add('sv-animar');
    const io = new IntersectionObserver(entradas => {
      entradas.forEach(e => {
        if (!e.isIntersecting) return;
        e.target.classList.add('visto');
        io.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -12% 0px' });
    obras.forEach(o => io.observe(o));
  }

  // ─── Eventos ─────────────────────────────────────────────────
  function ligarEventos() {
    const secao = $('#servicos');
    secao.addEventListener('click', e => {
      const b = e.target.closest('[data-agendar]');
      if (b && typeof selecionarServicoEAgendar === 'function') {
        selecionarServicoEAgendar(b.dataset.agendar);
        return;
      }
      // Links internos (salas, "veja também"): rola descontando o cabeçalho fixo
      const a = e.target.closest('a[href^="#sv-"]');
      if (!a) return;
      const alvo = document.getElementById(a.getAttribute('href').slice(1));
      if (!alvo) return;
      e.preventDefault();
      const cab = document.querySelector('.site-header');
      const topo = alvo.getBoundingClientRect().top + window.scrollY - (cab ? cab.offsetHeight : 0) - 16;
      const reduz = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: topo, behavior: reduz ? 'auto' : 'smooth' });
      alvo.classList.add('visto');
      const foco = alvo.querySelector('h3, h4');
      if (foco) { foco.setAttribute('tabindex', '-1'); foco.focus({ preventScroll: true }); }
    });
  }

  // ─── Início ──────────────────────────────────────────────────
  function iniciar() {
    if (!$('#sv-galeria')) return;
    montar(window.Catalogo.montar());
    ligarEventos();
    revelar();
  }

  window.Servicos = { iniciar };
})();
