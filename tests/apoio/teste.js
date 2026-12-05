// tests/apoio/teste.js — base de todos os testes
// • Injeta o Supabase simulado (supabase-falso.js) antes dos scripts da página.
// • Corta TODA requisição que não seja ao servidor local: impossível tocar
//   o banco real (supabase.co) ou depender de internet (CDNs, fontes).
// • Junta erros de JavaScript da página em page.errosJS.
import { test as base, expect } from '@playwright/test';
import path from 'node:path';

// O Playwright converte os testes para CommonJS: __dirname existe aqui
const FALSO = path.join(__dirname, 'supabase-falso.js');

export const test = base.extend({
  page: async ({ page }, use) => {
    page.errosJS = [];
    page.foraDoServidor = [];
    page.on('pageerror', e => page.errosJS.push(e.message));
    await page.route(url => !/^http:\/\/127\.0\.0\.1:\d+\//.test(url.href), rota => {
      page.foraDoServidor.push(rota.request().url());
      return rota.abort();
    });
    await page.addInitScript({ path: FALSO });
    await use(page);
  },
});

/** Entra logada antes de abrir a página: 'maria' | 'ana' | 'celia' | 'ju'. */
export async function logadaComo(page, quem) {
  await page.addInitScript(q => { window.__FALSO_SESSAO = q; localStorage.setItem('jurosa_tem_conta', '1'); }, quem);
}

/** Opções extras do simulado (erro forçado, lentidão, dados a mais). */
export async function simulado(page, opcoes) {
  await page.addInitScript(o => Object.assign(window, o), opcoes);
}

/** Estado atual do banco simulado. */
export const banco = page => page.evaluate(() => JSON.parse(localStorage.getItem('__falso_db') || 'null'));

/** Datas do cenário: hoje, d(n) dias a partir de hoje, util(n) n-ésimo dia de funcionamento. */
export const datas = page => page.evaluate(() => ({
  hoje: window.__falso.hoje,
  d: [...Array(60)].map((_, i) => window.__falso.d(i - 20)),          // d[20] = hoje
  util: [...Array(10)].map((_, i) => window.__falso.util(i + 1)),     // util[0] = 1º dia útil
}));

export { expect };
