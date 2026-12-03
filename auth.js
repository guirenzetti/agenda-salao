// ============================================================
// auth.js — Autenticação de clientes (login e cadastro)
// ============================================================

// Se já estiver logada, vai direto para o site; senão, abre a aba correta
document.addEventListener('DOMContentLoaded', async () => {
  const { data: { session } } = await db.auth.getSession();
  if (session) {
    window.location.href = sessionStorage.getItem('auth_redirect') || 'index.html';
    return;
  }
  const temConta = localStorage.getItem('jurosa_tem_conta');
  trocarAba(temConta ? 'login' : 'registro');
});

// ─── Navegação entre abas ─────────────────────────────────────

function trocarAbaManual(aba) {
  if (aba === 'login') localStorage.setItem('jurosa_tem_conta', '1');
  else localStorage.removeItem('jurosa_tem_conta');
  trocarAba(aba);
}

function trocarAba(aba) {
  document.querySelectorAll('.auth-tab').forEach(btn =>
    btn.classList.toggle('ativo', btn.dataset.aba === aba)
  );
  document.getElementById('campos-login').classList.toggle('hidden',    aba !== 'login');
  document.getElementById('campos-registro').classList.toggle('hidden', aba !== 'registro');
  esconderMensagem();
}

// ─── Login ───────────────────────────────────────────────────

async function handleLogin(e) {
  e.preventDefault();
  const btn   = document.getElementById('btn-login');
  const email = document.getElementById('login-email').value.trim();
  const senha = document.getElementById('login-senha').value;

  btn.disabled = true;
  btn.textContent = 'Entrando...';
  esconderMensagem();

  try {
    const { error } = await db.auth.signInWithPassword({ email, password: senha });
    if (error) throw error;

    localStorage.setItem('jurosa_tem_conta', '1');
    const redirect = sessionStorage.getItem('auth_redirect') || 'index.html';
    sessionStorage.removeItem('auth_redirect');
    window.location.href = redirect;
  } catch (err) {
    if (err.message.includes('Invalid login credentials')) {
      mostrarMensagemComCriacao(email);
    } else {
      mostrarMensagem(traduzirErro(err.message), 'erro');
    }
    btn.disabled = false;
    btn.textContent = 'Entrar';
  }
}

// ─── Cadastro ────────────────────────────────────────────────

async function handleRegistro(e) {
  e.preventDefault();
  const btn = document.getElementById('btn-registro');

  const nome      = capitalizarNome(document.getElementById('reg-nome').value);
  const whatsapp  = document.getElementById('reg-whatsapp').value.trim();
  const email     = document.getElementById('reg-email').value.trim();
  const senha     = document.getElementById('reg-senha').value;
  const confirmar = document.getElementById('reg-confirmar').value;

  if (senha !== confirmar) {
    return mostrarMensagem('As senhas não coincidem.', 'erro');
  }

  btn.disabled = true;
  btn.textContent = 'Criando conta...';
  esconderMensagem();

  try {
    // Cria a conta no Supabase Auth
    const { data, error: errAuth } = await db.auth.signUp({ email, password: senha });
    if (errAuth) throw errAuth;

    // Detecta e-mail já cadastrado (identities vazia = usuário duplicado)
    if (data.user?.identities?.length === 0) {
      throw new Error('User already registered');
    }

    // Salva o perfil na tabela clientes
    const { error: errPerfil } = await db
      .from('clientes')
      .insert([{ id: data.user.id, nome, whatsapp }]);
    if (errPerfil) throw errPerfil;

    if (data.session) {
      // Confirmação de e-mail desabilitada — já está logada
      localStorage.setItem('jurosa_tem_conta', '1');
      const redirect = sessionStorage.getItem('auth_redirect') || 'index.html';
      sessionStorage.removeItem('auth_redirect');
      window.location.href = redirect;
    } else {
      // Confirmação de e-mail habilitada — pede para verificar a caixa de entrada
      mostrarMensagem(
        'Conta criada! Verifique seu e-mail para ativar sua conta antes de entrar.',
        'sucesso'
      );
      btn.disabled = false;
      btn.textContent = 'Criar conta';
    }
  } catch (err) {
    mostrarMensagem(traduzirErro(err.message), 'erro');
    btn.disabled = false;
    btn.textContent = 'Criar conta';
  }
}

// ─── Esqueci a senha ─────────────────────────────────────────

function abrirEsqueciSenha() {
  document.getElementById('campos-login').classList.add('hidden');
  document.getElementById('campos-esqueci').classList.remove('hidden');
  esconderMensagem();
}

function voltarParaLogin() {
  document.getElementById('campos-esqueci').classList.add('hidden');
  document.getElementById('campos-login').classList.remove('hidden');
  const msg = document.getElementById('auth-mensagem-esqueci');
  msg.style.display = 'none';
}

async function enviarRedefinicao(e) {
  e.preventDefault();
  const btn   = document.getElementById('btn-esqueci');
  const email = document.getElementById('esqueci-email').value.trim();
  const msgEl = document.getElementById('auth-mensagem-esqueci');

  btn.disabled = true;
  btn.textContent = 'Enviando...';
  msgEl.style.display = 'none';

  const redirectTo = new URL('redefinir-senha.html', window.location.href).href;

  try {
    const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) throw error;

    msgEl.textContent = 'Link enviado! Verifique seu e-mail.';
    msgEl.className = 'erro-login auth-sucesso';
    msgEl.style.display = 'block';
  } catch (err) {
    msgEl.textContent = 'Erro ao enviar. Verifique o e-mail e tente novamente.';
    msgEl.className = 'erro-login';
    msgEl.style.display = 'block';
  }

  btn.disabled = false;
  btn.textContent = 'Enviar link';
}

// ─── Utilitários ─────────────────────────────────────────────

function mostrarMensagem(msg, tipo) {
  const el = document.getElementById('auth-mensagem');
  el.textContent = msg;
  el.style.display = 'block';
  el.className = tipo === 'sucesso' ? 'erro-login auth-sucesso' : 'erro-login';
}

function mostrarMensagemComCriacao(email) {
  const el = document.getElementById('auth-mensagem');
  el.className = 'erro-login';
  el.style.display = 'block';
  el.innerHTML = '';

  const linha1 = document.createElement('span');
  linha1.textContent = 'E-mail ou senha incorretos.';
  el.appendChild(linha1);

  const linha2 = document.createElement('p');
  linha2.style.cssText = 'margin-top:0.5rem;font-size:0.85rem;';
  linha2.textContent = 'Não tem conta com este e-mail? ';

  const link = document.createElement('button');
  link.type = 'button';
  link.className = 'auth-trocar-link';
  link.textContent = 'Criar conta →';
  link.onclick = () => {
    trocarAbaManual('registro');
    document.getElementById('reg-email').value = email;
  };

  linha2.appendChild(link);
  el.appendChild(linha2);
}

function esconderMensagem() {
  const el = document.getElementById('auth-mensagem');
  el.style.display = 'none';
}

function toggleSenha(inputId, btn) {
  const input = document.getElementById(inputId);
  const icone = btn.querySelector('i');
  if (input.type === 'password') {
    input.type = 'text';
    icone.className = 'ti ti-eye';
  } else {
    input.type = 'password';
    icone.className = 'ti ti-eye-off';
  }
}

// Aplica máscara (19) 99999-9999 no campo de WhatsApp
function aplicarMascaraWA(input) {
  let v = input.value.replace(/\D/g, '').substring(0, 11);
  if (v.length <= 2)      v = v;
  else if (v.length <= 7) v = `(${v.substring(0,2)}) ${v.substring(2)}`;
  else                    v = `(${v.substring(0,2)}) ${v.substring(2,7)}-${v.substring(7)}`;
  input.value = v;
}

// Primeira letra de cada palavra em maiúscula ("ângela maria" → "Ângela Maria").
// Não usa \b\w porque, em JavaScript, \w não reconhece letras acentuadas.
function capitalizarNome(texto) {
  return texto.trim().toLowerCase().replace(/(^|\s)(\S)/g, (_, espaco, letra) => espaco + letra.toUpperCase());
}

// Traduz mensagens de erro do Supabase para português
function traduzirErro(msg) {
  if (msg.includes('Invalid login credentials')) return 'E-mail ou senha incorretos.';
  if (msg.includes('Email not confirmed'))        return 'Confirme seu e-mail antes de entrar.';
  if (msg.includes('User already registered'))    return 'Este e-mail já possui conta. Tente fazer login.';
  if (msg.includes('Password should be'))         return 'A senha deve ter pelo menos 6 caracteres (letras ou números).';
  if (msg.includes('Unable to validate'))         return 'Endereço de e-mail inválido.';
  return 'Ocorreu um erro. Tente novamente.';
}
