#!/usr/bin/env node
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('https://stats.hamzae.com/**', r => r.fulfill({ body: '' }));
    await page.goto(process.argv[2], { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => performance.now() > 1800 &&
      window.particleInstance?.glRenderer?.gl.isContextLost() === false);
    const result = await page.evaluate(() => {
      function check(ok, msg) { if (!ok) throw Error(msg); }
      const pn = window.particleInstance, gl = pn.glRenderer, o = pn.options;
      function pause() {
        cancelAnimationFrame(pn._rafId);
        pn._rafId = null;
        pn._rafActive = false;
      }
      function frame(time) {
        pn.update(time);
        pause();
      }
      pn._stopStartupGravitySequence();
      pn.clearGravityWells();
      Object.assign(o, { velocity: 1, interactive: false, curvedDrift: false,
        particleCollision: false, particleAttraction: false, particleRepulsion: false,
        autoAdaptiveLineDetail: true, adaptiveLineDetail: false });
      pn.setParticleCount(0);
      pn.setParticleCount(10000);
      pause();
      frame();
      const { visitedPairs, predictedPairWork, neighborGroups } = pn.lineDetailDiagnostics;
      check(o.adaptiveLineDetail && neighborGroups > 1 && visitedPairs > 0 &&
        visitedPairs <= 320000 && visitedPairs < predictedPairWork, 'unbounded automatic detail');
      check(gl.pointCount === 10000 && gl.vertexCount > 0, 'lost points or all lines');

      // Run identical dense physical scenes with and without the link limit.
      pn.setParticleCount(3200);
      pause();
      Object.assign(o, { particleRepulsion: true, particleCollision: true, particleSize: 3 });
      pn.initGrid();
      function physics(adaptive) {
        o.adaptiveLineDetail = adaptive;
        pn._adaptiveLineDetailController.noteManualChange(adaptive);
        for (let i = 0; i < pn.numParticles; i++) {
          pn.posX[i] = 40 + (i % 80) * 15 + (i % 2 ? -10 : 0);
          pn.posY[i] = 40 + Math.floor(i / 80) * 15;
          pn.velX[i] = i % 2 ? -1 : 1;
          pn.velY[i] = 0;
        }
        pn._syncObjectsFromSoA();
        frame();
        check(o.adaptiveLineDetail === adaptive &&
          (pn.lineDetailDiagnostics.neighborGroups > 1) === adaptive, 'manual detail override');
        return [pn.posX, pn.posY, pn.velX, pn.velY].map(a => a.slice());
      }
      const limited = physics(true), full = physics(false);
      check(limited.every((a, j) => a.every((v, i) => Number.isFinite(v) && v === full[j][i])),
        'line detail affected physical interactions');

      // A multi-tick frame must include all bounces and pair forces. Compare
      // the same head-on encounter at low and high refresh rates.
      pn.setParticleCount(2);
      pause();
      function encounter(hz) {
        pn.posX.set([200, 216]);
        pn.posY.set([200, 200]);
        pn.velX.set([1, -1]);
        pn.velY.fill(0);
        pn._syncObjectsFromSoA();
        pn._resetSimulationClock(0);
        o.particleRepulsionForce = 0.001;
        for (let i = 1; i <= hz; i++) frame(i * 1000 / hz);
        check(pn.velX[0] < 0 && pn.velX[1] > 0, 'missing bounce');
        return [pn.posX[0], pn.posX[1], pn.velX[0], pn.velX[1]].join(',');
      }
      check(encounter(30) === encounter(144), 'physics depends on frame delivery');

      pn.setParticleCount(1);
      pause();
      Object.assign(o, { particleRepulsion: false, particleCollision: false, boundaryMode: 'wrap' });
      const capacity = gl.maxLines;
      check(capacity >= 8192, 'missing high-water mark');
      for (let i = 0; i < 32; i++) frame();
      check(gl.maxLines === capacity && gl.lastFrameLines === 0, 'premature trim or stale count');
      gl._lowLineSince -= 3100;
      frame();
      check(gl.maxLines === 2048 && gl.positions.length === 8192 &&
        gl.colors.length === 16384, 'empty frame did not release line arrays');

      function reset(x = 200) {
        pn.posX[0] = x;
        pn.posY[0] = 200;
        pn.velX[0] = 1;
        pn.velY[0] = 0;
        pn._syncObjectsFromSoA();
        pn._resetSimulationClock(0);
      }
      for (const hz of [30, 60, 120, 144]) {
        reset();
        let last;
        for (let i = 1; i <= hz; i++) {
          frame(i * 1000 / hz);
          const x = gl.pointPositions[0];
          if (i > 3) check(Math.abs(x - last - 60 / hz) < 0.001, 'uneven draw at ' + hz);
          check(pn.o[0].x === pn.posX[0], 'interpolation leaked into state');
          last = x;
        }
        check(pn.posX[0] === 260, 'incorrect travel at ' + hz);
      }
      reset();
      frame(5000);
      check(pn.posX[0] === 206, 'catch-up exceeded six ticks');
      reset(pn.i.size.width + pn.sizeA[0] - 0.5);
      frame(25);
      check(gl.pointPositions[0] < 1, 'interpolated across wrap');
      // The extra quality step is reserved for sustained high refresh.
      // Manual overrides and a normal 60 Hz display keep the old policy.
      pn.setParticleCount(48);
      pause();
      for (const [hz, manual] of [[60, false], [120, false], [144, false], [120, true]]) {
        let ts = performance.now();
        pn._adaptiveLineDetailController.reset(ts);
        Object.assign(o, { adaptiveLineDetail: true, autoAdaptiveLineDetail: true });
        if (manual) pn._adaptiveLineDetailController.noteManualChange(true);
        pn._lineDetailQualityIndex = 0;
        pn._lineDetailStartupTime = ts - 3100;
        pn._resetSimulationClock(ts);
        const phase = (rate, seconds) => {
          for (let i = 0; i < seconds * rate; i++) {
            pn.posX.fill(40);
            pn.posY.fill(40);
            pn.velX.fill(0);
            pn.velY.fill(0);
            frame(ts += 1000 / rate);
          }
          return pn._lineDetailQualityIndex;
        };
        check(phase(hz, 1.2) === 0, 'unexpected initial quality at ' + hz);
        check(phase(60, 1.3) === (hz > 60 && !manual ? 1 : 0), 'quality fallback at ' + hz);
        check(phase(hz, 3.3) === 0, 'quality did not recover at ' + hz);
      }
      check(!gl.gl.isContextLost() && !gl.gl.getError(), 'WebGL failure');
      pn.destroy();
      check(!pn._prevX && !pn._prevY && !pn._neighborHeads && !pn._neighborNext, 'retained scratch arrays');
      return { visitedPairs, predictedPairWork, neighborGroups, capacity };
    });
    assert.deepEqual(errors, []);
    console.log('Simulation checks passed', result);
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
