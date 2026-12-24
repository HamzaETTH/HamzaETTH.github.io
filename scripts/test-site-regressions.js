#!/usr/bin/env node
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const url = process.argv[2];
if (!url) throw new Error('Usage: rtk node scripts/test-site-regressions.js <url>');

async function desktop(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let waiting = false;
  await page.route('https://stats.hamzae.com/**', async route => {
    waiting = true;
    await gate;
    await route.fulfill({ contentType: 'application/javascript', body: '' });
  });
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 8000 });
    await page.waitForFunction(() => window.particleInstance?._rafActive);
    assert(waiting, 'the test must hold the analytics request open');
  } finally {
    release();
  }
  await page.waitForFunction(() => window.particleInstance.glRenderer?.pointCount === 1000);
  const intro = await page.evaluate(async () => {
    const fonts = await document.fonts.load('400 24px "Fira Code"');
    const pn = window.particleInstance;
    return { lines: pn.glRenderer.vertexCount / 2, fonts: fonts.length, state: pn._startupGravityState };
  });
  assert.equal(intro.state, 'waiting');
  assert(intro.lines > 100 && intro.lines < 50000, JSON.stringify(intro));
  assert(intro.fonts > 0);

  await page.setViewportSize({ width: 1281, height: 720 });
  await page.waitForFunction(() => window.particleInstance.i.size.width === 1281);
  assert.equal(await page.evaluate(() => window.particleInstance.numParticles), 1000);
  await page.evaluate(() => {
    const pn = window.particleInstance;
    pn.setParticleCount(345);
    pn.addGravityWell('black', 200, 180, 85);
    pn.selectedParticleIndices.add(2);
    window.selectedParticle = pn.o[2];
  });
  await page.setViewportSize({ width: 1282, height: 720 });
  await page.waitForFunction(() => window.particleInstance.i.size.width === 1282);
  for (const ready of [false, true]) {
    if (ready) {
      await page.keyboard.press('c');
      await page.waitForFunction(() => window.particleSettingsUi?.pane);
    }
    const controls = await page.evaluate(() => {
      const pn = window.particleInstance;
      const keys = ['d', 'r', 'p', 'w', 'm', 'f', 'ArrowUp'];
      const ignored = keys.every(key => ['ctrlKey', 'metaKey', 'altKey'].every(modifier =>
        document.body.dispatchEvent(new KeyboardEvent('keydown', {
          key, [modifier]: true, bubbles: true, cancelable: true
        }))));
      return [ignored, pn.numParticles, pn.gravityWells.length, pn.o[2] === window.selectedParticle,
        pn.selectedParticleIndices.has(2), !!pn.options.performanceOverlay, !!window.particleSettingsUi];
    });
    assert.deepEqual(controls, [true, 345, 1, true, true, false, ready]);
  }
  // Verify both the actual method passed into ColorUtils and the next frame's hues.
  await page.evaluate(() => {
    const fn = window.ColorUtils.generateDistinctColor;
    window.ColorUtils.generateDistinctColor = function(hue, method, options) {
      window.lastMethod = method;
      return fn.call(this, hue, method, options);
    };
  });
  const seen = new Set();
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('m');
    const [method, ui, actual, offset] = await page.evaluate(async () => {
      await new Promise(requestAnimationFrame);
      const pn = window.particleInstance;
      return [pn.options.colorDifferentiationMethod, window.particleSettingsUi.params.colorDifferentiationMethod,
        window.lastMethod, Math.round((pn.lineHue2 - pn.lineHue1 + 360) % 360)];
    });
    assert.equal(method, ui);
    assert.equal(method, actual);
    const expected = { analogous: 30, complementary: 180, triadic: 120 }[method];
    if (expected) assert.equal(offset, expected);
    seen.add(method);
  }
  assert.equal(seen.size, 6);

  // Lose the real context twice, including one resize while the fallback owns rendering.
  for (let cycle = 0; cycle < 2; cycle++) {
    await page.evaluate(() => {
      const renderer = window.particleInstance.glRenderer;
      window.previousProgram = renderer.programLines;
      window.loss = renderer.gl.getExtension('WEBGL_lose_context');
      window.loss.loseContext();
    });
    await page.waitForFunction(() => !!window.particleInstance._lostGlRenderer);
    await page.setViewportSize({ width: 1230 + cycle, height: 700 });
    await page.waitForFunction(w => window.particleInstance.i.size.width === w, 1230 + cycle);
    assert(await page.evaluate(() => {
      const pn = window.particleInstance;
      return !pn.glRenderer && pn._rafActive && pn.numParticles === 345 &&
        pn.g.getImageData(0, 0, pn.canvas.width, pn.canvas.height).data.some(value => value !== 0);
    }));
    await page.evaluate(() => window.loss.restoreContext());
    await page.waitForFunction(() => {
      const pn = window.particleInstance, gl = pn.glRenderer;
      return gl && !gl.gl.isContextLost() && gl.programLines !== window.previousProgram &&
        gl.pointCount === 345 && gl.vertexCount > 0 && gl.canvas.width === pn.i.size.width &&
        gl.gravityWellRenderer.diagnostics.renderPasses > 0;
    }, null, { timeout: 6000 });
    assert.equal(await page.evaluate(() => window.particleInstance.glRenderer.gl.getError()), 0);
  }
  // Destroying while a context is lost must release both the hidden canvas and callbacks.
  await page.evaluate(() => window.particleInstance.glRenderer.gl.getExtension('WEBGL_lose_context').loseContext());
  await page.waitForFunction(() => !!window.particleInstance._lostGlRenderer);
  assert(await page.evaluate(() => {
    const pn = window.particleInstance;
    const renderer = pn._lostGlRenderer;
    const canvas = renderer.canvas;
    pn.destroy();
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    return !canvas.isConnected && !renderer.canvas && !pn.glRenderer && !pn._lostGlRenderer && !pn._rafActive;
  }));
  assert.deepEqual(errors, []);
  await page.close();
  return intro;
}

async function pairs(browser, webgl) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  if (!webgl) await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) {
      return type.includes('webgl') ? null : original.call(this, type, ...args);
    };
  });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('[data-mobile-particle-count]'));
  await page.evaluate(() => window.particleInstance.setParticleCount(250));
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForFunction(() => window.particleInstance.i.size.width === 844);
  assert.deepEqual(await page.evaluate(() => [window.particleInstance.numParticles,
    document.querySelector('[data-mobile-particle-count]').textContent]), [250, '250']);

  const result = await page.evaluate(() => {
    const pn = window.particleInstance;
    pn.setParticleCount(2);
    pn._stopStartupGravitySequence();
    cancelAnimationFrame(pn._rafId);
    Object.assign(pn.options, { adaptiveLineDetail: false, velocity: 0, particleCollision: false,
      particleSize: 2, lineConnectionDistance: 120, useDistanceEffect: false, maxColorChangeDistance: 20,
      interactive: false, particleInteractionDistance: 1 });
    pn.initGrid();
    let strokes = 0;
    const stroke = pn.g.stroke.bind(pn.g);
    pn.g.stroke = () => { strokes++; stroke(); };
    function frame(x, dx, y = 50, dy = 0) {
      pn.posX.set([x, x + dx]);
      pn.posY.set([y, y + dy]);
      pn.velX.fill(0);
      pn.velY.fill(0);
      pn.sizeA.fill(2);
      strokes = 0;
      pn.update();
      return pn.glRenderer ? pn.glRenderer.vertexCount / 2 : strokes;
    }
    const lines = [frame(50, 100), frame(50, 130)];
    pn.options.trails = true;
    lines.push(frame(50, 100));
    pn.options.particleCollision = true;
    const separations = [[60, 2], [119, 2], [60, 0, 119, 2], [119, 2, 119, 2], [60, 0]].map(args => {
      frame(...args);
      pn._syncObjectsFromSoA();
      return Math.hypot(pn.o[1].x - pn.o[0].x, pn.o[1].y - pn.o[0].y);
    });
    Object.assign(pn.options, { particleCollision: false, particleRepulsion: true, trails: false,
      particleInteractionDistance: 160, lineConnectionDistance: 20 });
    pn.initGrid();
    const forceLines = frame(50, 100);
    return { gl: !!pn.glRenderer, lines, separations, forceLines, velocities: Array.from(pn.velX) };
  });
  assert.equal(result.gl, webgl);
  assert.equal(result.forceLines, 0);
  assert(result.velocities[0] < 0 && result.velocities[1] > 0, 'short links clipped the force range');
  assert.deepEqual(result.lines, [1, 0, 0]);
  for (const separation of result.separations) assert(Math.abs(separation - 4) < 0.001);
  await page.close();
}

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const intro = await desktop(browser);
    for (const webgl of [true, false]) await pairs(browser, webgl);
    console.log(JSON.stringify({ passed: true, intro }));
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
