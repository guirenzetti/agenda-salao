// ============================================================
// servicos.js — Seção "Serviços" (vitrine)
// Mostra os serviços principais (Mechas, Corte e Coloração), cada
// um com uma foto de trabalho do salão e um cartão com nome, texto,
// duração e valor. Os demais aparecem no fim, em "E muito mais".
// É só vitrine: os botões abrem a página Agendar com o serviço já
// escolhido (selecionarServicoEAgendar, em app.js).
// Dados em SERVICOS (app.js); catálogo em catalogo.js.
// ============================================================
(function () {
  'use strict';

  const { servico, opcoes, chave, preco, textoPreco, duracaoFalada } = window.Catalogo;
  const TESTE_MECHAS = 'Teste de Mechas';

  // Serviços em destaque, nesta ordem, com a foto de cada um (chave do catálogo)
  const DESTAQUES = [
    { chave: 'mechas',    foto: 'assets/servico-mechas.jpg',    w: 750, h: 933, alt: 'Cabelo longo loiro com mechas e ondas, feito no salão' },
    { chave: 'Corte',     foto: 'assets/servico-corte.jpg',     w: 750, h: 782, alt: 'Cabelo castanho com corte em camadas e pontas onduladas' },
    { chave: 'Coloração', foto: 'assets/servico-coloracao.jpg', w: 750, h: 924, alt: 'Cabelo com coloração loiro-dourada e ondas' },
  ];

  const $  = (sel, raiz = document) => raiz.querySelector(sel);
  const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];
  const esc = s => escaparHTML(s);
  const idDe = k => 'sv-obra-' + k.normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase();

  // ─── Cartão do serviço ──────────────────────────────────────────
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

  function htmlObra(it, d, n, temTeste) {
    const k = chave(it);
    const nome = it.titulo || it.nome;
    const s = servico(opcoes(it)[0].nome);
    const veja = it.id === 'mechas' && temTeste
      ? `<p class="sv-veja"><i class="ti ti-sparkles" aria-hidden="true"></i><span>Primeira vez? Comece pelo <button type="button" class="sv-veja-link" data-agendar="${esc(TESTE_MECHAS)}">Teste de Mechas</button>, que é grátis.</span></p>`
      : '';
    return `
      <article class="sv-obra sv-obra--retrato${n % 2 ? ' sv-obra--espelho' : ''}" id="${idDe(k)}" aria-labelledby="${idDe(k)}-t">
        <figure class="sv-quadro sv-quadro--foto">
          <img class="sv-foto" src="${d.foto}" alt="${esc(d.alt)}" width="${d.w}" height="${d.h}" loading="lazy" decoding="async" />
        </figure>
        <div class="sv-placa">
          <h3 class="sv-placa-nome" id="${idDe(k)}-t">${esc(nome)}</h3>
          <p class="sv-placa-texto">${esc(s.descricao)}</p>
          ${veja}
          ${htmlFicha(it)}
        </div>
      </article>`;
  }

  // ─── Montagem ────────────────────────────────────────────────
  function montar(CATALOGO) {
    const temTeste = !!servico(TESTE_MECHAS);
    const itens = CATALOGO.flatMap(c => c.itens);
    const porChave = new Map(itens.map(it => [chave(it), it]));
    const destaques = DESTAQUES.filter(d => porChave.has(d.chave));
    const usados = new Set(destaques.map(d => d.chave));
    const outros = itens.filter(it => !usados.has(chave(it)));

    $('#sv-ficha-expo').innerHTML = '<span>atendimento de <strong>terça a sábado</strong></span>';

    const muitoMais = outros.length ? `
      <section class="sv-mais" aria-labelledby="sv-mais-t">
        <h3 class="sv-mais-titulo" id="sv-mais-t">E muito <em>mais</em></h3>
        <p class="sv-mais-texto">Também fazemos:</p>
        <ul class="sv-mais-lista" role="list">
          ${outros.map(it => `
            <li><button type="button" class="sv-mais-item" data-agendar="${esc(opcoes(it)[0].nome)}">
              ${esc(it.titulo || it.nome)}<i class="ti ti-arrow-up-right" aria-hidden="true"></i>
            </button></li>`).join('')}
        </ul>
      </section>` : '';

    $('#sv-galeria').innerHTML = `
      <div class="sv-parede">
        ${destaques.map((d, n) => htmlObra(porChave.get(d.chave), d, n, temTeste)).join('')}
      </div>
      ${muitoMais}`;
  }

  // ─── Os serviços surgem quando chegam na tela ────────────────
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
    $('#servicos').addEventListener('click', e => {
      const b = e.target.closest('[data-agendar]');
      if (b && typeof selecionarServicoEAgendar === 'function') selecionarServicoEAgendar(b.dataset.agendar);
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
