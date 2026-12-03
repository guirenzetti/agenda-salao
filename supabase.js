// ============================================================
// supabase.js — Configuração da conexão com o Supabase
// ============================================================
// INSTRUÇÕES PARA CONFIGURAR:
// 1. Acesse https://app.supabase.com e faça login
// 2. Selecione seu projeto (ou crie um novo)
// 3. Vá em: Configurações (ícone de engrenagem) > API
// 4. Copie a "Project URL" e cole em SUPABASE_URL abaixo
// 5. Copie a chave "anon public" e cole em SUPABASE_ANON_KEY
// ============================================================

const SUPABASE_URL = 'https://gsuwspigeuqdkyezegrh.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdzdXdzcGlnZXVxZGt5ZXplZ3JoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODAxODcwNzcsImV4cCI6MjA5NTc2MzA3N30.KZ2koLLUFm0ptEFeU0Em_91PEtrtphEP76dpxiu6HC8';

// Cria e exporta o cliente do Supabase
// (a biblioteca @supabase/supabase-js é carregada via CDN nos arquivos HTML)
const db = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// E-mail da conta administrativa (Ju). Usado no site apenas para decidir o que
// MOSTRAR (painel, botão de acesso). A permissão real é dada pelo banco: as
// políticas RLS do Supabase comparam o e-mail do token de login com este mesmo valor.
const ADMIN_EMAIL = 'jrrenzetti@gmail.com';

function ehContaAdmin(email) {
  return typeof email === 'string' && email.trim().toLowerCase() === ADMIN_EMAIL;
}

// Atalho para o painel, exibido no cabeçalho só para a conta da Ju
// (para as demais contas a função devolve texto vazio e o botão nem existe na página).
function botaoPainelAdmin(email) {
  if (!ehContaAdmin(email)) return '';
  return `
    <a href="painel.html" class="btn-painel-admin" aria-label="Abrir painel administrativo">
      <i class="ti ti-layout-dashboard" aria-hidden="true"></i>
      <span>Painel</span>
    </a>`;
}
