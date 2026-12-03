// ─── Tema claro / escuro ────────────────────────────────────
(function () {
  const salvo = localStorage.getItem('tema');
  const tema = salvo || 'light';
  document.documentElement.setAttribute('data-theme', tema);
})();

function alternarTema() {
  const raiz  = document.documentElement;
  const atual = raiz.getAttribute('data-theme');
  const novo  = atual === 'dark' ? 'light' : 'dark';
  // Suspende as transições durante a troca: todos os elementos mudam de cor
  // no mesmo quadro, sem estados intermediários (ver .tema-trocando no CSS)
  raiz.classList.add('tema-trocando');
  raiz.setAttribute('data-theme', novo);
  localStorage.setItem('tema', novo);
  void raiz.offsetWidth; // aplica os novos estilos já com as transições desligadas
  requestAnimationFrame(() => requestAnimationFrame(() => raiz.classList.remove('tema-trocando')));
}
