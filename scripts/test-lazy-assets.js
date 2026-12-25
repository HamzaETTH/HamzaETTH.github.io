#!/usr/bin/env node
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const url = process.argv[2];
const origin = new URL(url).origin;

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const seen = [], errors = [];
  try {
    const page = await browser.newPage();
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', r => {
      const u = new URL(r.request().url());
      if (u.hostname === 'stats.hamzae.com') return r.fulfill({ body: '', contentType: 'application/javascript' });
      if (u.origin !== origin) {
        errors.push('Third-party request ' + u.href);
        return r.abort();
      }
      seen.push(u.pathname);
      return r.continue();
    });
    const count = fragment => seen.filter(s => s.includes(fragment)).length;
    await page.goto(url);
    await page.waitForFunction(() => window.hotkeyManager?.handlers.has('b'));
    assert.equal(count('Benchmark') + count('GravityWellPresets') + count('tweakpane'), 0);
    await page.keyboard.press('c');
    await page.waitForFunction(() => window.particleSettingsUi && window.GravityWellPresets?.presets.length);
    assert.equal(count('tweakpane'), 1);
    assert.equal(count('GravityWellPresets'), 1);
    assert.equal(count('Benchmark'), 0);
    await page.keyboard.press('c');
    await page.keyboard.press('Shift+b');
    await page.waitForFunction(() => window._benchmarkRunner?.isRunning === true);
    assert.equal(count('Benchmark'), 1);
    await page.evaluate(() => window.destroyParticleExperience());
    assert.deepEqual(errors, []);
    console.log('Local lazy assets verified', seen);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
