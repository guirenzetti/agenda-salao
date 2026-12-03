'use strict';

if ('scrollRestoration' in history) history.scrollRestoration = 'auto';

document.addEventListener('DOMContentLoaded', () => {

  // ── Header: sombra ao rolar ──────────────────────────────────
  const header = document.querySelector('.site-header');
  if (header) {
    window.addEventListener('scroll', () => {
      header.classList.toggle('header-scrolled', window.scrollY > 20);
    }, { passive: true });
  }

  // ── Títulos: observa a SEÇÃO (grande, fácil de detectar) ─────
  // Quando a seção entra na tela, CSS anima os títulos dentro dela
  const secoes = document.querySelectorAll('.secao-servicos, .secao-agendamento, .secao-sobre');
  const secaoObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('secao-visivel');
        secaoObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.15 });
  secoes.forEach(s => secaoObserver.observe(s));

  // ── Cards e form: scroll reveal ──────────────────────────────
  const cardObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visivel');
        entry.target.addEventListener('transitionend', () => {
          entry.target.style.transitionDelay = '0s';
        }, { once: true });
        cardObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1 });

  function revelar(el, delay = 0) {
    if (el.classList.contains('reveal')) return;
    el.classList.add('reveal');
    if (delay > 0) el.style.transitionDelay = `${delay}s`;
    requestAnimationFrame(() => requestAnimationFrame(() => cardObserver.observe(el)));
  }

  // form-agendamento-card fica dentro de #secao-form (display:none inicialmente)
  // Observa quando a seção fica visível para só então revelar o card
  const secaoForm = document.getElementById('secao-form');
  if (secaoForm) {
    const revelarCard = () => {
      document.querySelectorAll('.form-agendamento-card').forEach(el => revelar(el));
    };
    if (!secaoForm.classList.contains('hidden')) {
      revelarCard();
    } else {
      new MutationObserver((_, obs) => {
        if (!secaoForm.classList.contains('hidden')) {
          revelarCard();
          obs.disconnect();
        }
      }).observe(secaoForm, { attributes: true, attributeFilter: ['class'] });
    }
  }

  function observarCardsServico() {
    document.querySelectorAll('.servico-item:not(.reveal)').forEach((el, i) => {
      revelar(el, (i % 4) * 0.07);
    });
  }
  const gridServicos = document.getElementById('servicos-grid');
  if (gridServicos) {
    observarCardsServico();
    new MutationObserver(observarCardsServico).observe(gridServicos, { childList: true });
  }

});
