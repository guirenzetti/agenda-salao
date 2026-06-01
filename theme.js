// ─── Tema claro / escuro ────────────────────────────────────
(function () {
  const salvo = localStorage.getItem('tema');
  const prefereEscuro = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const tema = salvo || (prefereEscuro ? 'dark' : 'light');
  document.documentElement.setAttribute('data-theme', tema);
})();

function alternarTema() {
  const atual = document.documentElement.getAttribute('data-theme');
  const novo   = atual === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', novo);
  localStorage.setItem('tema', novo);
  atualizarIconeTema();
}

function atualizarIconeTema() {
  const escuro = document.documentElement.getAttribute('data-theme') === 'dark';
  const icone  = document.getElementById('icone-tema');
  if (icone) icone.textContent = escuro ? '☀️' : '🌙';
}

document.addEventListener('DOMContentLoaded', atualizarIconeTema);
