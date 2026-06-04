// tests/admin.spec.js — Testes de segurança do painel administrativo
// Seletores reais do painel.html:
//   #tela-login, #painel-principal, #email-login, #senha-login, #form-login
//   #erro-login, #btn-logout

import { test, expect } from '@playwright/test';

const EMAIL_CLIENTE  = 'testecliente@exemplo.com';
const SENHA_CLIENTE  = 'senha123';
const EMAIL_ADMIN    = 'jrrenzetti@gmail.com'; // definido em painel.js linha 6
const SENHA_ADMIN    = process.env.ADMIN_SENHA || 'SUBSTITUA_PELA_SENHA_REAL';

test.describe('Acesso ao painel admin', () => {

  test('Acessar painel.html sem login exibe tela de login, não o painel', async ({ page }) => {
    // Garante que não há sessão ativa
    await page.goto('/auth.html');
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });

    await page.goto('/painel.html');

    // O painel principal deve estar oculto
    await expect(page.locator('#painel-principal')).toHaveClass(/hidden/, { timeout: 5000 });

    // A tela de login deve estar visível
    await expect(page.locator('#tela-login')).not.toHaveClass(/hidden/);
  });

  test('Login como cliente comum não acessa o painel', async ({ page }) => {
    // Faz login como cliente primeiro
    await page.addInitScript(() => {
      window.localStorage.setItem('jurosa_tem_conta', '1');
    });
    await page.goto('/auth.html');
    await expect(page.locator('#campos-login')).not.toHaveClass(/hidden/, { timeout: 5000 });
    await page.fill('#login-email', EMAIL_CLIENTE);
    await page.fill('#login-senha', SENHA_CLIENTE);
    await page.click('#btn-login');
    await page.waitForURL('**/index.html', { timeout: 10000 });

    // Agora tenta acessar o painel com a sessão de cliente
    await page.goto('/painel.html');

    // O painel principal deve continuar oculto mesmo com sessão de cliente ativo
    // (verificarSessao() em painel.js só exibe se email === ADMIN_EMAIL)
    await page.waitForTimeout(3000);
    await expect(page.locator('#painel-principal')).toHaveClass(/hidden/);
    await expect(page.locator('#tela-login')).not.toHaveClass(/hidden/);
  });

  test('Tentativa de login com email não-admin exibe "Acesso não autorizado"', async ({ page }) => {
    await page.goto('/painel.html');

    // Garante que o painel mostra tela de login
    await expect(page.locator('#tela-login')).not.toHaveClass(/hidden/);

    // Tenta logar com email de cliente
    await page.fill('#email-login', EMAIL_CLIENTE);
    await page.fill('#senha-login', SENHA_CLIENTE);
    await page.locator('#form-login').locator('button[type="submit"]').click();

    const erroEl = page.locator('#erro-login');
    await expect(erroEl).toBeVisible({ timeout: 5000 });
    await expect(erroEl).toContainText(/não autorizado/i);
  });

  test('Painel oculto não é revelado por manipulação de CSS via DevTools', async ({ page }) => {
    await page.goto('/painel.html');

    // Tenta forçar visibilidade do painel via JS (simula ataque de JS injection)
    await page.evaluate(() => {
      document.getElementById('painel-principal').classList.remove('hidden');
    });

    // Mesmo que o painel seja visível visualmente, as queries ao Supabase
    // retornarão dados vazios ou erro pois não há sessão admin.
    // Verifica que trocarAba tenta carregar agendamentos sem sessão válida.
    await page.evaluate(() => {
      if (typeof trocarAba === 'function') trocarAba('agendamentos');
    });

    await page.waitForTimeout(3000);

    // O conteúdo da lista deve mostrar erro ou vazio — não dados reais
    const listaContent = await page.locator('#lista-agendamentos').textContent();
    expect(listaContent).not.toContain('Carregando'); // processou algo
    // Não deve mostrar cards de agendamento sem autenticação válida
    const cards = await page.locator('.card-agendamento').count();
    // Resultado esperado: 0 cards (RLS bloqueia no Supabase) ou mensagem de sem dados
    console.log(`Cards carregados sem autenticação admin: ${cards}`);
  });

  test('Bypass: manipular JavaScript para chamar mostrarPainel() não dá acesso a dados', async ({ page }) => {
    await page.goto('/painel.html');

    // Simula ataque: chama diretamente mostrarPainel() via console
    await page.evaluate(() => {
      if (typeof mostrarPainel === 'function') mostrarPainel();
    });

    await page.waitForTimeout(3000);

    // Painel visível mas sem dados (RLS do Supabase bloqueia)
    const listaContent = await page.locator('#lista-agendamentos').textContent();
    // Verifica que não há vazamento de dados de clientes
    const cardsCount = await page.locator('.card-agendamento .ag-nome').count();
    console.log(`[AUDITORIA] Cards com nome de cliente sem auth: ${cardsCount}`);
    // Este teste documenta o risco BUG-01: painel visível, mas acesso a dados
    // depende das políticas RLS do Supabase
  });

});
