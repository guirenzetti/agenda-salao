// playwright.config.js — Testes do Ju Rosa
// Todos os testes usam um Supabase SIMULADO (tests/apoio/supabase-falso.js)
// e um servidor local próprio (tests/apoio/servidor.cjs): nenhum teste
// acessa o banco de produção nem a internet. Rodar: npm test

import { defineConfig, devices } from '@playwright/test';

const PORTA = 5510;

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.js',
  fullyParallel: true,          // cada teste tem seu próprio banco simulado
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],

  use: {
    baseURL: `http://127.0.0.1:${PORTA}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
  },

  webServer: {
    command: `node tests/apoio/servidor.cjs ${PORTA}`,
    url: `http://127.0.0.1:${PORTA}/index.html`,
    reuseExistingServer: !process.env.CI,
  },

  // Cada arquivo escolhe a tela (celular 390px ou computador 1280px) com test.use
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } },
  ],
});
