#!/usr/bin/env node
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('https://stats.hamzae.com/**', route => route.fulfill({ body: '' }));
    await page.goto(process.argv[2], { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.particleInstance?._adaptiveLineDetailController);
    const speed = () => page.evaluate(() => window.particleInstance.options.velocity);
    const initial = await speed();
    const press = key => page.keyboard.press(key);
    const modes = () => page.evaluate(() => {
      const pn = window.particleInstance;
      return [pn.options.adaptiveLineDetail, pn.options.autoAdaptiveLineDetail];
    });
    assert.deepEqual(await modes(), [false, false]);
    await press('Shift+Equal');
    assert.equal(await speed(), +(initial + 0.1).toFixed(2));
    assert.equal(await page.evaluate(() => !!window.particleSettingsUi), false);
    await press('NumpadSubtract');
    assert.equal(await speed(), initial);
    await press('NumpadAdd');
    await press('-');
    assert.equal(await speed(), initial);
    const intercepted = await page.evaluate(() => {
      const input = document.createElement('input');
      document.body.append(input);
      const blocked = [];
      for (const key of ['+', '-']) {
        for (const modifiers of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }, { isComposing: true }, {}]) {
          const node = Object.keys(modifiers).length ? window : input;
          const ev = new KeyboardEvent('keydown', { key, ...modifiers, bubbles: true, cancelable: true });
          if (!node.dispatchEvent(ev)) blocked.push(key);
        }
      }
      input.remove();
      return blocked;
    });
    assert.deepEqual(intercepted, []);
    assert.equal(await speed(), initial);
    await press('NumpadAdd');
    await press('c');
    await page.waitForFunction(() => !!window.particleSettingsUi);
    const paneSpeed = () => page.evaluate(() => window.particleSettingsUi.params.speed);
    assert.equal(await paneSpeed(), await speed());
    await press('-');
    assert.equal(await speed(), initial);
    assert.equal(await paneSpeed(), initial);
    const box = text => page.locator('#tp-container .tp-lblv').filter({ hasText: text }).locator('input[type=checkbox]');
    const auto = box('Auto Line Detail'), adaptive = box('Adaptive Line Detail');
    const toggle = input => input.locator('..').click({ timeout: 3500 });
    await toggle(auto);
    assert.deepEqual(await modes(), [false, true]);
    await page.evaluate(() => window.particleInstance._adaptiveLineDetailController.observePairWork(900000));
    assert.deepEqual(await modes(), [true, true]);
    await toggle(box('Advanced Settings'));
    await toggle(adaptive);
    assert.deepEqual(await modes(), [false, false]);
    assert.equal(await auto.isChecked(), false);
    await toggle(adaptive);
    assert.deepEqual(await modes(), [true, false]);
    await page.evaluate(() => {
      document.activeElement.blur();
      window.particleInstance._stopStartupGravitySequence();
      window.particleInstance.clearGravityWells();
    });
    for (let i = 0; i < 22; i++) await press('-');
    assert.equal(await speed(), 0);
    await page.waitForFunction(() => !window.particleInstance._rafActive, null, { timeout: 3000 });
    await press('NumpadAdd');
    assert.equal(await speed(), 0.1);
    await page.waitForFunction(() => window.particleInstance._rafActive);
    for (let i = 0; i < 22; i++) await press('Shift+Equal');
    assert.equal(await speed(), 2);
    assert.equal(await paneSpeed(), 2);
    await page.evaluate(() => window.particleSettingsUi.doReset());
    assert.equal(await speed(), initial);
    assert.deepEqual(await modes(), [false, false]);
    assert.equal(await auto.isChecked(), false);
    assert.equal(await adaptive.isChecked(), false);
    assert.deepEqual(errors, []);
    console.log('Keyboard speed, input guards, pane, reset, pause, resume and opt-in line detail passed.');
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
