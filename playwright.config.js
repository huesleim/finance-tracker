const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { locale: 'pt-BR', timezoneId: 'America/Fortaleza', screenshot: 'only-on-failure', trace: 'retain-on-failure' },
  projects: [{ name: 'celular', use: { ...devices['Pixel 7'] } }]
});
