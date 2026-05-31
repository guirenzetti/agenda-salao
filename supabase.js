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

// ============================================================
// Notificação WhatsApp via CallMeBot (gratuito)
// ============================================================
// INSTRUÇÕES PARA CONFIGURAR:
// 1. Envie "I allow callmebot to send me messages" para o número
//    +34 644 66 77 30 no WhatsApp (número do CallMeBot)
// 2. Você receberá uma mensagem com sua API Key
// 3. Cole o número da Ju (com código do país, sem o +) em WA_NUMERO_JU
//    Exemplo brasileiro: '5519999999999'
// 4. Cole a API Key recebida em WA_CALLMEBOT_APIKEY
// Deixe os valores vazios ('') para desativar as notificações
// ============================================================

const WA_NUMERO_JU       = '';   // Ex: '5519999999999'
const WA_CALLMEBOT_APIKEY = '';  // Ex: '1234567'
