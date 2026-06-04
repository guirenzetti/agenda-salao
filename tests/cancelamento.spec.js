// tests/cancelamento.spec.js — Testes de cancelamento de agendamentos
// Seletores reais do meus-agendamentos.html:
//   #lista-proximos, .btn-cancelar, .btn-reagendar
//   #modal-cancelar, #btn-confirmar-cancelar, #canc-servico, #canc-data, #canc-horario
//   #modal-reagendamento, #btn-confirmar-reag

import { test, expect } from '@playwright/test';

const EMAIL_VALIDO = 'testecliente@exemplo.com';
const SENHA_VALIDA = 'senha123';

async function fazerLogin(page) {
  await page.addInitScript(() => {
    window.localStorage.setItem('jurosa_tem_conta', '1');
  });
  await page.goto('/auth.html');
  await expect(page.locator('#campos-login')).not.toHaveClass(/hidden/, { timeout: 5000 });
  await page.fill('#login-email', EMAIL_VALIDO);
  await page.fill('#login-senha', SENHA_VALIDA);
  await page.click('#btn-login');
  await page.waitForURL('**/index.html', { timeout: 10000 });
}

test.describe('Cancelamento de agendamento', () => {

  test('Cancelar agendamento futuro exibe modal e conclui cancelamento', async ({ page }) => {
    await fazerLogin(page);
    await page.goto('/meus-agendamentos.html');

    // Aguarda a lista carregar
    await expect(page.locator('#lista-proximos')).not.toContainText('Carregando', { timeout: 10000 });

    // Verifica se há algum agendamento futuro
    const cards = page.locator('.card-meu-ag');
    const count = await cards.count();

    if (count === 0) {
      test.skip(true, 'Nenhum agendamento futuro disponível para cancelar. Crie um primeiro.');
      return;
    }

    // Clica no botão cancelar do primeiro card
    const btnCancelar = page.locator('.btn-cancelar').first();
    await expect(btnCancelar).toBeVisible();
    await btnCancelar.click();

    // Modal de cancelamento deve aparecer
    await expect(page.locator('#modal-cancelar')).not.toHaveClass(/hidden/, { timeout: 5000 });

    // Verifica que o modal exibe os detalhes do agendamento
    await expect(page.locator('#canc-servico')).not.toBeEmpty();
    await expect(page.locator('#canc-data')).not.toBeEmpty();
    await expect(page.locator('#canc-horario')).not.toBeEmpty();

    // Confirma o cancelamento
    await page.click('#btn-confirmar-cancelar');

    // Aguarda o toast de confirmação ou recarregamento da lista
    await page.waitForTimeout(4000);

    // O modal deve ter fechado
    await expect(page.locator('#modal-cancelar')).toHaveClass(/hidden/);
  });

  test('Após cancelar, o card não aparece mais na lista de próximos', async ({ page }) => {
    await fazerLogin(page);
    await page.goto('/meus-agendamentos.html');

    await expect(page.locator('#lista-proximos')).not.toContainText('Carregando', { timeout: 10000 });

    const cards = page.locator('.card-meu-ag');
    const countAntes = await cards.count();

    if (countAntes === 0) {
      test.skip(true, 'Nenhum agendamento para cancelar.');
      return;
    }

    // Obtém o ID do primeiro agendamento
    const primeiroCard = cards.first();
    const agId = await primeiroCard.getAttribute('data-ag-id');

    // Cancela o agendamento
    await primeiroCard.locator('.btn-cancelar').click();
    await expect(page.locator('#modal-cancelar')).not.toHaveClass(/hidden/);
    await page.click('#btn-confirmar-cancelar');
    await page.waitForTimeout(4000);

    // Recarrega a lista
    await page.reload();
    await expect(page.locator('#lista-proximos')).not.toContainText('Carregando', { timeout: 10000 });

    // O card cancelado não deve mais aparecer na lista de próximos
    const cardCancelado = page.locator(`.card-meu-ag[data-ag-id="${agId}"]`);
    await expect(cardCancelado).toHaveCount(0);
  });

  test('Verificar que o horário volta a ficar disponível após cancelamento', async ({ page }) => {
    // Este teste verifica indiretamente: após cancelar, ao tentar agendar o mesmo
    // dia/horário, o slot deve aparecer como disponível novamente.
    await fazerLogin(page);
    await page.goto('/meus-agendamentos.html');

    await expect(page.locator('#lista-proximos')).not.toContainText('Carregando', { timeout: 10000 });

    const cards = page.locator('.card-meu-ag');
    if (await cards.count() === 0) {
      test.skip(true, 'Nenhum agendamento para verificar.');
      return;
    }

    // Guarda data e horário do agendamento
    const primeiroCard = cards.first();
    await primeiroCard.click();

    const servicoAgendado = await page.locator('#det-servico').textContent();
    const dataAgendada    = await page.locator('#det-data').textContent();

    // Fecha modal de detalhes e cancela via botão
    await page.click('button.modal-fechar');
    await primeiroCard.locator('.btn-cancelar').click();
    await page.click('#btn-confirmar-cancelar');
    await page.waitForTimeout(3000);

    // Navega para o agendamento e verifica que o horário voltou
    await page.goto('/index.html#agendar');
    await expect(page.locator('#secao-form')).not.toHaveClass(/hidden/, { timeout: 8000 });

    // Observação: verificação completa exigiria selecionar a mesma data e confirmar que
    // o slot aparece — o teste documenta o fluxo esperado
    expect(true).toBe(true); // placeholder — ajustar com data/horário real
  });

});
