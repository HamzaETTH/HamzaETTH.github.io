#!/usr/bin/env node
// Run against two static checkouts, using identical seeds and a fresh scene per trial.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const [mode, before, after, trials = '3'] = process.argv.slice(2);
if (!['neighbors', 'memory', 'motion'].includes(mode) || !before || !after) {
  throw Error('Usage: node scripts/benchmark-simulation.js neighbors|memory|motion <before-url> <after-url> [trials]');
}

async function trial(browser, url, seed) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('https://stats.hamzae.com/**', r => r.fulfill({ body: '', contentType: 'application/javascript' }));
  await page.addInitScript(value => {
    Math.random = () => ((value = (Math.imul(value, 1664525) + 1013904223) >>> 0) / 4294967296);
  }, seed);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.particleInstance?.glRenderer?.gl.isContextLost() === false);
  const result = await page.evaluate(async mode => {
    const pn = window.particleInstance;
    pn._stopStartupGravitySequence();
    const gl = pn.glRenderer;
    const next = () => new Promise(requestAnimationFrame);
    const pause = () => {
      cancelAnimationFrame(pn._rafId);
      pn._rafId = null;
      pn._rafActive = false;
    };
    const reset = count => {
      pn.setParticleCount(0);
      pn.setParticleCount(count);
      pause();
      pn._lastUpdateTime = performance.now();
    };
    const median = values => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
    const mib = () => (gl.positions.byteLength + gl.colors.byteLength) / 1048576;
    const results = [];
    if (mode === 'neighbors') {
      for (const count of [1000, 5000, 10000]) {
        reset(count);
        Object.assign(pn.options, { adaptiveLineDetail: true, autoAdaptiveLineDetail: false });
        pn._lineDetailStartupTime = performance.now();
        pn._lineDetailQualityIndex = 0;
        pn._lineDetailDenseOverload = false;
        const samples = [];
        const original = pn.update;
        let start, end;
        await new Promise(resolve => {
          let warm = 5;
          pn.update = timestamp => {
            const t = performance.now();
            if (warm === 0 && start === undefined) start = t;
            if (start !== undefined && t - start >= 1100) {
              end = t;
              pause();
              pn.update = original;
              resolve();
              return;
            }
            original(timestamp);
            if (warm > 0) warm--;
            else samples.push(performance.now() - t);
          };
          pn._ensureAnimationLoop();
        });
        const frames = samples.length;
        const d = pn.lineDetailDiagnostics;
        results.push({ count, fps: frames * 1000 / (end - start), updateMs: median(samples),
          candidates: d.candidateConnections, emitted: gl.vertexCount / 2, points: gl.pointCount,
          predicted: d.predictedPairWork, visited: d.visitedPairs ?? d.predictedPairWork, capacityMiB: mib() });
      }
    } else if (mode === 'memory') {
      // Force a genuine full-detail high-water mark on both sides of the comparison.
      Object.assign(pn.options, { adaptiveLineDetail: false, autoAdaptiveLineDetail: false });
      reset(10000);
      pn.update();
      pause();
      const peak = mib();
      const lines = gl.vertexCount / 2;
      reset(1000);
      const start = performance.now();
      let frames = 0, releasedAt = null;
      while (performance.now() - start < 4600) {
        await next();
        pn.update();
        pause();
        frames++;
        if (releasedAt === null && mib() < peak) releasedAt = performance.now() - start;
      }
      results.push({ peak, lines, retained: mib(), releasedAt, frames, finalLines: gl.vertexCount / 2 });
    } else {
      for (const hz of [30, 60, 120, 144]) {
        reset(1);
        Object.assign(pn.options, { velocity: 1, curvedDrift: false, interactive: false });
        pn.posX[0] = 200; pn.posY[0] = 200; pn.velX[0] = 1; pn.velY[0] = 0;
        pn._syncObjectsFromSoA();
        pn._lastUpdateTime = 1000;
        pn._resetSimulationClock?.(1000);
        const start = performance.now();
        let last = null;
        const increments = [];
        for (let frame = 1; frame <= hz; frame++) {
          pn.update(1000 + frame * 1000 / hz);
          pause();
          const x = gl.pointPositions[0];
          if (frame > 3) increments.push(x - last); // skip interpolation warm-up
          last = x;
        }
        results.push({ hz, pixels: pn.posX[0] - 200, minStep: Math.min(...increments),
          maxStep: Math.max(...increments), updateMs: (performance.now() - start) / hz });
      }
    }
    if (gl.gl.isContextLost() || gl.gl.getError()) throw Error('WebGL failed during benchmark');
    return results;
  }, mode);
  await page.close();
  assert.deepEqual(errors, []);
  return result;
}

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const warm = await browser.newPage();
    await warm.goto(after, { waitUntil: 'domcontentloaded' });
    await warm.waitForFunction(() => performance.now() > 1800 &&
      window.particleInstance?.glRenderer?.gl.isContextLost() === false);
    await warm.close();
    for (let i = 0; i < Number(trials); i++) {
      for (const variant of i % 2 ? ['after', 'before'] : ['before', 'after']) {
        const rows = await trial(browser, variant === 'before' ? before : after, 34 + i);
        console.log(JSON.stringify({ mode, variant, trial: i + 1, rows }));
      }
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
