// redefinir-senha.js — Redefinição de senha via link do e-mail

document.addEventListener('DOMContentLoaded', () => {

  // Supabase dispara PASSWORD_RECOVERY quando o token do link é válido
  db.auth.onAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY') {
      document.getElementById('msg-carregando').classList.add('hidden');
      document.getElementById('form-wrapper').classList.remove('hidden');
    }
  });

  // Fallback: se já tiver sessão ativa ao carregar (token já processado)
  db.auth.getSession().then(({ data: { session } }) => {
    if (session) {
      document.getElementById('msg-carregando').classList.add('hidden');
      document.getElementById('form-wrapper').classList.remove('hidden');
    }
  });

  // Se após 5s não tiver sessão, o link é inválido ou expirado
  setTimeout(async () => {
    const { data: { session } } = await db.auth.getSession();
    if (!session) {
      document.getElementById('msg-carregando').classList.add('hidden');
      document.getElementById('msg-erro-link').classList.remove('hidden');
    }
  }, 5000);

});

async function salvarNovaSenha(e) {
  e.preventDefault();
  const btn      = document.getElementById('btn-salvar-senha');
  const senha    = document.getElementById('nova-senha').value;
  const confirmar = document.getElementById('confirmar-senha').value;
  const msgEl    = document.getElementById('redefinir-mensagem');

  if (senha !== confirmar) {
    msgEl.textContent = 'As senhas não coincidem.';
    msgEl.className = 'erro-login';
    msgEl.style.display = 'block';
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Salvando...';
  msgEl.style.display = 'none';

  try {
    const { error } = await db.auth.updateUser({ password: senha });
    if (error) throw error;

    await db.auth.signOut();

    document.getElementById('form-wrapper').classList.add('hidden');
    document.getElementById('msg-sucesso').classList.remove('hidden');

    setTimeout(() => { window.location.href = 'auth.html'; }, 2500);

  } catch (err) {
    msgEl.textContent = 'Erro ao salvar a senha. Tente novamente.';
    msgEl.className = 'erro-login';
    msgEl.style.display = 'block';
    btn.disabled = false;
    btn.textContent = 'Salvar nova senha';
  }
}
