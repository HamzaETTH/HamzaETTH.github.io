#!/usr/bin/env node
// Serve a Git checkout at each URL. "history" also supports the August 2025 WebGL site.
const { chromium } = require('playwright');
const fs = require('node:fs');
const zlib = require('node:zlib');
const [mode, output, ...urls] = process.argv.slice(2);
if (!['history', 'physics', 'wells', 'load', 'all'].includes(mode) || !urls.length) {
  throw Error('Usage: node scripts/benchmark-release.js history|physics|wells|load|all output.json URL [URL...]');
}
async function sample(browser, url, trial, mode) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const assets = [], errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('https://stats.hamzae.com/**', r => r.fulfill({ contentType: 'application/javascript', body: '' }));
  await page.route('https://fonts.**/**', r => r.fulfill({ contentType: 'text/css', body: '' }));
  if (mode === 'history') await page.route('https://cdn.jsdelivr.net/npm/tweakpane@4.0.5/**',
    r => r.fulfill({ contentType: 'application/javascript', path: require('node:path').resolve('js/vendor/tweakpane-4.0.5.min.js'),
      headers: { 'Access-Control-Allow-Origin': '*' } }));
  page.on('response', r => {
    if (new URL(r.url()).origin === new URL(url).origin && /\.(?:css|js)$/.test(new URL(r.url()).pathname)) {
      assets.push(r);
    }
  });
  await page.addInitScript(() => {
    let seed = 438;
    Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  });
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page.waitForFunction(() => window.particleInstance?.glRenderer?.gl.isContextLost() === false, null, { timeout: 7000 });
  await page.waitForTimeout(230);
  const result = await page.evaluate(({ mode, trial }) => {
    const pn = window.particleInstance, gl = pn.glRenderer, o = pn.options;
    pn._stopStartupGravitySequence?.();
    pn.clearGravityWells?.();
    const pause = () => {
      cancelAnimationFrame(pn._rafId);
      pn._rafId = null;
      pn._rafActive = false;
    };
    pause();
    const med = arr => arr.sort((a, b) => a - b)[arr.length >> 1];
    const rows = [];
    const reset = count => {
      if (pn.setParticleCount) pn.setParticleCount(count);
      else {
        while (pn.numParticles < count) pn.adjustParticleCount(true);
        pn.o.length = count;
        pn._initSoAFromObjects(count);
      }
      pause();
      let seed = trial * 911 + 71;
      const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
      for (let i = 0; i < count; i++) {
        pn.posX[i] = 2 + rand() * 1276;
        pn.posY[i] = 2 + rand() * 716;
        pn.velX[i] = rand() - 0.5;
        pn.velY[i] = rand() - 0.5;
      }
      pn._syncObjectsFromSoA();
    };
    if (mode === 'history' || mode === 'all') {
      Object.assign(o, { lineConnectionDistance: 120, particleInteractionDistance: 1,
        particleRepulsion: false, particleAttraction: false, particleCollision: false,
        particleColorCycling: false, lineColorCycling: false, interactive: false,
        gradientEffect: false, trails: false, adaptiveLineDetail: false, autoAdaptiveLineDetail: false,
        velocity: 1, curvedDrift: false, useDistanceEffect: false, boundaryMode: 'wrap' });
      for (const count of [1000, 5000]) {
        reset(count);
        pn.initGrid();
        const times = [];
        for (let i = 0; i < 9; i++) {
          const t = performance.now();
          pn.update();
          const duration = performance.now() - t;
          pause();
          if (i >= 2) times.push(duration);
        }
        rows.push({ metric: 'full', count, ms: med(times), lines: gl.vertexCount / 2, points: gl.pointCount });
      }
    }
    if (mode === 'physics' || mode === 'all') {
      for (const count of [1000, 5000, 10000]) {
        reset(count);
        const keys = ['posX', 'posY', 'velX', 'velY'];
        const live = keys.map(k => pn[k].slice());
        for (const metric of ['collision', 'repulsion', 'attraction', 'force50']) {
          Object.assign(o, { particleSize: 1, lineConnectionDistance: 120,
            particleInteractionDistance: metric === 'force50' ? 50 : 1,
            particleCollision: metric === 'collision', particleAttraction: metric === 'attraction',
            particleRepulsion: metric === 'repulsion' || metric === 'force50' });
          pn.initGrid();
          const times = [];
          for (let j = 0; j < 9; j++) {
            keys.forEach((k, a) => pn[k].set(live[a]));
            pn._syncObjectsFromSoA();
            const t = performance.now();
            pn._applyParticleInteractions();
            if (j >= 2) times.push(performance.now() - t);
          }
          rows.push({ metric, count, ms: med(times) });
        }
      }
    }
    if (mode === 'wells' || mode === 'all') {
      const r = gl.gravityWellRenderer, g = gl.gl;
      const original = g.getUniformLocation.bind(g);
      const pixel = new Uint8Array(4);
      let lookups = 0;
      g.getUniformLocation = (...args) => { lookups++; return original(...args); };
      for (const count of [1, 12, 32]) {
        const wells = Array.from({ length: count }, (_, i) => ({ type: i % 2 ? 'black' : 'white',
          x: (i * 457 + 640) % 1280, y: (i * 93 + 360) % 720,
          radius: count === 1 ? 150 : 60, strength: 12 }));
        gl.setGravityWells(wells, { trails: false });
        gl.beginFrame();
        const times = [];
        for (let i = 0; i < 17; i++) {
          lookups = 0;
          const t = performance.now();
          if (!r.render(wells, 1.25, false)) throw Error('Well render failed');
          g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, pixel);
          if (i >= 4) times.push(performance.now() - t);
        }
        rows.push({ metric: 'wells', count, ms: med(times), lookups });
      }
    }
    if (gl.gl.isContextLost() || gl.gl.getError()) throw Error('WebGL failed');
    return { rows, dcl: performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd };
  }, { mode, trial });
  if (mode === 'load' || mode === 'all') {
    const sizes = await Promise.all(assets.slice().map(async r => {
      const body = await r.body();
      return { path: new URL(r.url()).pathname, bytes: body.length, gzip: zlib.gzipSync(body).length };
    }));
    const open = await page.evaluate(async () => {
      const start = performance.now();
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c' }));
      while (!window.particleSettingsUi && performance.now() - start < 12000) {
        await new Promise(requestAnimationFrame);
      }
      if (!window.particleSettingsUi) throw Error('Controls failed');
      return performance.now() - start;
    });
    result.rows.push({ metric: 'load', count: sizes.length, dcl: result.dcl, open,
      bytes: sizes.reduce((s, x) => s + x.bytes, 0), gzip: sizes.reduce((s, x) => s + x.gzip, 0) });
    result.assets = sizes;
  }
  await context.close();
  if (errors.length) throw Error(errors.join(' / '));
  return { url, trial, ...result, errors };
}
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const report = { version: browser.version(), mode, runs: [] };
  try {
    const warm = await browser.newPage();
    await warm.route('https://**/*', r => r.fulfill({ body: '', contentType: 'application/javascript' }));
    await warm.goto(urls[0], { waitUntil: 'domcontentloaded' });
    await warm.waitForTimeout(1800);
    await warm.close();
    for (let trial = 1; trial <= 3; trial++) {
      for (const url of trial % 2 ? urls : urls.slice().reverse()) {
        report.runs.push(await sample(browser, url, trial, mode));
        fs.writeFileSync(output, JSON.stringify(report, null, 2));
        console.log(mode, trial, url);
      }
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
