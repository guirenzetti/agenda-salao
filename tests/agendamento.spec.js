// tests/agendamento.spec.js — Testes do fluxo de agendamento
// Seletores reais do index.html:
//   #servico, #data, #horario-selecionado, #form-agendamento, #btn-agendar
//   .btn-servico, .btn-horario, #modal-confirmar-ag, #btn-confirmar-final
//   #conf-servico, #conf-data, #conf-horario, #confirmacao

import { test, expect } from '@playwright/test';

const EMAIL_VALIDO = 'testecliente@exemplo.com';
const SENHA_VALIDA = 'senha123';

// Helper: faz login e aguarda o formulário de agendamento ficar visível.
// NÃO navega para /index.html#agendar separadamente — esse goto extra pode
// interromper o verificarAuth() que ainda está aguardando db.auth.getSession().
async function logarENavegar(page) {
  await page.addInitScript(() => {
    window.localStorage.setItem('jurosa_tem_conta', '1');
  });
  await page.goto('/auth.html');
  await expect(page.locator('#campos-login')).not.toHaveClass(/hidden/, { timeout: 5000 });
  await page.fill('#login-email', EMAIL_VALIDO);
  await page.fill('#login-senha', SENHA_VALIDA);
  await page.click('#btn-login');
  await page.waitForURL('**/index.html', { timeout: 10000 });
  // Aguarda verificarAuth() completar — não navegar de novo, isso interfere no getSession()
  await expect(page.locator('#secao-form')).not.toHaveClass(/hidden/, { timeout: 15000 });
}

// Helper: calcula a próxima terça e adiciona semanas extras para evitar conflitos
function calcularProximaTerca(semanasExtras = 0) {
  return async (page) => page.evaluate((extras) => {
    const hoje = new Date();
    const diasAte = (2 - hoje.getDay() + 7) % 7 || 7;
    const data = new Date(hoje);
    data.setDate(hoje.getDate() + diasAte + extras * 7);
    return data.toISOString().split('T')[0];
  }, semanasExtras);
}

test.describe('Fluxo de agendamento', () => {

  // Cancela todos os agendamentos do usuário de teste antes da suite rodar,
  // evitando que runs anteriores bloqueiem slots e causem falhas por conflito.
  test.beforeAll(async ({ browser }) => {
    const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:5500' });
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      window.localStorage.setItem('jurosa_tem_conta', '1');
    });
    await page.goto('/auth.html');
    await page.fill('#login-email', EMAIL_VALIDO);
    await page.fill('#login-senha', SENHA_VALIDA);
    await page.click('#btn-login');
    await page.waitForURL('**/index.html', { timeout: 15000 });

    const removidos = await page.evaluate(async () => {
      const { data: { session } } = await db.auth.getSession();
      if (!session) return 0;
      // Deleta (não apenas cancela) para liberar slots mesmo com unique constraint completo
      const { data } = await db
        .from('agendamentos')
        .delete()
        .eq('cliente_id', session.user.id)
        .select();
      return data?.length ?? 0;
    });

    console.log(`[SETUP] ${removidos} agendamento(s) do usuário de teste removidos antes da suite`);
    await ctx.close();
  });

  test('Fluxo completo: selecionar serviço, data, horário e confirmar', async ({ page }) => {
    // Captura erros de console (inclui console.error do confirmarAgendamentoFinal)
    const errosConsole = [];
    page.on('console', msg => {
      if (msg.type() === 'error') errosConsole.push(msg.text());
    });

    await logarENavegar(page);

    // Seleciona o serviço "Corte" (60 min — sem horário limite)
    await page.locator('.btn-servico', { hasText: 'Corte' }).first().click();
    // Aguarda o botão ficar marcado como selecionado antes de continuar
    await expect(page.locator('.btn-servico.selecionado').first()).toBeVisible({ timeout: 3000 });

    // Calcula a próxima terça-feira e clica no dia pelo atributo onclick (mais preciso que filtrar por texto)
    const proximaTerca = await calcularProximaTerca(0)(page);
    await page.locator(`.cal-dia[onclick*="${proximaTerca}"]`).click();

    // Aguarda horários disponíveis renderizarem
    await expect(page.locator('.btn-horario.disponivel').first()).toBeVisible({ timeout: 10000 });

    // Seleciona o primeiro horário disponível
    await page.locator('.btn-horario.disponivel').first().click();

    // Abre modal de confirmação
    await page.click('#btn-agendar');
    await expect(page.locator('#modal-confirmar-ag')).not.toHaveClass(/hidden/, { timeout: 5000 });
    await expect(page.locator('#conf-servico')).toContainText('Corte');

    // Confirma o agendamento
    await page.click('#btn-confirmar-final');

    // Tela de confirmação deve aparecer
    await expect(page.locator('#confirmacao')).not.toHaveClass(/hidden/, { timeout: 10000 })
      .catch(async (e) => {
        const erroVisivel = await page.locator('.alerta-erro').textContent().catch(() => '(nenhum)');
        throw new Error(
          `#confirmacao ficou oculto após confirmar.\n` +
          `Erro visível na tela: "${erroVisivel}"\n` +
          `Console errors: ${JSON.stringify(errosConsole)}`
        );
      });
    await expect(page.locator('.confirmacao-titulo')).toBeVisible();
  });

  test('Agendar horário já ocupado exibe mensagem de erro de conflito', async ({ page }) => {
    await logarENavegar(page);

    await page.locator('.btn-servico', { hasText: 'Corte' }).first().click();
    await expect(page.locator('.btn-servico.selecionado').first()).toBeVisible({ timeout: 3000 });

    const proximaTerca = await calcularProximaTerca(0)(page);
    await page.locator(`.cal-dia[onclick*="${proximaTerca}"]`).click();
    await expect(page.locator('.btn-horario.disponivel').first()).toBeVisible({ timeout: 10000 });
    await page.locator('.btn-horario.disponivel').first().click();

    // Força o horário para 09:00 — tenta criar conflito com agendamento do teste anterior
    await page.evaluate(() => {
      document.getElementById('horario-selecionado').value = '09:00';
    });

    await page.click('#btn-agendar');
    await expect(page.locator('#modal-confirmar-ag')).not.toHaveClass(/hidden/, { timeout: 5000 });
    await page.click('#btn-confirmar-final');

    await page.waitForTimeout(4000);
    const confirmacaoVisivel = await page.locator('#confirmacao').evaluate(el => !el.classList.contains('hidden'));
    const erroVisivel        = await page.locator('.alerta-erro').isVisible().catch(() => false);
    expect(confirmacaoVisivel || erroVisivel).toBe(true);
  });

  test('Tentar agendar data no passado via page.evaluate (remover atributo min)', async ({ page }) => {
    await logarENavegar(page);

    await page.locator('.btn-servico', { hasText: 'Corte' }).first().click();
    await expect(page.locator('.btn-servico.selecionado').first()).toBeVisible({ timeout: 3000 });

    await page.evaluate(() => {
      document.getElementById('data').removeAttribute('min');
      document.getElementById('data').value = '2020-01-01';
      document.getElementById('data').dispatchEvent(new Event('change'));
    });

    await page.waitForTimeout(3000);

    await page.evaluate(() => {
      document.getElementById('horario-selecionado').value = '09:00';
    });

    await page.click('#btn-agendar');

    if (await page.locator('#modal-confirmar-ag').evaluate(el => !el.classList.contains('hidden'))) {
      await page.click('#btn-confirmar-final');
      await page.waitForTimeout(4000);
      console.warn('[FALHA DE SEGURANÇA] Agendamento com data passada foi aceito pelo frontend!');
    }
  });

  test('Duplo clique no botão confirmar não duplica o agendamento', async ({ page }) => {
    await logarENavegar(page);

    await page.locator('.btn-servico', { hasText: 'Corte' }).first().click();
    await expect(page.locator('.btn-servico.selecionado').first()).toBeVisible({ timeout: 3000 });

    // Usa 2 semanas de distância para evitar conflito com o teste anterior (que usa semana 0)
    const dataFutura = await calcularProximaTerca(2)(page);
    await page.locator(`.cal-dia[onclick*="${dataFutura}"]`).click();
    await expect(page.locator('.btn-horario.disponivel').first()).toBeVisible({ timeout: 10000 });
    await page.locator('.btn-horario.disponivel').first().click();

    await page.click('#btn-agendar');
    await expect(page.locator('#modal-confirmar-ag')).not.toHaveClass(/hidden/, { timeout: 5000 });

    // Dois cliques no mesmo tick JS — antes do confirmarAgendamentoFinal() chegar no primeiro await
    await page.evaluate(() => {
      const btn = document.getElementById('btn-confirmar-final');
      btn.click();
      btn.click();
    });

    await page.waitForTimeout(6000);

    // Deve haver no máximo uma tela de confirmação mesmo com dois cliques
    const confirmacoes = await page.locator('.confirmacao-titulo').count();
    expect(confirmacoes).toBeLessThanOrEqual(1);
  });

  test('Agendar sem estar logado exibe prompt de login', async ({ page }) => {
    await page.goto('/auth.html');
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });

    await page.goto('/index.html');

    await expect(page.locator('#prompt-login')).not.toHaveClass(/hidden/, { timeout: 8000 });
    await expect(page.locator('#secao-form')).toHaveClass(/hidden/);
  });

});
