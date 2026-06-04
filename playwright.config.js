// playwright.config.js — Configuração do Playwright para o projeto Ju Rosa
// BaseURL usa o Live Server do VS Code (porta 5500).
// Se o servidor rodar em outra porta, ajuste baseURL abaixo.

import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  fullyParallel: false, // Testes de agendamento dependem de estado do banco — rodar sequencialmente
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: 'html',

  use: {
    baseURL: 'http://127.0.0.1:5500',
    trace: 'on-first-retry',
    headless: true,
    screenshot: 'only-on-failure',
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
