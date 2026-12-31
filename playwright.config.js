const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  use: {
    baseURL: 'http://127.0.0.1:8765',
    viewport: { width: 390, height: 844 },
    timezoneId: 'Europe/Paris',
    serviceWorkers: 'block',
  },
  projects: [
    { name: 'desktop' },
    { name: 'touch', use: { isMobile: true, hasTouch: true } },
  ],
  webServer: {
    command: 'python3 -m http.server 8765 --bind 127.0.0.1',
    url: 'http://127.0.0.1:8765',
  },
});
