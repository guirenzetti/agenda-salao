// tests/auth.spec.js — Entrar, criar conta e páginas que exigem login
// (Supabase simulado: ver tests/apoio/supabase-falso.js)
import { test, expect, logadaComo, banco } from './apoio/teste.js';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

async function abrirLogin(page) {
  await page.addInitScript(() => localStorage.setItem('jurosa_tem_conta', '1'));
  await page.goto('/auth.html');
  await expect(page.locator('#campos-login')).toBeVisible();
}

test.describe('Entrar', () => {
  test('com e-mail e senha certos vai para o início, já logada', async ({ page }) => {
    await abrirLogin(page);
    await page.fill('#login-email', 'maria@teste.com');
    await page.fill('#login-senha', 'senha123');
    await page.click('#btn-login');
    await page.waitForURL('**/index.html');
    await expect(page.locator('#user-dropdown-btn')).toBeVisible();
    expect(page.errosJS).toEqual([]);
  });

  test('com senha errada mostra "E-mail ou senha incorretos"', async ({ page }) => {
    await abrirLogin(page);
    await page.fill('#login-email', 'maria@teste.com');
    await page.fill('#login-senha', 'senhaErrada');
    await page.click('#btn-login');
    await expect(page.locator('#auth-mensagem')).toContainText('E-mail ou senha incorretos');
    expect(page.url()).toContain('auth.html');
  });

  test('com e-mail que não existe mostra erro', async ({ page }) => {
    await abrirLogin(page);
    await page.fill('#login-email', 'ninguem@teste.com');
    await page.fill('#login-senha', 'qualquer1');
    await page.click('#btn-login');
    await expect(page.locator('#auth-mensagem')).toContainText('E-mail ou senha incorretos');
  });

  test('e-mail inválido não é enviado', async ({ page }) => {
    await abrirLogin(page);
    await page.fill('#login-email', 'sem-arroba');
    await page.fill('#login-senha', 'senha123');
    await page.click('#btn-login');
    await page.waitForTimeout(500);
    expect(page.url()).toContain('auth.html');
    expect(await page.$eval('#login-email', e => e.validity.valid)).toBe(false);
  });

  test('vindo do Agendar, volta para o Agendar com o serviço escolhido', async ({ page }) => {
    await page.goto('/agendar.html?servico=Coloração');
    await expect(page.locator('#prompt-login')).toBeVisible();
    await page.goto('/auth.html');
    await page.evaluate(() => trocarAba('login'));
    await page.fill('#login-email', 'maria@teste.com');
    await page.fill('#login-senha', 'senha123');
    await page.click('#btn-login');
    await page.waitForURL('**/agendar.html?servico=*');
    await expect(page.locator('#servico')).toHaveValue('Coloração');
  });
});

test.describe('Criar conta', () => {
  async function abrirCadastro(page) {
    await page.goto('/auth.html');
    await page.evaluate(() => trocarAba('registro'));
    await expect(page.locator('#campos-registro')).toBeVisible();
  }

  test('cria a conta, grava o perfil e entra', async ({ page }) => {
    await abrirCadastro(page);
    await page.fill('#reg-nome', 'joana prado');
    await page.fill('#reg-whatsapp', '19966665555');
    await page.fill('#reg-email', 'joana@teste.com');
    await page.fill('#reg-senha', 'segredo1');
    await page.fill('#reg-confirmar', 'segredo1');
    await page.click('#btn-registro');
    await page.waitForURL('**/index.html');
    const db = await banco(page);
    const usuario = db.usuarios.find(u => u.email === 'joana@teste.com');
    const perfil = db.clientes.find(c => c.id === usuario.id);
    expect(perfil.nome).toBe('Joana Prado');                 // nome com iniciais maiúsculas
    expect(perfil.whatsapp.replace(/\D/g, '')).toBe('19966665555');
  });

  test('e-mail que já tem conta mostra aviso para fazer login', async ({ page }) => {
    await abrirCadastro(page);
    await page.fill('#reg-nome', 'Maria Outra');
    await page.fill('#reg-whatsapp', '19911112222');
    await page.fill('#reg-email', 'maria@teste.com');
    await page.fill('#reg-senha', 'senha123');
    await page.fill('#reg-confirmar', 'senha123');
    await page.click('#btn-registro');
    await expect(page.locator('#auth-mensagem')).toContainText('já possui conta');
  });

  test('senhas diferentes mostram erro e nada é criado', async ({ page }) => {
    await abrirCadastro(page);
    await page.fill('#reg-nome', 'Teste Diverge');
    await page.fill('#reg-whatsapp', '19911112222');
    await page.fill('#reg-email', 'diverge@teste.com');
    await page.fill('#reg-senha', 'senha123');
    await page.fill('#reg-confirmar', 'outra456');
    await page.click('#btn-registro');
    await expect(page.locator('#auth-mensagem')).toContainText('não coincidem');
    expect((await banco(page)).usuarios.some(u => u.email === 'diverge@teste.com')).toBe(false);
  });

  test('campos têm limite de tamanho', async ({ page }) => {
    await abrirCadastro(page);
    for (const [campo, max] of [['#reg-nome', 45], ['#reg-email', 45], ['#reg-senha', 20], ['#reg-confirmar', 20], ['#reg-whatsapp', 15]]) {
      await page.fill(campo, 'a'.repeat(80));
      expect((await page.inputValue(campo)).length, campo).toBeLessThanOrEqual(max);
    }
  });
});

test.describe('Páginas que exigem login', () => {
  test('Meus agendamentos sem login leva para a tela de entrar', async ({ page }) => {
    await page.goto('/meus-agendamentos.html');
    await page.waitForURL('**/auth.html');
  });

  test('Sair pede confirmação e encerra a sessão', async ({ page }) => {
    await logadaComo(page, 'maria');
    await page.goto('/index.html');
    await page.click('#user-dropdown-btn');
    await page.locator('.user-dropdown-item.sair').click();
    await expect(page.locator('#modal-sair')).toBeVisible();
    await page.locator('#modal-sair button', { hasText: 'Sair' }).click();
    await expect(page.locator('#header-auth a[href="auth.html"]')).toBeVisible();   // voltou a mostrar "Entrar"
    await page.goto('/meus-agendamentos.html');
    await page.waitForURL('**/auth.html');
  });
});
