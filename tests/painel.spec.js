// tests/painel.spec.js — Painel da Ju (/painel)
// (Supabase simulado: ver tests/apoio/supabase-falso.js)
import { test, expect, logadaComo, simulado, banco, datas } from './apoio/teste.js';

const confirmar = page => page.locator('#pn-confirma-sim').click();

// Escolhe uma data no calendário do painel, navegando pelos meses
async function noCalendario(page, gatilho, iso) {
  await page.locator(gatilho).click();
  await expect(page.locator('#pn-cal')).toBeVisible();
  for (let i = 0; i < 24 && !(await page.locator(`#pn-cal [data-cal-dia="${iso}"]`).count()); i++) {
    const primeiro = await page.locator('#pn-cal [data-cal-dia]').first().getAttribute('data-cal-dia');
    await page.locator(`#pn-cal [data-cal-mes="${iso < primeiro ? -1 : 1}"]`).click();
  }
  await page.locator(`#pn-cal [data-cal-dia="${iso}"]`).click();
  await expect(page.locator('#pn-cal')).toBeHidden();
}

test.describe('Acesso', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('sem login: só a tela de entrar; o painel nunca aparece e nada é buscado', async ({ page }) => {
    await page.addInitScript(() => {
      window.__viuPainel = false;
      const olhar = () => { const el = document.getElementById('painel-principal'); if (el && !el.hidden && getComputedStyle(el).display !== 'none') window.__viuPainel = true; requestAnimationFrame(olhar); };
      requestAnimationFrame(olhar);
    });
    await page.goto('/painel.html#agenda');
    await expect(page.locator('#tela-login')).toBeVisible();
    expect(await page.evaluate(() => window.__viuPainel)).toBe(false);
    expect(await page.evaluate(() => window.__falso.log.filter(c => !c.startsWith('rpc')))).toEqual([]);
  });

  test('e-mail que não é da Ju é recusado antes de tentar entrar', async ({ page }) => {
    await page.goto('/painel.html');
    await page.fill('#email-login', 'maria@teste.com');
    await page.fill('#senha-login', 'senha123');
    await page.click('#btn-entrar');
    await expect(page.locator('#erro-login')).toContainText('não autorizado');
    await expect(page.locator('#painel-principal')).toBeHidden();
  });

  test('senha errada da Ju mostra erro', async ({ page }) => {
    await page.goto('/painel.html');
    await page.fill('#email-login', 'jrrenzetti@gmail.com');
    await page.fill('#senha-login', 'errada');
    await page.click('#btn-entrar');
    await expect(page.locator('#erro-login')).toBeVisible();
    await expect(page.locator('#painel-principal')).toBeHidden();
  });

  test('Ju entra, cai na tela pedida e consegue sair', async ({ page }) => {
    await page.goto('/painel.html#agenda');
    await page.fill('#email-login', 'jrrenzetti@gmail.com');
    await page.fill('#senha-login', 'senha-ju');
    await page.press('#senha-login', 'Enter');
    await expect(page.locator('#tela-agenda')).toBeVisible();
    await page.locator('.pn-nav-item[data-tela="mais"]').click();
    await page.locator('#tela-mais [data-acao="sair"]').click();
    await expect(page.locator('#tela-login')).toBeVisible();
    await expect(page.locator('#painel-principal')).toBeHidden();
  });

  test('cliente logada não vê o painel', async ({ page }) => {
    await logadaComo(page, 'maria');
    await page.goto('/painel.html');
    await expect(page.locator('#erro-login')).toBeVisible();
    await expect(page.locator('#btn-sair-outra')).toBeVisible();
    await expect(page.locator('#painel-principal')).toBeHidden();
  });

  test('forçar a tela pelo console não mostra dados de clientes', async ({ page }) => {
    await logadaComo(page, 'maria');
    await page.goto('/painel.html#clientes');
    await page.evaluate(() => { document.getElementById('painel-principal').hidden = false; document.body.dataset.estado = 'painel'; window.dispatchEvent(new HashChangeEvent('hashchange')); });
    await page.waitForTimeout(500);
    await expect(page.locator('#clientes-lista')).not.toContainText('Ana Ribeiro');
    await expect(page.locator('#clientes-lista')).not.toContainText('Célia');
  });
});

test.describe('No celular', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  test.beforeEach(async ({ page }) => { await logadaComo(page, 'ju'); });

  test('Hoje: próximo atendimento, agenda proporcional, livres e bloqueio', async ({ page }) => {
    await page.goto('/painel.html#hoje');
    await expect(page.locator('#hoje-linha .pn-tl-bloco')).toHaveCount(3);
    const alturas = await page.$$eval('#hoje-linha .pn-tl-bloco', es => es.map(e => e.getBoundingClientRect().height));
    expect(alturas[0]).toBeLessThan(alturas[1]);                         // 2h < 2h30 < 3h
    expect(alturas[1]).toBeLessThan(alturas[2]);
    await expect(page.locator('#hoje-linha')).toContainText('livre 11h–13h');
    await expect(page.locator('#hoje-linha .pn-tl-bloqueio')).toHaveCount(1);
    await expect(page.locator('#hoje-extras details')).toHaveCount(1);   // cancelados de hoje
    await expect(page.locator('#hoje-proximos .pn-dias-item').first()).toBeVisible();
    expect(page.errosJS).toEqual([]);
  });

  test('Agenda: filtros, detalhe, WhatsApp e Esc', async ({ page }) => {
    await page.goto('/painel.html#agenda');
    await expect(page.locator('#agenda-lista .pn-ag')).toHaveCount(4);
    await expect(page.locator('#agenda-lista .pn-bl')).toHaveCount(1);
    await page.locator('[data-filtro="cancelado"]').click();
    await expect(page.locator('#agenda-lista .pn-ag')).toHaveCount(1);
    await page.locator('[data-filtro="todos"]').click();

    await page.locator('#agenda-lista [data-abrir="a-hoje-1"]').click();
    await expect(page.locator('#pn-folha')).toBeVisible();
    const corpo = page.locator('#pn-folha-corpo');
    await expect(corpo).toContainText('Maria Silva');
    await expect(corpo).toContainText('Coloração');
    await expect(corpo).toContainText('R$ 160');
    await expect(corpo.locator('a[href*="wa.me/5519999998888"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#pn-folha')).toBeHidden();
  });

  test('Agenda: cancelar (com confirmação) e depois excluir', async ({ page }) => {
    await page.goto('/painel.html#agenda');
    await page.locator('#agenda-lista [data-abrir="a-hoje-1"]').click();
    await page.locator('#pn-folha [data-acao="cancelar"]').click();
    await expect(page.locator('#pn-confirma')).toBeVisible();
    await confirmar(page);
    await expect(page.locator('#agenda-lista [data-abrir="a-hoje-1"].pn-ag--cancelado')).toBeVisible();
    await expect.poll(async () => (await banco(page)).agendamentos.find(a => a.id === 'a-hoje-1').status).toBe('cancelado');

    await page.locator('#pn-folha [data-acao="excluir"]').click();
    await page.locator('#pn-confirma [data-confirma="nao"].pn-btn').click();   // desiste
    expect((await banco(page)).agendamentos.some(a => a.id === 'a-hoje-1')).toBe(true);
    await page.locator('#pn-folha [data-acao="excluir"]').click();
    await confirmar(page);
    await expect.poll(async () => (await banco(page)).agendamentos.some(a => a.id === 'a-hoje-1')).toBe(false);
  });

  test('Agenda: cancelar com falha de rede desfaz e avisa', async ({ page }) => {
    await simulado(page, { __FALSO_ERRO: 'agendamentos:update' });
    await page.goto('/painel.html#agenda');
    await page.locator('#agenda-lista [data-abrir="a-hoje-1"]').click();
    await page.locator('#pn-folha [data-acao="cancelar"]').click();
    await confirmar(page);
    await expect(page.locator('#pn-toast')).toContainText('Não foi possível');
    await expect(page.locator('#agenda-lista [data-abrir="a-hoje-1"].pn-ag--cancelado')).toHaveCount(0);
  });

  test('Agenda: semana, setas e calendário', async ({ page }) => {
    await page.goto('/painel.html#agenda');
    const { util } = await datas(page);
    await page.locator('[data-visao="semana"]').click();
    expect(await page.locator('#agenda-lista .pn-grupo-dia').count()).toBeGreaterThan(1);
    await page.locator('[data-visao="dia"]').click();
    await page.locator('[data-mover="1"]').click();
    await expect(page.locator('#agenda-titulo')).toContainText('Amanhã');
    await noCalendario(page, '#agenda-data', util[2]);
    await expect(page.locator('#agenda-lista [data-abrir="a-ana-1"]')).toBeVisible();
  });

  test('Remarcar: só horários livres; grava nova data e guarda a original', async ({ page }) => {
    await page.goto('/painel.html#agenda');
    const { util, hoje } = await datas(page);
    await page.locator('#agenda-lista [data-abrir="a-hoje-2"]').click();     // Corte + Hidratação (2h30)
    await page.locator('#pn-folha [data-acao="remarcar"]').click();
    await page.locator(`#pn-folha [data-remarcar-dia="${util[3]}"]`).click(); // Célia 14:00 (1h30)
    const horas = await page.locator('#pn-folha [data-remarcar-hora]').evaluateAll(es => es.map(e => e.dataset.remarcarHora));
    expect(horas).toContain('09:00');
    expect(horas).toContain('16:00');
    expect(horas).not.toContain('12:00');
    expect(horas).not.toContain('14:00');
    expect(horas).not.toContain('15:30');
    await page.locator('#pn-folha [data-remarcar-hora="09:00"]').click();
    await page.locator('#pn-folha [data-acao="remarcar-salvar"]').click();
    if (await page.locator('#pn-confirma').isVisible()) await confirmar(page);
    await expect.poll(async () => (await banco(page)).agendamentos.find(a => a.id === 'a-hoje-2').data).toBe(util[3]);
    const ag = (await banco(page)).agendamentos.find(a => a.id === 'a-hoje-2');
    expect(ag).toMatchObject({ horario: '09:00:00', data_original: hoje, horario_original: '13:00:00' });

    // Dia bloqueado inteiro não oferece horários; "Outra data" usa o calendário
    await page.locator('#pn-folha [data-acao="remarcar"]').click();
    await page.locator(`#pn-folha [data-remarcar-dia="${util[4]}"]`).click();
    await expect(page.locator('#pn-folha [data-remarcar-hora]')).toHaveCount(0);
    await noCalendario(page, '#pn-folha [data-acao="remarcar-data"]', util[6]);
    await expect(page.locator('#pn-folha [data-remarcar-hora]').first()).toBeVisible();
  });

  test('Bloquear horários, desfazer, dia inteiro, remover e remover todos', async ({ page }) => {
    await page.goto('/painel.html#bloquear');
    const { util } = await datas(page);
    const doDia = async dia => (await banco(page)).horarios_bloqueados.filter(b => b.data === dia);

    await page.locator(`#bloq-faixa [data-bloq-dia="${util[0]}"]`).click();
    await page.locator('#bloq-horarios [data-bloq-hora="15:00"]').click();
    await page.locator('#bloq-horarios [data-bloq-hora="15:30"]').click();
    await page.fill('#bloq-motivo', 'Almoço');
    await expect(page.locator('#btn-bloquear')).toContainText('2');
    await page.locator('#btn-bloquear').click();
    await expect.poll(async () => (await doDia(util[0])).length).toBe(2);
    expect((await doDia(util[0])).every(b => b.motivo === 'Almoço' && !b.dia_inteiro)).toBe(true);
    await page.locator('#pn-toast .pn-toast-acao').click();                  // Desfazer
    await expect.poll(async () => (await doDia(util[0])).length).toBe(0);

    await page.locator(`#bloq-faixa [data-bloq-dia="${util[1]}"]`).click();  // Maria às 10:00
    await expect(page.locator('#bloq-aviso')).toContainText('atendimento');
    await page.locator('[data-modo="dia"]').click();
    await page.locator('#btn-bloquear').click();
    if (await page.locator('#pn-confirma').isVisible()) await confirmar(page);
    await expect.poll(async () => (await doDia(util[1])).map(b => b.dia_inteiro)).toEqual([true]);

    await page.locator('#tela-bloquear [data-remover-bloq]').first().click();
    await expect(page.locator('#pn-confirma')).toBeVisible();
    await confirmar(page);
    await expect.poll(async () => (await doDia(util[1])).length).toBe(0);

    await page.locator('#btn-remover-todos').click();
    await confirmar(page);
    await expect.poll(async () => (await banco(page)).horarios_bloqueados.length).toBe(0);
    expect(page.errosJS).toEqual([]);
  });

  test('Bloquear: calendário recusa dia passado e dia fechado', async ({ page }) => {
    await page.goto('/painel.html#bloquear');
    const { d, util } = await datas(page);
    const ontem = d[19];
    const segunda = d.slice(21).find(x => new Date(x + 'T12:00:00Z').getUTCDay() === 1);
    const antes = await page.locator('#bloq-dia-texto').textContent();
    await page.locator('#bloquear-data').click();
    for (const dia of [ontem, segunda]) {
      const b = page.locator(`#pn-cal [data-cal-dia="${dia}"]`);
      if (await b.count()) await b.click({ force: true });
    }
    await expect(page.locator('#pn-cal')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#bloq-dia-texto')).toHaveText(antes);
    await noCalendario(page, '#bloquear-data', util[5]);
    await expect(page.locator(`#bloq-faixa [data-bloq-dia="${util[5]}"].sel`)).toBeVisible();
  });

  test('Clientes: lista sem a Ju, busca e histórico', async ({ page }) => {
    await page.goto('/painel.html#clientes');
    await expect(page.locator('#clientes-lista .pn-cli')).toHaveCount(3);
    await expect(page.locator('#clientes-lista')).not.toContainText('jrrenzetti');
    await page.fill('#clientes-busca', 'celia');                          // sem acento
    await expect(page.locator('#clientes-lista .pn-cli')).toHaveCount(1);
    await page.fill('#clientes-busca', '97777');                          // pelo WhatsApp
    await expect(page.locator('#clientes-lista .pn-cli')).toHaveCount(1);
    await page.locator('#clientes-lista .pn-cli').click();
    await expect(page.locator('#pn-folha-corpo [data-abrir]')).toHaveCount(2);
    await page.fill('#clientes-busca', 'zzz');
    await expect(page.locator('#clientes-lista .pn-vazio')).toBeVisible();
  });

  test('Resumo e Histórico', async ({ page }) => {
    await page.goto('/painel.html#resumo');
    const resumo = page.locator('#dados-conteudo');
    await expect(resumo).toContainText('atendimentos realizados');
    await expect(resumo).toContainText('clientes atendidas');
    await expect(resumo).toContainText('cancelamento');
    await expect(resumo).not.toContainText(/receita|faturamento|lucro/i);
    expect(await page.locator('#dados-conteudo .pn-barras li').count()).toBeGreaterThan(0);

    await page.locator('#dados-conteudo [data-hist="cancelado"]').click();
    await expect(page).toHaveURL(/#historico/);
    await expect(page.locator('#hist-lista .pn-ag').first()).toBeVisible();
    await expect(page.locator('#hist-lista .pn-ag:not(.pn-ag--cancelado)')).toHaveCount(0);

    await page.locator('[data-periodo="ano"]').click();
    await page.locator('[data-hstatus="todos"]').click();
    const total = await page.locator('#hist-lista .pn-ag').count();
    await page.fill('#hist-busca', 'hidrat');
    await expect.poll(() => page.locator('#hist-lista .pn-ag').count()).toBeLessThan(total);
  });

  test('erro de rede mostra "Tentar de novo" e recupera', async ({ page }) => {
    await simulado(page, { __FALSO_ERRO: 'agendamentos' });
    await page.goto('/painel.html#agenda');
    await expect(page.locator('#agenda-lista [data-acao="recarregar"]')).toBeVisible();
    await page.evaluate(() => { window.__FALSO_ERRO = null; });
    await page.locator('#agenda-lista [data-acao="recarregar"]').click();
    await expect(page.locator('#agenda-lista .pn-ag').first()).toBeVisible();
  });
});

test.describe('No computador', () => {
  test.beforeEach(async ({ page }) => { await logadaComo(page, 'ju'); });

  test('barra lateral e detalhe ao lado da lista', async ({ page }) => {
    await page.goto('/painel.html#agenda');
    await expect(page.locator('.pn-nav-item[data-tela="historico"]')).toBeVisible();
    await page.locator('#agenda-lista [data-abrir="a-hoje-3"]').click();
    await expect(page.locator('#pn-folha')).toBeHidden();
    await expect(page.locator('#agenda-lado')).toContainText('Célia Andrade');
    await expect(page.locator('#agenda-lado')).toContainText('Chegar 10 min antes');
  });

  test('#mais vira Resumo no computador', async ({ page }) => {
    await page.goto('/painel.html#mais');
    await expect(page.locator('#tela-resumo')).toBeVisible();
  });
});

test.describe('Telas e toque', () => {
  for (const largura of [360, 390, 430, 768, 1280]) {
    test(`${largura}px: sem rolagem horizontal e alvos de toque ≥ 44px`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: largura < 900 ? 844 : 900 });
      await logadaComo(page, 'ju');
      const problemas = [];
      for (const tela of ['hoje', 'agenda', 'bloquear', 'clientes', 'resumo', 'historico', 'mais']) {
        await page.goto(`/painel.html#${tela}`);
        await page.locator(`#tela-${tela === 'mais' && largura >= 900 ? 'resumo' : tela}`).waitFor();
        await page.waitForTimeout(300);
        const largo = await page.evaluate(() => document.documentElement.scrollWidth);
        if (largo > largura) problemas.push(`${tela}: rolagem horizontal (${largo}px)`);
        const pequenos = await page.evaluate(() => [...document.querySelectorAll('.pn-app button, .pn-app a, .pn-app input, .pn-app summary')]
          .filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height && (r.width < 44 || r.height < 44); })
          .map(e => `${String(e.className).split(' ')[0] || e.tagName}:${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
        if (pequenos.length) problemas.push(`${tela}: ${[...new Set(pequenos)].join(', ')}`);
      }
      expect(problemas).toEqual([]);
      expect(page.errosJS).toEqual([]);
    });
  }
});
