// tests/agendamento.spec.js — Página Agendar (/agendar)
// (Supabase simulado: ver tests/apoio/supabase-falso.js)
import { test, expect, logadaComo, simulado, banco, datas } from './apoio/teste.js';

// Botão "escolher" de um serviço na etapa 1
const servico = (page, nome, tamanho) => page.locator('.ag-item', { has: page.locator('.ag-item-nome', { hasText: nome }) })
  .filter(tamanho ? { has: page.locator('.ag-item-tamanho', { hasText: tamanho }) } : {}).first().locator('.ag-item-btn');

test.describe('No celular', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test.beforeEach(async ({ page }) => {
    await logadaComo(page, 'maria');
  });

  test('fluxo completo: serviço, dia, horário, revisão e confirmação', async ({ page }) => {
    await page.goto('/agendar');                              // rota igual à do Cloudflare
    const { util } = await datas(page);
    const continuar = page.locator('#ag-barra-acao');
    await expect(continuar).toBeDisabled();                   // sem serviço não avança
    await servico(page, /^Corte$/).click();
    await continuar.click();
    await expect(page.locator('#ag-etapa-dia')).toBeVisible();
    await page.locator(`.ag-dia[data-iso="${util[0]}"]`).click();
    await continuar.click();
    await page.locator('.ag-hora', { hasText: '09:00' }).click();
    await continuar.click();
    await expect(page.locator('#ag-revisao')).toContainText('09:00');
    await expect(continuar).toHaveText(/Confirmar/);
    await continuar.click();
    await expect(page.locator('.confirmacao-titulo')).toBeVisible();

    const novo = (await banco(page)).agendamentos.find(a => a.cliente_id === 'u-maria' && a.data === util[0]);
    expect(novo).toMatchObject({ servico_nome: 'Corte', horario: '09:00:00', status: 'confirmado', nome_cliente: 'Maria Silva' });
    expect(page.errosJS).toEqual([]);
  });

  test('horário de outra cliente aparece como ocupado (sem ver os dados dela)', async ({ page }) => {
    await page.goto('/agendar.html');
    const { util } = await datas(page);
    // util[2]: Ana tem Corte às 09:00 → 09:00, 09:30 e 10:00 (intervalo) ficam ocupados
    await servico(page, /^Corte$/).click();
    await page.locator('#ag-barra-acao').click();
    await page.locator(`.ag-dia[data-iso="${util[2]}"]`).click();
    await page.locator('#ag-barra-acao').click();
    await expect(page.locator('.ag-hora').first()).toBeVisible();
    const horas = await page.locator('.ag-hora').allTextContents();
    expect(horas.map(h => h.trim())).not.toContain('09:00');
    expect(horas.map(h => h.trim())).not.toContain('09:30');
    expect(horas.map(h => h.trim())).not.toContain('10:00');
    expect(horas.map(h => h.trim())).toContain('10:30');
    // Pelas regras de acesso, Maria não consegue ler o agendamento da Ana
    const visiveis = await page.evaluate(async () => (await db.from('agendamentos').select('*')).data);
    expect(visiveis.every(a => a.cliente_id === 'u-maria')).toBe(true);
  });

  test('dia bloqueado pela Ju não oferece horários', async ({ page }) => {
    await page.goto('/agendar.html');
    const { util } = await datas(page);
    await servico(page, /^Corte$/).click();
    await page.locator('#ag-barra-acao').click();
    await page.locator(`.ag-dia[data-iso="${util[4]}"]`).click();      // util[4]: dia inteiro bloqueado
    await page.locator('#ag-barra-acao').click();
    await expect(page.locator('#ag-horarios')).toContainText(/.+/);
    await expect(page.locator('.ag-hora')).toHaveCount(0);
  });

  test('duplo clique em Confirmar grava um agendamento só', async ({ page }) => {
    await page.goto('/agendar.html');
    const { util } = await datas(page);
    await servico(page, /^Corte$/).click();
    await page.locator('#ag-barra-acao').click();
    await page.locator(`.ag-dia[data-iso="${util[0]}"]`).click();
    await page.locator('#ag-barra-acao').click();
    await page.locator('.ag-hora').first().click();
    await page.locator('#ag-barra-acao').click();
    await page.evaluate(() => { const b = document.getElementById('ag-barra-acao'); b.click(); b.click(); });
    await expect(page.locator('.confirmacao-titulo')).toBeVisible();
    const daMaria = (await banco(page)).agendamentos.filter(a => a.cliente_id === 'u-maria' && a.data === util[0]);
    expect(daMaria).toHaveLength(1);
  });

  test('se outra cliente pegar o horário antes, avisa e não grava', async ({ page }) => {
    await page.goto('/agendar.html');
    const { util } = await datas(page);
    await servico(page, /^Corte$/).click();
    await page.locator('#ag-barra-acao').click();
    await page.locator(`.ag-dia[data-iso="${util[0]}"]`).click();
    await page.locator('#ag-barra-acao').click();
    await page.locator('.ag-hora', { hasText: '09:00' }).click();
    await page.locator('#ag-barra-acao').click();
    // Enquanto Maria revisa, Ana marca o mesmo horário
    await page.evaluate(dia => {
      const db = JSON.parse(localStorage.__falso_db);
      db.agendamentos.push({ id: 'corrida', cliente_id: 'u-ana', nome_cliente: 'Ana Ribeiro', whatsapp: '', servico_nome: 'Corte', data: dia, horario: '09:00:00', status: 'confirmado' });
      localStorage.__falso_db = JSON.stringify(db);
    }, util[0]);
    await page.locator('#ag-barra-acao').click();
    await expect(page.locator('#ag-alerta')).toBeVisible();
    const daMaria = (await banco(page)).agendamentos.filter(a => a.cliente_id === 'u-maria' && a.data === util[0]);
    expect(daMaria).toHaveLength(0);
  });

  test('data no passado é recusada antes de gravar', async ({ page }) => {
    await page.goto('/agendar.html');
    await expect(page.locator('#secao-form')).toBeVisible();
    const r = await page.evaluate(() => criarAgendamento({ servicoNome: 'Corte', data: '2020-01-07', horario: '09:00' }));
    expect(r).toEqual({ ok: false, erro: 'passado' });
  });

  test('erro de rede ao buscar horários mostra "Tentar de novo"', async ({ page }) => {
    await simulado(page, { __FALSO_ERRO: 'horarios_bloqueados' });
    await page.goto('/agendar.html');
    const { util } = await datas(page);
    await servico(page, /^Corte$/).click();
    await page.locator('#ag-barra-acao').click();
    await page.locator(`.ag-dia[data-iso="${util[0]}"]`).click();
    await page.locator('#ag-barra-acao').click();
    await expect(page.locator('[data-acao="recarregar"]')).toBeVisible();
  });
});

test.describe('Sem login e atalhos', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('mostra o convite para entrar no lugar do formulário', async ({ page }) => {
    await page.goto('/agendar.html');
    await expect(page.locator('#prompt-login')).toBeVisible();
    await expect(page.locator('#secao-form')).toBeHidden();
  });

  test('"Agendar este serviço" na seção Serviços abre o Agendar com o serviço', async ({ page }) => {
    await logadaComo(page, 'maria');
    await page.goto('/index.html#servicos');
    await page.locator('.sv-obra', { hasText: 'Coloração' }).locator('.sv-agendar').click();
    await page.waitForURL(/agendar/);
    await expect(page.locator('#servico')).toHaveValue('Coloração');
  });

  test('"E muito mais" também abre o Agendar com o serviço', async ({ page }) => {
    await logadaComo(page, 'maria');
    await page.goto('/index.html#servicos');
    await page.locator('.sv-mais-item', { hasText: 'Hidratação' }).click();
    await page.waitForURL(/agendar/);
    await expect(page.locator('#servico')).toHaveValue('Hidratação');
  });
});

test.describe('No computador', () => {
  test('agenda pela coluna lateral', async ({ page }) => {
    await logadaComo(page, 'maria');
    await page.goto('/agendar.html');
    const { util } = await datas(page);
    await servico(page, 'Coloração').click();
    await page.locator(`.ag-dia[data-iso="${util[0]}"]`).click();
    await page.locator('.ag-hora').first().click();
    await expect(page.locator('#btn-agendar')).toBeEnabled();
    await page.locator('#btn-agendar').click();
    await expect(page.locator('.confirmacao-titulo')).toBeVisible();
    expect((await banco(page)).agendamentos.some(a => a.cliente_id === 'u-maria' && a.servico_nome === 'Coloração' && a.data === util[0])).toBe(true);
  });
});
