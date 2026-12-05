// tests/seguranca.spec.js — XSS, limites de campos e segredos no código
// (Supabase simulado: ver tests/apoio/supabase-falso.js)
//
// As regras de acesso (RLS) DE VERDADE ficam no banco e não dá para testá-las
// aqui: o simulado só as imita. Para conferir o banco real, rode o script
// somente-leitura supabase/tests/verificar_rls.sql no SQL Editor.
import { test, expect, logadaComo, simulado, banco, datas } from './apoio/teste.js';
import { execSync } from 'node:child_process';
import fs from 'node:fs';

const XSS = '<img src=x onerror="window.__xss=1">';
const XSS2 = '"><script>window.__xss=2</script>';

// Cliente com nome e observação maliciosos, com agendamento hoje
async function clienteMaliciosa(page) {
  await simulado(page, {
    __FALSO_EXTRA: {
      usuarios: [{ id: 'u-mal', email: 'mal@teste.com', senha: 'senha123' }],
      clientes: [{ id: 'u-mal', nome: XSS, whatsapp: '19900001111', created_at: '2026-01-01T10:00:00Z' }],
      agendamentos: [{
        id: 'a-mal', cliente_id: 'u-mal', nome_cliente: XSS, whatsapp: '19900001111', servico_nome: 'Corte',
        data: '__HOJE__', horario: '10:30:00', status: 'confirmado', observacoes: XSS2, data_original: null, horario_original: null,
      }],
    },
  });
  // A data de hoje só é conhecida dentro da página
  await page.addInitScript(() => {
    const x = window.__FALSO_EXTRA; if (!x) return;
    x.agendamentos.forEach(a => { if (a.data === '__HOJE__') a.data = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date()); });
  });
}

test.describe('XSS — texto vindo do banco nunca vira código', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('nome e observação maliciosos no painel (Hoje, Agenda, detalhe, Clientes)', async ({ page }) => {
    await clienteMaliciosa(page);
    await logadaComo(page, 'ju');
    for (const tela of ['hoje', 'agenda', 'clientes', 'historico']) {
      await page.goto(`/painel.html#${tela}`);
      await page.waitForTimeout(400);
    }
    await page.goto('/painel.html#agenda');
    await page.locator('#agenda-lista [data-abrir="a-mal"]').click();
    await expect(page.locator('#agenda-lado')).toContainText('<img src=x');     // aparece como texto
    await expect(page.locator('#agenda-lado')).toContainText('<script>');
    await page.goto('/painel.html#clientes');
    await expect(page.locator('#clientes-lista')).toContainText('<img src=x');
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
    expect(await page.locator('.pn-app img[src="x"], .pn-app script').count()).toBe(0);
  });

  test('motivo de bloqueio malicioso no painel', async ({ page }) => {
    await logadaComo(page, 'ju');
    await page.goto('/painel.html#bloquear');
    const { util } = await datas(page);
    await page.locator(`#bloq-faixa [data-bloq-dia="${util[0]}"]`).click();
    await page.locator('#bloq-horarios [data-bloq-hora="16:00"]').click();
    await page.fill('#bloq-motivo', XSS);
    await page.locator('#btn-bloquear').click();
    await expect(page.locator('#lista-bloqueios')).toContainText('<img src=x');
    await page.goto('/painel.html#agenda');
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  });

  test('nome malicioso no site da cliente (início e Meus agendamentos)', async ({ page }) => {
    await clienteMaliciosa(page);
    await logadaComo(page, 'u-mal');
    await page.goto('/index.html');
    await page.click('#user-dropdown-btn');
    await page.goto('/meus-agendamentos.html');
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
    expect(await page.locator('img[src="x"]').count()).toBe(0);
  });

  test('cadastro com XSS no nome é gravado como texto', async ({ page }) => {
    await page.goto('/auth.html');
    await page.evaluate(() => trocarAba('registro'));
    await page.fill('#reg-nome', XSS.slice(0, 45));
    await page.fill('#reg-whatsapp', '19911112222');
    await page.fill('#reg-email', 'xss@teste.com');
    await page.fill('#reg-senha', 'senha123');
    await page.fill('#reg-confirmar', 'senha123');
    await page.click('#btn-registro');
    await page.waitForURL('**/index.html');
    await page.click('#user-dropdown-btn');
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  });
});

test.describe('Limites de campos', () => {
  test('login: e-mail até 45 e senha até 20 caracteres', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('jurosa_tem_conta', '1'));
    await page.goto('/auth.html');
    await page.fill('#login-email', 'a'.repeat(80));
    await page.fill('#login-senha', 'b'.repeat(80));
    expect((await page.inputValue('#login-email')).length).toBeLessThanOrEqual(45);
    expect((await page.inputValue('#login-senha')).length).toBeLessThanOrEqual(20);
  });
});

test.describe('Segredos no código', () => {
  const arquivosDoSite = () => execSync('git ls-files', { encoding: 'utf8' }).split('\n')
    .filter(f => /\.(html|js|css|json|md)$/.test(f) && !f.startsWith('tests/') && !f.startsWith('supabase/'));

  test('nenhuma chave service_role no código publicado', () => {
    const achados = [];
    for (const f of arquivosDoSite()) {
      const txt = fs.readFileSync(f, 'utf8');
      if (/service_role/i.test(txt) && !f.endsWith('.md')) achados.push(`${f}: menciona service_role`);
      for (const jwt of txt.match(/eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+/g) || []) {
        const dados = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString());
        if (dados.role !== 'anon') achados.push(`${f}: JWT com role "${dados.role}"`);
      }
    }
    expect(achados).toEqual([]);
  });

  test('arquivos .env não estão no git e .env.teste está no .gitignore', () => {
    const versionados = execSync('git ls-files', { encoding: 'utf8' }).split('\n');
    expect(versionados.filter(f => /(^|\/)\.env/.test(f))).toEqual([]);
    expect(fs.readFileSync('.gitignore', 'utf8')).toContain('.env.teste');
  });

  test('o site não chama o banco direto: só pelo cliente do Supabase', () => {
    const chamadas = arquivosDoSite().filter(f => f.endsWith('.js'))
      .filter(f => /fetch\(\s*['"`]https:\/\/[^'"`]*supabase\.co/.test(fs.readFileSync(f, 'utf8')));
    expect(chamadas).toEqual([]);
  });
});
