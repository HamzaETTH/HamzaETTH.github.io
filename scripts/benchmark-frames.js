#!/usr/bin/env node
// Compare local builds without touching user profiles. Alternate build order per trial.
// node scripts/benchmark-frames.js all out.json BEFORE AFTER [trials]
const { chromium } = require('playwright');
const fs = require('node:fs');
const [mode, output, a, b, repeats = '3'] = process.argv.slice(2);
const modes = ['contacts', 'motion', 'colors', 'trails', 'cadence', 'live', 'defaults'];
if ((!modes.includes(mode) && mode !== 'all') || !a || !b || !Number.isInteger(+repeats) || +repeats < 1) {
  throw Error('Expected all|' + modes.join('|') + ' output.json beforeUrl afterUrl [trials]');
}

async function sample(browser, url, trial, mode) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('https://stats.hamzae.com/**', r => r.fulfill({ body: '' }));
  await page.addInitScript(() => {
    let seed = 2145;
    Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.particleInstance?.glRenderer?.gl.isContextLost() === false &&
    window.particleInstance._adaptiveLineDetailController);
  const rows = await page.evaluate(async ({ mode, trial }) => {
    const pn = window.particleInstance, renderer = pn.glRenderer, gl = renderer.gl;
    const stop = () => {
      cancelAnimationFrame(pn._rafId);
      pn._rafActive = false;
      pn._rafId = null;
    };
    pn._stopStartupGravitySequence();
    pn.clearGravityWells();
    stop();
    const quantile = (samples, q) => {
      if (!samples.length) throw Error('Empty sample');
      const sorted = samples.slice().sort((x, y) => x - y);
      return +sorted[Math.ceil(q * sorted.length) - 1].toFixed(3);
    };
    const rows = [];
    const run = name => mode === name || mode === 'all';
    function reset(count, changes = {}) {
      Object.assign(pn.options, {
        particleSize: 1, lineConnectionDistance: 120, particleInteractionDistance: 1,
        particleCollision: false, particleRepulsion: false, particleAttraction: false,
        particleColorCycling: false, lineColorCycling: false, interactive: false,
        gradientEffect: false, trails: false, adaptiveLineDetail: false, autoAdaptiveLineDetail: false,
        velocity: 1, curvedDrift: false, useDistanceEffect: false, boundaryMode: 'wrap',
        blackHoleLineColor: false, ...changes
      });
      pn.setParticleCount(count);
      stop();
      pn.initGrid();
      let seed = 71 + trial * 911;
      const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
      for (let i = 0; i < count; i++) {
        pn.posX[i] = 2 + rand() * 1276;
        pn.posY[i] = 2 + rand() * 716;
        pn.velX[i] = rand() - 0.5;
        pn.velY[i] = rand() - 0.5;
      }
      pn._syncObjectsFromSoA();
      pn._resetSimulationClock(performance.now());
      pn._lineDetailStartupTime = performance.now();
      pn._lineDetailQualityIndex = 0;
      pn._neighborGroups = 1;
    }
    function measure(metric, f, prepare, iterations = 19, batch = 1) {
      const times = [];
      for (let i = 0; i < iterations + 6; i++) {
        if (prepare) prepare();
        const start = performance.now();
        for (let j = 0; j < batch; j++) f();
        if (i >= 6) times.push((performance.now() - start) / batch);
      }
      rows.push({ metric, count: pn.numParticles, ms: quantile(times, .5), p95: quantile(times, .95) });
    }
    if (run('contacts')) {
      for (const count of [1000, 10000, 15000]) {
        reset(count, { particleCollision: true });
        const keys = ['posX', 'posY', 'velX', 'velY'];
        const saved = keys.map(k => pn[k].slice());
        measure('collision tick', () => pn._applyParticleInteractions(), () => {
          keys.forEach((k, j) => pn[k].set(saved[j]));
          pn._syncObjectsFromSoA();
        });
      }
    }
    if (run('motion')) {
      reset(15000);
      for (const steps of [1, 2, 6]) {
        measure(steps + ' ticks', () => pn._advanceSimulation(performance.now(), steps / 60, true), null, 23, 4);
      }
    }
    if (run('colors') || run('trails')) {
      const bufferData = gl.bufferData;
      let bytes = 0;
      gl.bufferData = function(target, data, usage) {
        bytes += data.byteLength || 0;
        return bufferData.call(this, target, data, usage);
      };
      let timestamp;
      const draw = () => {
        bytes = 0;
        pn.update(timestamp += 1000 / 60);
        stop();
      };
      for (const scene of ['static', 'gradient', 'trails']) {
        if (!run(scene === 'trails' ? 'trails' : 'colors')) continue;
        const gradient = scene === 'gradient', trails = scene === 'trails';
        reset(trails ? 15000 : 3000, { gradientEffect: gradient, lineColorCycling: gradient, trails });
        timestamp = pn._lastUpdateTime;
        measure(scene, draw);
        Object.assign(rows.at(-1), { upload: bytes, lines: renderer.vertexCount / 2 });
      }
      gl.bufferData = bufferData;
    }
    if (run('cadence')) {
      // These timestamps exercise policy. They are not measurements of device FPS.
      for (const hz of [60, 120, 144]) {
        reset(48, { adaptiveLineDetail: true, autoAdaptiveLineDetail: true });
        let clock = performance.now();
        pn._lineDetailStartupTime = clock - 3100;
        pn._resetSimulationClock(clock);
        function phase(rate, seconds) {
          for (let i = 0; i < rate * seconds; i++) {
            pn.posX.fill(40);
            pn.posY.fill(40);
            pn.velX.fill(0);
            pn.velY.fill(0);
            pn.update(clock += 1000 / rate);
            stop();
          }
          return pn._lineDetailQualityIndex;
        }
        const initial = phase(hz, 1.2), slowed = phase(60, 1.3), recovered = phase(hz, 3.3);
        rows.push({ metric: 'simulated Hz', count: hz, initial, slowed, recovered });
      }
    }
    if (run('live') || mode === 'defaults') {
      const defaults = mode === 'defaults';
      const automatic = defaults ? pn.options.autoAdaptiveLineDetail : true;
      const update = pn.update;
      const times = [], durations = [], lines = [];
      pn.update = function(ts) {
        const start = performance.now();
        update.call(pn, ts);
        durations.push(performance.now() - start);
        times.push(ts);
        lines.push(renderer.vertexCount / 2);
      };
      const scenes = [[1000, false], [15000, false], [15000, true]];
      if (defaults) scenes.splice(1, 0, [5000, false]);
      for (const [count, collision] of scenes) {
        reset(count, { autoAdaptiveLineDetail: automatic, particleCollision: collision });
        pn._ensureAnimationLoop();
        await new Promise(r => setTimeout(r, 2600));
        times.length = durations.length = lines.length = 0;
        await new Promise(r => setTimeout(r, 2400));
        stop();
        if (times.length < 2 || pn.o.length !== count) throw Error('Incomplete workload');
        const gaps = times.slice(1).map((t, i) => t - times[i]);
        rows.push({ metric: collision ? 'live collisions' : 'live', count,
          fps: +(gaps.length * 1000 / (times.at(-1) - times[0])).toFixed(2),
          p95Gap: quantile(gaps, .95), ms: quantile(durations, .5), p95: quantile(durations, .95),
          lines: quantile(lines, .5), frames: times.length, automatic, adaptive: pn.options.adaptiveLineDetail });
      }
    }
    if (gl.isContextLost() || gl.getError()) throw Error('WebGL error');
    return rows;
  }, { trial, mode });
  await page.close();
  if (errors.length) throw Error(errors.join('\n'));
  return rows;
}

async function blank(browser) {
  const page = await browser.newPage();
  const fps = await page.evaluate(async () => {
    const samples = [];
    await new Promise(done => {
      function step(ts) {
        samples.push(ts);
        if (samples.length < 10 || ts - samples[8] < 1200) requestAnimationFrame(step);
        else done();
      }
      requestAnimationFrame(step);
    });
    return +((samples.length - 9) * 1000 / (samples.at(-1) - samples[8])).toFixed(2);
  });
  await page.close();
  return fps;
}

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const result = { version: browser.version(), mode, runs: [] };
    for (let trial = 1; trial <= +repeats; trial++) {
      for (const build of a === b ? [0] : trial % 2 ? [0, 1] : [1, 0]) {
        const reference = ['live', 'all', 'defaults'].includes(mode) ? await blank(browser) : undefined;
        const rows = await sample(browser, [a, b][build], trial, mode);
        result.runs.push({ trial, build, reference, rows });
        fs.writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
        console.log(trial, build, rows.map(r => r.fps ?? r.ms ?? r.slowed).join(' '));
      }
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
