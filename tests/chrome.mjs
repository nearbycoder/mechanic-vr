import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
export async function chromiumTest(fn, options = {}) {
  const server = process.env.BASE_URL ? null : await serve();
  const url = process.env.BASE_URL
    ? new URL('./', process.env.BASE_URL.replace(/\/?$/, '/')).href
    : 'http://127.0.0.1:' + server.address().port + '/';
  const executablePath =
    process.env.CHROME_PATH ||
    [
      '/opt/google/chrome/chrome',
      '/usr/bin/google-chrome',
      '/usr/bin/chromium',
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    ].find((p) => existsSync(p));
  const errors = [];
  const gpu =
    process.env.CHROME_GPU === 'vulkan'
      ? [
          '--ignore-gpu-blocklist',
          '--enable-gpu',
          '--use-gl=angle',
          '--enable-features=Vulkan',
          '--use-angle=vulkan',
          '--disable-vulkan-surface',
        ]
      : ['--enable-unsafe-swiftshader'];
  let browser;
  try {
    browser = await chromium.launch({
      executablePath,
      headless: true,
      args: ['--no-sandbox', ...gpu, '--enable-webgl', '--disable-dev-shm-usage', ...(options.args || [])],
    });
    const page = await browser.newPage({
      viewport: options.viewport || { width: 1366, height: 768 },
      ...options.page,
    });
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
      if (['error', 'warning'].includes(m.type())) console.error(m.text().slice(0, 1200));
    });
    page.on('pageerror', (e) => {
      errors.push(e);
      console.error(e);
    });
    page.setDefaultTimeout(15000);
    await fn({ browser, page, url, errors });
    if (errors.length) throw Error(errors.length + ' browser errors');
  } finally {
    await browser?.close();
    server?.close();
  }
}
