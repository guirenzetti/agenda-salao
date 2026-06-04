// tests/auth.spec.js — Testes de autenticação
// Seletores baseados nos IDs reais do auth.html:
//   #form-login, #login-email, #login-senha, #btn-login
//   #form-registro, #reg-nome, #reg-whatsapp, #reg-email, #reg-senha, #reg-confirmar, #btn-registro
//   #auth-mensagem

import { test, expect } from '@playwright/test';

// ATENÇÃO: substitua pelas credenciais de um usuário de teste real no Supabase
const EMAIL_VALIDO    = 'testecliente@exemplo.com';
const SENHA_VALIDA    = 'senha123';
const EMAIL_INEXISTENTE = 'naoexiste_xyz_abc@exemplo.com';
const EMAIL_INVALIDO  = 'email-invalido-sem-arroba';

test.describe('Login', () => {

  test.beforeEach(async ({ page }) => {
    // addInitScript roda antes dos scripts da página — garante que auth.html
    // carrega com jurosa_tem_conta definido, exibindo o formulário de login
    await page.addInitScript(() => {
      window.localStorage.setItem('jurosa_tem_conta', '1');
    });
    await page.goto('/auth.html');
    await expect(page.locator('#campos-login')).not.toHaveClass(/hidden/, { timeout: 5000 });
  });

  test('Login com credenciais válidas redireciona para index.html', async ({ page }) => {
    await page.fill('#login-email', EMAIL_VALIDO);
    await page.fill('#login-senha', SENHA_VALIDA);
    await page.click('#btn-login');

    // Após login bem-sucedido deve redirecionar para a página principal
    await page.waitForURL('**/index.html', { timeout: 10000 });
    expect(page.url()).toContain('index.html');
  });

  test('Login com senha errada exibe mensagem de erro', async ({ page }) => {
    await page.fill('#login-email', EMAIL_VALIDO);
    await page.fill('#login-senha', 'senhaErrada999');
    await page.click('#btn-login');

    const msg = page.locator('#auth-mensagem');
    await expect(msg).toBeVisible({ timeout: 8000 });
    await expect(msg).toContainText(/incorretos|inválid/i);
  });

  test('Login com email inexistente exibe mensagem de erro', async ({ page }) => {
    await page.fill('#login-email', EMAIL_INEXISTENTE);
    await page.fill('#login-senha', 'qualquerSenha');
    await page.click('#btn-login');

    const msg = page.locator('#auth-mensagem');
    await expect(msg).toBeVisible({ timeout: 8000 });
  });

  test('Login com email inválido é bloqueado pelo browser (input type=email)', async ({ page }) => {
    await page.fill('#login-email', EMAIL_INVALIDO);
    await page.fill('#login-senha', 'senha123');

    // Tenta submeter via JS contornando validação nativa do browser
    await page.evaluate(() => {
      document.getElementById('form-login').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    // Não deve redirecionar — deve continuar em auth.html
    await page.waitForTimeout(3000);
    expect(page.url()).toContain('auth.html');
  });

});

test.describe('Cadastro', () => {

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('jurosa_tem_conta', '1');
    });
    await page.goto('/auth.html');
    // Força aba de registro via JS após o carregamento
    await page.evaluate(() => trocarAba('registro'));
    await expect(page.locator('#campos-registro')).not.toHaveClass(/hidden/, { timeout: 5000 });
  });

  test('Cadastro com email já existente exibe mensagem de erro', async ({ page }) => {
    await page.fill('#reg-nome', 'Teste Existente');
    await page.fill('#reg-whatsapp', '(19) 99999-9999');
    await page.fill('#reg-email', EMAIL_VALIDO);
    await page.fill('#reg-senha', SENHA_VALIDA);
    await page.fill('#reg-confirmar', SENHA_VALIDA);
    await page.click('#btn-registro');

    const msg = page.locator('#auth-mensagem');
    await expect(msg).toBeVisible({ timeout: 10000 });
    await expect(msg).toContainText(/já possui conta|já cadastrado/i);
  });

  test('Cadastro com email inválido não submete', async ({ page }) => {
    await page.fill('#reg-nome', 'Teste Invalido');
    await page.fill('#reg-whatsapp', '(19) 99999-9999');
    await page.fill('#reg-email', 'emailinvalido');
    await page.fill('#reg-senha', 'senha123');
    await page.fill('#reg-confirmar', 'senha123');

    await page.evaluate(() => {
      document.getElementById('form-registro').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    await page.waitForTimeout(3000);
    expect(page.url()).toContain('auth.html');
  });

  test('Cadastro com senhas diferentes exibe mensagem de erro', async ({ page }) => {
    await page.fill('#reg-nome', 'Teste Diverge');
    await page.fill('#reg-whatsapp', '(19) 91111-2222');
    await page.fill('#reg-email', 'novousuario_xpto@exemplo.com');
    await page.fill('#reg-senha', 'senha123');
    await page.fill('#reg-confirmar', 'outraSenha456');
    await page.click('#btn-registro');

    const msg = page.locator('#auth-mensagem');
    await expect(msg).toBeVisible({ timeout: 5000 });
    await expect(msg).toContainText(/não coincidem/i);
  });

});

test.describe('Acesso a páginas protegidas sem login', () => {

  test('Acesso direto a meus-agendamentos.html redireciona para auth.html', async ({ page }) => {
    // Garante que não há sessão ativa (limpa storage)
    await page.goto('/auth.html');
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });

    await page.goto('/meus-agendamentos.html');
    await page.waitForURL('**/auth.html', { timeout: 8000 });
    expect(page.url()).toContain('auth.html');
  });

});
