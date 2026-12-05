// tests/cancelamento.spec.js — Meus agendamentos: listar, cancelar e reagendar
// (Supabase simulado: ver tests/apoio/supabase-falso.js)
import { test, expect, logadaComo, banco, datas } from './apoio/teste.js';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test.beforeEach(async ({ page }) => {
  await logadaComo(page, 'maria');
});

test('lista só os próximos agendamentos da própria cliente', async ({ page }) => {
  await page.goto('/meus-agendamentos.html');
  const cards = page.locator('#lista-proximos .card-meu-ag');
  await expect(cards).toHaveCount(1);                                   // só o futuro da Maria
  await expect(cards.first()).toHaveAttribute('data-ag-id', 'a-maria-1');
  await expect(page.locator('#lista-proximos')).not.toContainText('Ana');
  expect(page.errosJS).toEqual([]);
});

test('cancelar pede confirmação, grava e tira o card dos próximos', async ({ page }) => {
  await page.goto('/meus-agendamentos.html');
  await page.locator('.card-meu-ag .btn-cancelar').first().click();
  await expect(page.locator('#btn-confirmar-cancelar')).toBeVisible();
  await page.click('#btn-confirmar-cancelar');
  await expect(page.locator('#lista-proximos .card-meu-ag')).toHaveCount(0);
  const ag = (await banco(page)).agendamentos.find(a => a.id === 'a-maria-1');
  expect(ag.status).toBe('cancelado');
});

test('depois de cancelar, o horário volta a ficar livre no Agendar', async ({ page }) => {
  await page.goto('/meus-agendamentos.html');
  const { util } = await datas(page);                                   // a-maria-1: util[1] às 10:00 (Corte)
  await page.locator('.card-meu-ag .btn-cancelar').first().click();
  await page.click('#btn-confirmar-cancelar');
  await expect(page.locator('#lista-proximos .card-meu-ag')).toHaveCount(0);

  await page.goto('/agendar.html');
  await page.locator('.ag-item', { has: page.locator('.ag-item-nome', { hasText: /^Corte$/ }) }).first().locator('.ag-item-btn').click();
  await page.locator('#ag-barra-acao').click();
  await page.locator(`.ag-dia[data-iso="${util[1]}"]`).click();
  await page.locator('#ag-barra-acao').click();
  await expect(page.locator('.ag-hora', { hasText: '10:00' })).toBeVisible();
});

test('reagendar grava a nova data e guarda a original', async ({ page }) => {
  await page.goto('/meus-agendamentos.html');
  const { util } = await datas(page);
  await page.locator('.card-meu-ag .btn-reagendar').first().click();
  await page.evaluate(d => selecionarDataReag(d), util[3]);
  await page.locator('#horarios-reag .btn-horario').first().click();
  await page.click('#btn-confirmar-reag');
  await expect(page.locator('#horarios-reag')).toBeHidden();
  const ag = (await banco(page)).agendamentos.find(a => a.id === 'a-maria-1');
  expect(ag.data).toBe(util[3]);
  expect(ag.data_original).toBe(util[1]);
  expect(ag.horario_original).toBe('10:00:00');
});

test('não consegue cancelar agendamento de outra cliente, nem forçando pelo console', async ({ page }) => {
  await page.goto('/meus-agendamentos.html');
  await expect(page.locator('#lista-proximos .card-meu-ag')).toHaveCount(1);
  const r = await page.evaluate(async () => {
    const { data, error } = await db.from('agendamentos').update({ status: 'cancelado' }).eq('id', 'a-ana-1').select();
    return { linhas: data?.length ?? 0, error };
  });
  expect(r.linhas).toBe(0);                                              // a regra de acesso não deixa ver nem alterar
  const ag = (await banco(page)).agendamentos.find(a => a.id === 'a-ana-1');
  expect(ag.status).toBe('confirmado');
});
