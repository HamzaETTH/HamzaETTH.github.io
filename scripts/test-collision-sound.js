#!/usr/bin/env node
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('https://stats.hamzae.com/**', r => r.fulfill({ body: '' }));
    await page.addInitScript(() => {
      // Exercise the native audio graph while routing output into a silent analyser.
      window.audioProbe = { contexts: [], starts: [], stops: [] };
      window.AudioContext = class extends AudioContext {
        constructor() {
          super();
          audioProbe.contexts.push(this);
          const sink = this.createAnalyser();
          sink.fftSize = 8192;
          audioProbe.sink = sink;
          const mute = super.createGain();
          mute.gain.value = 0;
          sink.connect(mute).connect(super.destination);
        }
        get destination() { return audioProbe.sink; }
        createOscillator() {
          const node = super.createOscillator();
          for (const name of ['start', 'stop']) {
            const fn = node[name].bind(node);
            node[name] = t => {
              audioProbe[name + 's'].push(t);
              return fn(t);
            };
          }
          return node;
        }
      };
    });
    await page.goto(process.argv[2], { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => performance.now() > 1800 && window.hotkeyManager?.handlers.has('s'));
    await page.evaluate(() => {
      const pn = window.particleInstance;
      pn._stopStartupGravitySequence();
      pn.clearGravityWells();
      pn.setParticleCount(2);
      pn.options.velocity = 0;
      pn.options.particleSize = 4;
      pn.sizeA.fill(4);
      cancelAnimationFrame(pn._rafId);
      pn._rafId = null;
      pn._rafActive = false;
      window.collide = (v = 1, animated = false) => {
        pn.posX.set([200, 205]);
        pn.posY.set([200, 200]);
        pn.velX.set([v, -v]);
        pn.velY.fill(0);
        pn._syncObjectsFromSoA();
        pn.update(animated ? pn._lastUpdateTime + 17 : undefined);
      };
    });
    const press = () => page.keyboard.press('s');
    await press();
    assert.equal(await page.evaluate(() => audioProbe.contexts.length), 0);
    await page.keyboard.press('c');
    await page.waitForFunction(() => !!window.particleSettingsUi);
    await page.getByText('Main', { exact: true }).click();
    const input = text => page.getByText(text, { exact: true })
      .locator('xpath=ancestor::*[.//input][1]//input');
    const physics = input('Particle Collision'), sound = input('Collision Sound (S)');
    const toggle = el => el.locator('..').click();
    assert.ok(await sound.isDisabled());
    await toggle(physics);
    assert.ok(await sound.isEnabled());
    assert.ok(await physics.evaluate(el => el === document.activeElement));
    assert.ok(await page.evaluate(() => {
      const text = document.createElement('input');
      const manager = window.hotkeyManager;
      return manager.shouldIgnore({ target: document.activeElement, key: 's', ctrlKey: true }) &&
        manager.shouldIgnore({ target: text, key: 's' });
    }));
    assert.ok(!await sound.isChecked());
    await page.evaluate(() => window.collide());
    assert.equal(await page.evaluate(() => audioProbe.contexts.length), 0);
    await press();
    assert.ok(await sound.isChecked());
    await page.waitForFunction(() => audioProbe.contexts[0]?.state === 'running');
    const notes = await page.evaluate(() => {
      window.collide(-1); // overlapping but separating
      const separating = audioProbe.starts.length;
      for (let i = 0; i < 100; i++) window.collide(1, true);
      return { separating, starts: audioProbe.starts, stops: audioProbe.stops };
    });
    assert.equal(notes.separating, 0);
    assert.equal(notes.starts.length, 1);
    assert.ok(notes.stops[0] - notes.starts[0] < 0.09);
    await page.waitForFunction(() => {
      const data = new Float32Array(audioProbe.sink.fftSize);
      audioProbe.sink.getFloatTimeDomainData(data);
      return data.some(v => Math.abs(v) > 0.001);
    }, null, { timeout: 3000 });
    await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', repeat: true })));
    assert.ok(await sound.isChecked());
    await press();
    assert.ok(!await sound.isChecked());
    await page.waitForFunction(() => audioProbe.contexts[0].state === 'closed');
    await page.evaluate(() => window.collide());
    assert.equal(await page.evaluate(() => audioProbe.starts.length), 1);
    await toggle(sound);
    assert.ok(await page.evaluate(() => !!window.particleInstance._collisionAudio));
    await toggle(physics);
    assert.ok(await sound.isDisabled() && !await sound.isChecked());
    await page.waitForFunction(() => audioProbe.contexts[1].state === 'closed');
    await toggle(physics);
    await toggle(sound);
    await page.evaluate(() => window.particleSettingsUi.doResetPhysics());
    await page.waitForFunction(() => audioProbe.contexts[2].state === 'closed');
    await toggle(physics);
    await toggle(sound);
    await page.evaluate(() => window.destroyParticleExperience());
    await page.waitForFunction(() => audioProbe.contexts.length === 4 &&
      audioProbe.contexts.every(ctx => ctx.state === 'closed'));
    assert.deepEqual(errors, []);
    console.log('Collision sound checks passed', notes);
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
