// ─── Tema ───────────────────────────────────────────────────
// O site usa só o tema claro. Limpa a preferência antiga de quem
// tinha ligado o modo escuro.
(function () {
  localStorage.removeItem('tema');
  document.documentElement.setAttribute('data-theme', 'light');
})();
