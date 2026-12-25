#!/usr/bin/env node

const fs = require('node:fs');
const { chromium } = require('playwright');

function parseArgs(argv) {
  const options = {
    blockTweakpane: false,
    expectDeferred: false,
    expectLazy: false,
    output: null
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--url') options.url = argv[++i];
    else if (arg === '--output') options.output = argv[++i];
    else if (arg === '--block-tweakpane') options.blockTweakpane = true;
    else if (arg === '--expect-deferred') options.expectDeferred = true;
    else if (arg === '--expect-lazy') options.expectLazy = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!options.url) throw new Error('--url is required');
  return options;
}

function isTweakpaneUrl(url) {
  return url.includes('/js/vendor/tweakpane-4.0.5.min.js');
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    if (options.blockTweakpane) {
      await context.route(url => isTweakpaneUrl(url.toString()), route => route.abort('blockedbyclient'));
    }
    const page = await context.newPage();
    const browserErrors = [];
    const responses = [];
    const failedRequests = [];
    page.on('console', message => {
      if (message.type() === 'error') browserErrors.push({ type: 'console', text: message.text() });
    });
    page.on('pageerror', error => browserErrors.push({ type: 'pageerror', text: String(error) }));
    page.on('response', response => responses.push(response.url()));
    page.on('requestfailed', request => failedRequests.push({
      url: request.url(),
      error: request.failure() && request.failure().errorText
    }));
    await page.addInitScript(() => {
      let instance;
      Object.defineProperty(window, 'particleInstance', {
        configurable: true,
        get: () => instance,
        set: value => {
          instance = value;
          window.__particleInstanceSetAt = performance.now();
          window.__particleInstanceReadyState = document.readyState;
        }
      });
    });

    await page.goto(options.url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => window.particleInstance, null, { timeout: 30000 });
    await page.waitForTimeout(300);
    // A cold GPU process can lose and restore its initial context during startup.
    await page.waitForFunction(() => window.particleInstance.glRenderer?.gl.isContextLost() === false,
      null, { timeout: 5000 });
    const initial = await page.evaluate(() => {
      const pn = window.particleInstance;
      const navigation = performance.getEntriesByType('navigation')[0];
      const container = document.getElementById('tp-container');
      const classicScripts = Array.from(document.querySelectorAll('script[src]:not([type])')).map(script => ({
        src: new URL(script.getAttribute('src'), document.baseURI).href,
        defer: script.defer,
        async: script.async
      }));
      return {
        readyState: document.readyState,
        particleInstanceSetAt: window.__particleInstanceSetAt,
        particleInstanceReadyState: window.__particleInstanceReadyState,
        domContentLoaded: navigation && navigation.domContentLoadedEventEnd,
        loadEvent: navigation && navigation.loadEventEnd,
        classicScripts,
        hotkeys: window.hotkeyManager ? Array.from(window.hotkeyManager.handlers.keys()).sort() : [],
        paneContainerCount: document.querySelectorAll('#tp-container').length,
        paneExists: Boolean(container),
        paneVisible: Boolean(container && getComputedStyle(container).display !== 'none'),
        paneHasControls: Boolean(container && container.querySelector('.tp-dfwv, .tp-rotv')),
        launcherVisible: Boolean(container && container.querySelector('.particle-controls-launcher')?.getClientRects().length),
        launcherOpacity: container ? Number(getComputedStyle(container).opacity) : 0,
        launcherExpanded: container?.querySelector('.particle-controls-launcher')?.getAttribute('aria-expanded'),
        paneOpen: Boolean(container && !container.querySelector('.particle-controls-body')?.hidden),
        particleCount: pn.o.length,
        rafActive: pn._rafActive,
        hasWebGl: Boolean(pn.glRenderer && pn.glRenderer.gl),
        webGlContextLost: Boolean(pn.glRenderer && pn.glRenderer.gl && pn.glRenderer.gl.isContextLost())
      };
    });
    initial.tweakpaneRequested = responses.some(isTweakpaneUrl);
    await page.locator('.particle-controls-launcher').hover();
    await page.waitForTimeout(260);
    const launcherHoverOpacity = await page.locator('#tp-container').evaluate(container =>
      Number(getComputedStyle(container).opacity));
    await page.mouse.move(640, 360);

    let afterFirstOpen = null;
    let afterRepeatToggle = null;
    if (!options.blockTweakpane && initial.hotkeys.includes('c')) {
      const startedAt = performance.now();
      await page.locator('.particle-controls-launcher').click();
      await page.waitForFunction(() => {
        const container = document.getElementById('tp-container');
        return window.particleSettingsUi && container && !container.querySelector('.particle-controls-body')?.hidden;
      }, null, { timeout: 30000 });
      await page.waitForFunction(() =>
        Number(getComputedStyle(document.getElementById('tp-container')).opacity) === 1,
        null, { timeout: 3000 });
      afterFirstOpen = await page.evaluate(() => {
        const container = document.getElementById('tp-container');
        return {
          paneContainerCount: document.querySelectorAll('#tp-container').length,
          paneVisible: getComputedStyle(container).display !== 'none',
          paneHasControls: Boolean(container.querySelector('.tp-dfwv, .tp-rotv')),
          paneOpen: !container.querySelector('.particle-controls-body').hidden,
          opacity: Number(getComputedStyle(container).opacity),
          launcherExpanded: container.querySelector('.particle-controls-launcher').getAttribute('aria-expanded'),
          hotkeys: Array.from(window.hotkeyManager.handlers.keys()).sort()
        };
      });
      afterFirstOpen.firstOpenMs = performance.now() - startedAt;
      afterFirstOpen.tweakpaneRequested = responses.some(isTweakpaneUrl);
      await page.keyboard.press('c');
      await page.waitForFunction(() => {
        const container = document.getElementById('tp-container');
        return container && container.querySelector('.particle-controls-body')?.hidden;
      }, null, { timeout: 5000 });
      await page.keyboard.press('c');
      await page.waitForFunction(() => {
        const container = document.getElementById('tp-container');
        return container && !container.querySelector('.particle-controls-body')?.hidden;
      }, null, { timeout: 5000 });
      await page.keyboard.press('c');
      await page.waitForFunction(() => {
        const container = document.getElementById('tp-container');
        return container && container.querySelector('.particle-controls-body')?.hidden;
      }, null, { timeout: 5000 });
      afterRepeatToggle = await page.evaluate(() => ({
        paneContainerCount: document.querySelectorAll('#tp-container').length,
        launcherVisible: document.querySelector('.particle-controls-launcher')?.getClientRects().length > 0,
        paneOpen: !document.querySelector('.particle-controls-body')?.hidden
      }));
      afterRepeatToggle.tweakpaneRequestCount = responses.filter(isTweakpaneUrl).length;
    }

    const expectedHotkeys = ['a', 'b', 'c', 'd', 'delete', 'escape', 'h', 'i', 'l', 'm', 'p', 'r', 's', 'v', 'w', 'z'];
    const expectedClassicScripts = ['Config.js', 'ColorUtils.js', 'PerformanceMonitor.js', 'ParticleRenderer.js',
      'GravityWellRendererGL.js', 'ParticleRendererGL.js', 'ParticleLifecycle.js',
      'ParticleNetwork.js', 'HotkeyManager.js'].map(file => new URL(`./js/${file}`, options.url).href);
    const localClassicScripts = initial.classicScripts
      .filter(script => new URL(script.src).origin === new URL(options.url).origin)
      .map(script => script.src);
    const assertions = {
      particleRuntimeHealthy: initial.particleCount > 0 && initial.rafActive &&
        initial.hasWebGl && !initial.webGlContextLost,
      desktopStartsWithOneThousandParticles: initial.particleCount === 1000,
      expectedClassicScriptOrder: JSON.stringify(localClassicScripts) === JSON.stringify(expectedClassicScripts) ||
        (localClassicScripts.length === 1 && new URL(localClassicScripts[0]).pathname.endsWith('/js/dist/core.min.js'))
    };
    if (!options.blockTweakpane) {
      assertions.hotkeysAvailable = JSON.stringify(initial.hotkeys) === JSON.stringify(expectedHotkeys);
      assertions.firstOpenWorked = Boolean(
        afterFirstOpen && afterFirstOpen.paneVisible && afterFirstOpen.paneOpen &&
        afterFirstOpen.launcherExpanded === 'true' && afterFirstOpen.opacity === 1 && afterFirstOpen.paneHasControls &&
        afterFirstOpen.paneContainerCount === 1
      );
      assertions.launcherFadesUntilHovered = initial.launcherOpacity < 0.4 && launcherHoverOpacity > 0.75;
      assertions.repeatToggleReusesPane = Boolean(
        afterRepeatToggle && afterRepeatToggle.launcherVisible && !afterRepeatToggle.paneOpen &&
        afterRepeatToggle.paneContainerCount === 1 && afterRepeatToggle.tweakpaneRequestCount === 1
      );
      assertions.noBrowserErrors = browserErrors.length === 0 && failedRequests.length === 0;
    }
    if (options.expectDeferred) {
      assertions.localClassicScriptsDeferred = initial.classicScripts
        .filter(script => new URL(script.src).origin === new URL(options.url).origin)
        .every(script => script.defer && !script.async);
      assertions.analyticsIndependent = initial.classicScripts.some(script =>
        script.src === 'https://stats.hamzae.com/t.js' && script.async && !script.defer);
      assertions.engineStartedAfterParse = initial.particleInstanceReadyState === 'interactive';
    }
    if (options.expectLazy) {
      assertions.paneSkippedInitially = initial.paneExists && initial.paneVisible && initial.launcherVisible &&
        initial.launcherExpanded === 'false' && !initial.paneOpen && !initial.paneHasControls && !initial.tweakpaneRequested;
      if (!options.blockTweakpane) {
        assertions.tweakpaneLoadedOnOpen = Boolean(afterFirstOpen && afterFirstOpen.tweakpaneRequested);
      }
    }
    if (options.blockTweakpane && options.expectLazy) {
      assertions.blockedCdnDidNotAffectStartup = JSON.stringify(initial.hotkeys) === JSON.stringify(expectedHotkeys) &&
        initial.paneExists && initial.launcherVisible && !initial.paneOpen && !initial.tweakpaneRequested;
    }

    const passed = Object.values(assertions).every(Boolean);
    const result = {
      passed,
      assertions,
      initial,
      launcherHoverOpacity,
      afterFirstOpen,
      afterRepeatToggle,
      browserErrors,
      failedRequests
    };
    if (options.output) fs.writeFileSync(options.output, JSON.stringify(result, null, 2) + '\n');
    console.log('RESULTS_JSON=' + JSON.stringify(result));
    if (!passed) process.exitCode = 2;
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error && error.stack ? error.stack : error);
  process.exitCode = 1;
});
