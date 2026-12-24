#!/usr/bin/env node
// Compare the centered burst before a benchmark replaces it with random particles.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const [baseline, candidate] = process.argv.slice(2);
if (!baseline || !candidate) {
  throw new Error('Usage: rtk node scripts/benchmark-startup.js <baseline-url> <candidate-url>');
}

async function measure(browser, url, trails) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // Time the animation itself without waiting for external services.
  await page.route('https://stats.hamzae.com/**', route =>
    route.fulfill({ contentType: 'application/javascript', body: '' }));
  await page.route('https://fonts.googleapis.com/**', route =>
    route.fulfill({ contentType: 'text/css', body: '' }));
  await page.addInitScript(enableTrails => {
    let seed = 34;
    Math.random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
    window.samples = [];
    const request = window.requestAnimationFrame;
    window.requestAnimationFrame = callback => request.call(window, time => {
      const pn = window.particleInstance;
      if (!pn || callback !== pn.update) return callback(time);
      pn.options.trails = enableTrails;
      const start = performance.now();
      callback(time);
      window.samples.push({
        start, duration: performance.now() - start,
        lines: pn.glRenderer?.vertexCount / 2, particles: pn.numParticles
      });
    });
  }, trails);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.samples.length > 2 &&
    window.samples.at(-1).start - window.samples[0].start > 1520);
  const result = await page.evaluate(() => {
    const frames = window.samples.filter(sample => sample.start - window.samples[0].start < 1500);
    const times = frames.map(frame => frame.duration).sort((a, b) => a - b);
    const gaps = frames.slice(1).map((frame, index) => frame.start - frames[index].start);
    const renderer = window.particleInstance.glRenderer;
    return {
      medianUpdateMs: +times[Math.floor(times.length / 2)].toFixed(2),
      fps: +(frames.length / 1.5).toFixed(2),
      minFps: +(1000 / Math.max(...gaps)).toFixed(2),
      peakLines: Math.max(...frames.map(frame => frame.lines)),
      lineBufferKiB: (renderer.positions.byteLength + renderer.colors.byteLength) / 1024,
      healthy: !renderer.gl.isContextLost() && frames.every(frame =>
        frame.particles === 1000 && Number.isFinite(frame.lines))
    };
  });
  await page.close();
  assert.deepEqual(errors, []);
  assert(result.healthy, 'invalid particle count or lost WebGL context');
  return result;
}

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const warmup = await browser.newPage();
    await warmup.goto(candidate, { waitUntil: 'domcontentloaded' });
    await warmup.waitForFunction(() => performance.now() > 1800 &&
      window.particleInstance?.glRenderer?.gl.isContextLost() === false);
    await warmup.close();
    const runs = [];
    for (const trails of [false, true]) {
      for (let trial = 1; trial <= 3; trial++) {
        const order = trial % 2 ? [baseline, candidate] : [candidate, baseline];
        for (const url of order) {
          runs.push({ url, trails, trial, ...await measure(browser, url, trails) });
        }
      }
    }
    console.log(JSON.stringify(runs, null, 2));
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
