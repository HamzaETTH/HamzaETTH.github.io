#!/usr/bin/env node
// Compare committed and candidate physics states and identical frozen WebGL scenes.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const urls = process.argv.slice(2);
assert.equal(urls.length, 2, 'Pass the baseline and candidate URLs');

async function capture(browser, url, dpr) {
  const page = await browser.newPage({ viewport: { width: 1001, height: 661 }, deviceScaleFactor: dpr });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('https://stats.hamzae.com/**', r => r.fulfill({ body: '' }));
  await page.addInitScript(() => {
    let s = 417;
    Math.random = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => performance.now() > 1600 &&
    window.particleInstance?.glRenderer?.gl.isContextLost() === false);
  const result = await page.evaluate(async dpr => {
    const pn = window.particleInstance, o = pn.options;
    pn._stopStartupGravitySequence();
    pn.clearGravityWells();
    const states = [], pictures = [];
    const digest = async a => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', a))).join('.');
    const pause = () => {
      cancelAnimationFrame(pn._rafId);
      pn._rafId = null;
      pn._rafActive = false;
    };
    pause();
    if (dpr === 1) {
      for (const n of [1000, 5000, 10000]) {
        pn.setParticleCount(n);
        pause();
        for (const mode of ['collision', 'chain', 'gather', 'repel', 'attract', 'both']) {
          const impact = { peak: 0 };
          pn._collisionAudio = impact;
          Object.assign(o, { particleCollision: !['repel', 'attract'].includes(mode),
            particleRepulsion: mode === 'repel', particleAttraction: ['attract', 'both'].includes(mode),
            particleSize: mode === 'chain' ? 3 : 1, lineConnectionDistance: 120,
            particleInteractionDistance: mode === 'attract' ? 50 : 1 });
          pn.initGrid();
          let seed = n + 123;
          const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
          for (let i = 0; i < n; i++) {
            pn.posX[i] = rand() * 1005 - 2;
            pn.posY[i] = rand() * 665 - 2;
            pn.velX[i] = rand() - 0.5;
            pn.velY[i] = rand() - 0.5;
          }
          // Cross both fine and coarse cell boundaries, including coincident centers.
          if (mode === 'chain' || mode === 'gather') {
            for (let i = 0; i < (mode === 'chain' ? 12 : 100); i++) {
              pn.posX[i] = 119 + (mode === 'chain' ? (i >> 1) * 4.5 : 0);
              pn.posY[i] = 119.5;
            }
          }
          for (let t = 0; t < 3; t++) {
            pn._syncObjectsFromSoA();
            pn._applyParticleInteractions();
            const arrays = [pn.posX, pn.posY, pn.velX, pn.velY];
            if (!arrays.every(a => a.every(Number.isFinite))) throw Error('Nonfinite particle state');
            states.push({ n, mode, t, peak: impact.peak, arrays: await Promise.all(arrays.map(digest)) });
          }
          pn._collisionAudio = null;
        }
      }
    }
    const renderer = pn.glRenderer, g = renderer.gl, r = renderer.gravityWellRenderer;
    // Compare the actual rendered pixels across full-color and palette draws.
    // Include overlapping transparent dots and transitions back out of Trails.
    pn.setParticleCount(880);
    pause();
    Object.assign(o, { particleSize: 1, particleCollision: false, particleRepulsion: false,
      particleAttraction: false, interactive: false, lineConnectionDistance: 85,
      lineColorCycling: false, gradientEffect: false, useDistanceEffect: false,
      gradientColor1: '#3281d4', gradientColor2: '#e25d3b', proximityEffectColor: '#98e779',
      proximityEffectDistance: 65, particleColorCycling: false, particleColor: '#2266aa',
      blackHoleLineColor: false, lineJitter: false, trails: false, velocity: 1,
      opacity: 0.6, curvedDrift: false, adaptiveLineDetail: false, autoAdaptiveLineDetail: false });
    pn.initGrid();
    pn.p.x = 301;
    pn.p.y = 205;
    pn._resetSimulationClock(0);
    pn.lineHue1 = 25;
    pn._lineHue2Offset = 140;
    pn._pulsePhase = 0;
    for (let i = 0; i < pn.numParticles; i++) {
      pn.posX[i] = (i * 159) % 970 + 10;
      pn.posY[i] = (i * 53) % 626 + 12;
      pn.velX[i] = i % 2 ? 0.8 : -0.3;
      pn.velY[i] = (i % 3) * 0.15;
      pn.sizeA[i] = 1 + i % 3;
    }
    pn._syncObjectsFromSoA();
    // A multisampled backbuffer can round differently even in two runs of
    // the same build. Compare line pixels in a single-sample RGBA8 target.
    const fb = g.createFramebuffer(), texture = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, texture);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.drawingBufferWidth, g.drawingBufferHeight,
      0, g.RGBA, g.UNSIGNED_BYTE, null);
    g.bindFramebuffer(g.FRAMEBUFFER, fb);
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, texture, 0);
    if (g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE) throw Error('Invalid test target');
    const begin = renderer.beginFrame;
    renderer.beginFrame = function() {
      begin.call(this);
      g.bindFramebuffer(g.FRAMEBUFFER, fb);
      g.clear(g.COLOR_BUFFER_BIT);
    };
    // Force partial and multiple batches in both vertex formats. The
    // original renderer submits a single draw for each reference image.
    if (renderer.maxBatchLines) renderer.maxBatchLines = 512;
    const frameDigests = [];
    let clock = 0;
    for (const [name, settings] of [
      ['plain', {}], ['pointer', { interactive: true }],
      ['gradient', { gradientEffect: true }], ['cycling', { lineColorCycling: true }],
      ['distance', { useDistanceEffect: true }], ['jitter', { useDistanceEffect: false, lineJitter: true }],
      ['trails', { trails: true, lineJitter: false }], ['resumed', { trails: false }]
    ]) {
      Object.assign(o, settings);
      pn.g.clearRect(0, 0, 1001, 661);
      pn.update(clock += 43);
      pause();
      const pixels = new Uint8Array(g.drawingBufferWidth * g.drawingBufferHeight * 4);
      g.readPixels(0, 0, g.drawingBufferWidth, g.drawingBufferHeight, g.RGBA, g.UNSIGNED_BYTE, pixels);
      const canvas = pn.g.canvas;
      const image = o.trails ? pn.g.getImageData(0, 0, canvas.width, canvas.height).data : pixels;
      if (g.getError() || !image.some(v => v) || (o.trails ? renderer.vertexCount : !renderer.vertexCount)) {
        throw Error('Unexpected frame ' + name);
      }
      if (!pn.o.every((p, i) => p.x === pn.posX[i] && p.y === pn.posY[i] &&
          p.velocity.x === pn.velX[i] && p.velocity.y === pn.velY[i] && p.size === pn.sizeA[i])) {
        throw Error('Motion snapshot mismatch ' + name);
      }
      // Capture the entire sequence before yielding to any queued UI callbacks.
      const lines = renderer.vertexCount / 2;
      frameDigests.push(digest(image).then(hash => ({ name, lines, hash })));
    }
    renderer.beginFrame = begin;
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.deleteFramebuffer(fb);
    g.deleteTexture(texture);
    pictures.push(...await Promise.all(frameDigests));
    renderer.setGravityWells([], { trails: false });
    // Cold context restoration may have consumed a second set of random seeds.
    const seeds = new Float32Array(r.diagnostics.maxOrbitPoints * 3);
    for (let i = 0; i < seeds.length; i++) seeds[i] = ((i * 1640531513) >>> 0) / 4294967296;
    g.bindBuffer(g.ARRAY_BUFFER, r.pointBuffer);
    g.bufferData(g.ARRAY_BUFFER, seeds, g.STATIC_DRAW);
    for (const count of [1, 12, 32]) {
      const wells = Array.from({ length: count }, (_, i) => ({
        x: (501 + i * 237) % 1034 - 15.25, y: (327 + i * 127) % 670 - 5.75,
        radius: (i ? 36 + i : 150) + 0.25, strength: 12, type: i % 2 ? 'white' : 'black'
      }));
      renderer.setGravityWells(wells, { trails: false });
      renderer.beginFrame();
      g.clearColor(0.13, 0.09, 0.06, 1);
      g.clear(g.COLOR_BUFFER_BIT);
      if (!r.render(wells, 2.75, false) || g.isEnabled(g.SCISSOR_TEST)) throw Error('GL state leak');
      for (const target of [null, r.fieldTarget]) {
        g.bindFramebuffer(g.FRAMEBUFFER, target?.framebuffer ?? null);
        const w = target?.width ?? g.drawingBufferWidth, h = target?.height ?? g.drawingBufferHeight;
        const pixels = new Uint8Array(w * h * 4);
        g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, pixels);
        if (g.getError() || !pixels.some(v => v)) throw Error('Empty GL pass');
        pictures.push({ count, w, h, hash: await digest(pixels) });
      }
    }
    return { states, pictures };
  }, dpr);
  await page.close();
  assert.deepEqual(errors, []);
  return result;
}

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    for (const dpr of [1, 1.5, 2]) {
      const a = await capture(browser, urls[0], dpr), b = await capture(browser, urls[1], dpr);
      for (let i = 0; i < a.states.length; i++) assert.deepEqual(b.states[i], a.states[i]);
      for (let i = 0; i < a.pictures.length; i++) assert.deepEqual(b.pictures[i], a.pictures[i]);
      console.log({ dpr, physics: a.states.length, textures: a.pictures.length });
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
