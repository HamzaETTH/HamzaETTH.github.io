#!/usr/bin/env node
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    for (const [width, height] of [[1280, 800], [390, 844], [844, 390]]) {
      const isMobile = width < 1000;
      const page = await browser.newPage({
        viewport: { width, height }, isMobile, hasTouch: isMobile, deviceScaleFactor: isMobile ? 2 : 1
      });
      const errors = [];
      page.setDefaultTimeout(7000);
      page.on('pageerror', e => errors.push(e.message));
      await page.route('https://stats.hamzae.com/**', route => route.fulfill({ body: '' }));
      await page.goto(process.argv[2], { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.particleInstance?._adaptiveLineDetailController);
      const checkPosition = async visible => {
        await page.waitForFunction(visible => {
          const rect = document.querySelector('#tp-container').getBoundingClientRect();
          const overlay = document.querySelector('.performance-overlay');
          const stats = overlay.getBoundingClientRect();
          return rect.bottom <= innerHeight && rect.right <= innerWidth && (visible ?
            stats.height > 12 && overlay.textContent.includes('FPS') && rect.top - stats.bottom >= 7 &&
              rect.top - stats.bottom < 10 : !stats.height && rect.top === 12);
        }, visible);
        return page.locator('#tp-container').evaluate(node => node.offsetTop);
      };
      await checkPosition(false);
      await page.keyboard.press('p');
      await checkPosition(true);
      await page.keyboard.press('c');
      await page.waitForFunction(() => window.particleSettingsUi);
      const top = await checkPosition(true);
      const scope = page.locator('#tp-container');
      const row = text => scope.locator('.tp-lblv').filter({ hasText: text });
      const toggle = text => row(text).locator('input[type=checkbox]').locator('..').click();
      const tab = name => scope.getByRole('button', { name, exact: true });
      const speed = row(/^Speed$/);
      await speed.waitFor({ state: 'visible' });
      assert.equal(await tab('Advanced').count(), 0);
      assert.equal(await row('Grid Effect').isVisible(), false);
      assert.equal(await row('Adaptive Line Detail').isVisible(), false);
      assert.equal(await row('Auto Line Detail').isVisible(), true);
      await toggle('Advanced Settings');
      await row('Grid Effect').waitFor({ state: 'visible' });
      assert.equal(await row('Adaptive Line Detail').isVisible(), true);
      await toggle('Grid Effect');
      await tab('Advanced').click();
      await row('Boundary Mode').waitFor({ state: 'visible' });
      await toggle('Advanced Settings');
      await speed.waitFor({ state: 'visible' });
      assert.equal(await tab('Advanced').count(), 0);
      assert.equal(await page.evaluate(() => window.particleInstance.options.cellularLineClusters), true);
      await toggle('Performance Overlay');
      await checkPosition(false);
      await toggle('Performance Overlay');
      await checkPosition(true);
      await scope.locator('.particle-controls-launcher').click();
      await checkPosition(true);
      await page.keyboard.press('p');
      await checkPosition(false);
      assert.deepEqual(errors, []);
      console.log({ width, height, panelTop: top, restoredTop: 12 });
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
