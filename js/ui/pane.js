import { rgbArrayToHex, randInt, rand01, randBool, randHex } from './utils.js';
import { applyParamsToNetwork, applyPhysicsParamsToNetwork } from './applyParams.js';
import { setCollisionSound } from './collisionAudio.js';
import { mountMobileControls } from './mobileControls.js';
import { createGravityWellPresetBrowser } from './gravityWellPresetBrowser.js';

// Module imports are cached by the browser. Tests can load the same tools
// without showing Controls or launching a live benchmark.
const TWEAKPANE_URL = '../vendor/tweakpane-4.0.5.min.js';
window.loadParticleBenchmark = async () => {
  await import('../Benchmark.js');
  return window.BenchmarkSystem;
};
window.loadGravityWellPresets = async () => {
  await import('../GravityWellPresets.js');
  return window.GravityWellPresets;
};

async function startBenchmark(pn) {
  try {
    if (!window._benchmarkRunner) {
      const Benchmark = await window.loadParticleBenchmark();
      if (pn !== window.particleInstance || pn._destroyed || window._benchmarkRunner) return;
      window._benchmarkRunner = new Benchmark(pn);
    }
    await window._benchmarkRunner.start();
  } catch (error) {
    console.error('Benchmark unavailable', error);
    window.hotkeyManager?.showToast('Benchmark unavailable');
  }
}

const PARTICLE_FORCE_SLIDER_STEP = 0.05;
const PARTICLE_FORCE_RECOMMENDED_MIN = 1.5;
const PARTICLE_FORCE_RECOMMENDED_MAX = 5;
const AUTO_LINE_DETAIL_STARTUP_DELAY_MS = 2000;
const AUTO_LINE_DETAIL_SAMPLE_MS = 1000;
const AUTO_LINE_DETAIL_LOW_FPS = 30;
const AUTO_LINE_DETAIL_HIGH_FPS = 40;
const AUTO_LINE_DETAIL_LOW_WINDOWS = 2;
const AUTO_LINE_DETAIL_HIGH_WINDOWS = 5;
const RESETTABLE_PHYSICS_KEYS = [
  'particleRepulsion', 'particleCollision', 'particleAttraction', 'particleAttractionForce',
  'particleInteractionDistance', 'particleRepulsionForce', 'interactive', 'attractionRange',
  'attractionIntensity', 'repulsionRange', 'repulsionIntensity', 'speed', 'boundaryMode',
  'curvedDrift', 'curvedDriftCurvature', 'curvedDriftNoiseSpeed', 'gatherRadius',
  'gravityWellsEnabled', 'gravityWellAccelerationCapped', 'gravityWellAccelerationLimit',
  'gravityWellForceMultiplier', 'gravityWellSpin', 'cursorCaptureForceMultiplier',
  'cursorCaptureMaxSpeed'
];
let paneBuildPromise = null;
let activeUi = null;
let mobileControls = null;
let lifecycleGeneration = 0;

function describeObjectSelection(action, result) {
  if (!result || (!result.particles && !result.wells)) {
    if (action === 'Pasted') return 'Nothing to paste';
    if (action === 'Selected') return 'Nothing to select';
    return 'Nothing selected';
  }
  const parts = [];
  if (result.particles) parts.push(`${result.particles} particle${result.particles === 1 ? '' : 's'}`);
  if (result.wells) parts.push(`${result.wells} well${result.wells === 1 ? '' : 's'}`);
  return `${action} ${parts.join(' + ')}`;
}

function showObjectSelectionToast(message) {
  if (window.hotkeyManager && typeof window.hotkeyManager.showToast === 'function') {
    window.hotkeyManager.showToast(message, { duration: 1500 });
  }
}

function installAutoAdaptiveLineDetail(pn, params) {
  if (!pn || !pn.performanceMonitor || typeof pn.performanceMonitor.update !== 'function') return null;
  if (pn._adaptiveLineDetailController) {
    pn._adaptiveLineDetailController.attachParams(params);
    return pn._adaptiveLineDetailController;
  }

  const monitor = pn.performanceMonitor;
  const originalMonitorUpdate = monitor.update;
  const paramTargets = new Set();
  const bindingTargets = new Set();
  const initialAdaptiveLineDetail = pn.options && pn.options.adaptiveLineDetail === true;
  let startupUntil = performance.now() + AUTO_LINE_DETAIL_STARTUP_DELAY_MS;
  let windowStart = null;
  let windowFrames = 0;
  let lowWindows = 0;
  let highWindows = 0;
  let autoOwned = false;
  let denseScene = false;
  let manualOverride = false;
  let paused = document.hidden;
  let syncingBindings = false;
  let destroyed = false;

  function resetSampling() {
    windowStart = null;
    windowFrames = 0;
    lowWindows = 0;
    highWindows = 0;
  }

  function writeAdaptiveLineDetail(enabled) {
    const value = enabled === true;
    if (pn.options) pn.options.adaptiveLineDetail = value;
    paramTargets.forEach(target => { target.adaptiveLineDetail = value; });
    syncingBindings = true;
    try {
      bindingTargets.forEach(binding => {
        if (binding && typeof binding.refresh === 'function') binding.refresh();
      });
    } finally {
      syncingBindings = false;
    }
  }

  const controller = {
    initialAdaptiveLineDetail,
    attachParams(target, binding) {
      if (target) {
        paramTargets.add(target);
        target.adaptiveLineDetail = pn.options && pn.options.adaptiveLineDetail === true;
      }
      if (binding) {
        bindingTargets.add(binding);
        if (typeof binding.refresh === 'function') binding.refresh();
      }
    },
    // Protect the first expensive frame, before there is a low-FPS history.
    // Keep automatic detail active while a full traversal would still be expensive.
    observePairWork(work) {
      denseScene = work >= (denseScene ? 350000 : 500000);
      if (!denseScene || manualOverride || destroyed || pn.options.autoAdaptiveLineDetail === false) return;
      if (!pn.options.adaptiveLineDetail) {
        autoOwned = true;
        resetSampling();
        writeAdaptiveLineDetail(true);
      }
    },
    noteManualChange(enabled) {
      if (destroyed) return;
      manualOverride = true;
      autoOwned = false;
      resetSampling();
      writeAdaptiveLineDetail(enabled);
    },
    isSyncingBindings() {
      return syncingBindings;
    },
    syncConfig() {
      if (destroyed || !pn.options) return;
      if (pn.options.autoAdaptiveLineDetail === false) {
        resetSampling();
        if (autoOwned) {
          autoOwned = false;
          writeAdaptiveLineDetail(false);
        }
      }
    },
    pause() {
      paused = true;
      resetSampling();
    },
    resume() {
      paused = false;
      resetSampling();
    },
    reset(now = performance.now()) {
      manualOverride = false;
      denseScene = false;
      autoOwned = false;
      paused = document.hidden;
      startupUntil = now + AUTO_LINE_DETAIL_STARTUP_DELAY_MS;
      resetSampling();
      writeAdaptiveLineDetail(initialAdaptiveLineDetail);
    },
    recordFrame(now = performance.now()) {
      if (destroyed || !pn.options) return;
      if (pn.options.autoAdaptiveLineDetail === false) {
        controller.syncConfig();
        return;
      }
      if (paused || document.hidden || pn._destroyed || !pn._rafActive || pn._rafId == null) {
        resetSampling();
        return;
      }
      if (!Number.isFinite(now) || now < startupUntil) {
        resetSampling();
        return;
      }
      if (windowStart == null || now < windowStart) {
        windowStart = now;
        windowFrames = 0;
        return;
      }

      windowFrames++;
      const elapsed = now - windowStart;
      if (elapsed < AUTO_LINE_DETAIL_SAMPLE_MS) return;
      const fps = windowFrames * 1000 / elapsed;
      windowStart = now;
      windowFrames = 0;

      if (autoOwned) {
        lowWindows = 0;
        highWindows = !denseScene && fps > AUTO_LINE_DETAIL_HIGH_FPS ? highWindows + 1 : 0;
        if (highWindows >= AUTO_LINE_DETAIL_HIGH_WINDOWS) {
          autoOwned = false;
          resetSampling();
          writeAdaptiveLineDetail(false);
        }
        return;
      }

      highWindows = 0;
      if (manualOverride || pn.options.adaptiveLineDetail === true) {
        lowWindows = 0;
        return;
      }
      lowWindows = fps < AUTO_LINE_DETAIL_LOW_FPS ? lowWindows + 1 : 0;
      if (lowWindows >= AUTO_LINE_DETAIL_LOW_WINDOWS) {
        autoOwned = true;
        resetSampling();
        writeAdaptiveLineDetail(true);
        if (window.hotkeyManager && typeof window.hotkeyManager.showToast === 'function') {
          window.hotkeyManager.showToast('Adaptive Line Detail enabled — low FPS.', { duration: 1500 });
        }
      }
    },
    getState() {
      return { startupUntil, lowWindows, highWindows, autoOwned, manualOverride, paused, destroyed };
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      resetSampling();
      if (monitor.update === wrappedMonitorUpdate) monitor.update = originalMonitorUpdate;
      paramTargets.clear();
      bindingTargets.clear();
      if (pn._adaptiveLineDetailController === controller) pn._adaptiveLineDetailController = null;
    }
  };

  function wrappedMonitorUpdate() {
    const result = originalMonitorUpdate.apply(this, arguments);
    const frameTime = Number.isFinite(pn._lastUpdateTime) ? pn._lastUpdateTime : performance.now();
    controller.recordFrame(frameTime);
    return result;
  }

  monitor.update = wrappedMonitorUpdate;
  pn._adaptiveLineDetailController = controller;
  controller.attachParams(params);
  return controller;
}

window.addEventListener('particle-object-selection', event => {
  showObjectSelectionToast(describeObjectSelection('Selected', event && event.detail));
});

function isEditableHotkeyTarget(event) {
  const target = event && event.target;
  return Boolean(target && target.closest && target.closest('input, textarea, select, [contenteditable="true"]'));
}

function handleContextualControlsHotkey(pn, event, toggleControls) {
  if (event && event.repeat) return;
  if (event && (event.ctrlKey || event.metaKey)) {
    if (isEditableHotkeyTarget(event)) return;
    const result = pn && typeof pn.copyObjectSelection === 'function' ? pn.copyObjectSelection() : null;
    if (result) {
      event.preventDefault();
      showObjectSelectionToast(describeObjectSelection('Copied', result));
    }
    return;
  }
  if (pn && typeof pn.randomizeGravityWellColorsUnderPointer === 'function' &&
      pn.randomizeGravityWellColorsUnderPointer()) return;
  toggleControls();
}

function handlePasteSelectionHotkey(pn, event) {
  if (!event || (!event.ctrlKey && !event.metaKey) || event.repeat) return;
  if (isEditableHotkeyTarget(event)) return;
  event.preventDefault();
  const result = pn && typeof pn.pasteObjectSelection === 'function' ? pn.pasteObjectSelection() : null;
  showObjectSelectionToast(describeObjectSelection('Pasted', result));
}

function handleUndoSelectionHotkey(pn, event) {
  if (!event || (!event.ctrlKey && !event.metaKey) || event.shiftKey || event.repeat) return;
  if (isEditableHotkeyTarget(event)) return;
  const result = pn && typeof pn.undoObjectSelection === 'function' ? pn.undoObjectSelection() : null;
  if (!result) return;
  event.preventDefault();
  showObjectSelectionToast(describeObjectSelection(result.action === 'delete' ? 'Restored' : 'Removed', result));
}

function handleSelectAllHotkey(pn, event) {
  if (!event || (!event.ctrlKey && !event.metaKey) || event.repeat) return;
  if (isEditableHotkeyTarget(event)) return;
  event.preventDefault();
  const result = pn && typeof pn.selectAllObjects === 'function' ? pn.selectAllObjects() : null;
  showObjectSelectionToast(describeObjectSelection('Selected', result));
}

function handleDeleteSelectionHotkey(pn) {
  const result = pn && typeof pn.deleteObjectSelection === 'function' ? pn.deleteObjectSelection() : null;
  if (result) {
    showObjectSelectionToast(describeObjectSelection('Deleted', result));
    return;
  }
  if (pn && typeof pn.removeGravityWellUnderPointer === 'function') pn.removeGravityWellUnderPointer();
}

function handleGravityWellInfoHotkey(pn, event, manager = window.hotkeyManager) {
  if (event && event.repeat) return;
  const enabled = pn && typeof pn.toggleGravityWellInfo === 'function'
    ? pn.toggleGravityWellInfo()
    : false;
  if (manager && typeof manager.showToast === 'function') {
    manager.showToast(`Gravity well info: ${enabled ? 'Enabled' : 'Disabled'}`, { duration: 1500 });
  }
}

function recommendedParticleForceMaximum(pn) {
  const particleCount = Number.isFinite(pn && pn.numParticles) ? Math.max(0, pn.numParticles) : 0;
  const distance = Number.isFinite(pn && pn.options && pn.options.particleInteractionDistance)
    ? Math.max(0, pn.options.particleInteractionDistance)
    : 0;
  const width = Number.isFinite(pn && pn.i && pn.i.size && pn.i.size.width) ? Math.max(0, pn.i.size.width) : 0;
  const height = Number.isFinite(pn && pn.i && pn.i.size && pn.i.size.height) ? Math.max(0, pn.i.size.height) : 0;
  const canvasArea = width * height;
  if (canvasArea <= 0) return PARTICLE_FORCE_RECOMMENDED_MAX;

  const neighbors = Math.max(0, particleCount - 1) * Math.PI * distance * distance / canvasArea;
  const scaledMaximum = PARTICLE_FORCE_RECOMMENDED_MAX / Math.sqrt(Math.max(1, neighbors));
  const clampedMaximum = Math.max(
    PARTICLE_FORCE_RECOMMENDED_MIN,
    Math.min(PARTICLE_FORCE_RECOMMENDED_MAX, scaledMaximum)
  );
  return Math.ceil(clampedMaximum * 4) / 4;
}

// Keep a lightweight launcher visible while the full settings UI remains lazy-loaded.
function ensurePaneContainer() {
  let el = document.getElementById('tp-container');
  if (!el) {
    el = document.createElement('div');
    el.id = 'tp-container';
    el.className = 'particle-controls-shell';
    const launcher = document.createElement('button');
    launcher.type = 'button';
    launcher.className = 'particle-controls-launcher';
    launcher.setAttribute('aria-controls', 'particle-controls-body');
    launcher.setAttribute('aria-expanded', 'false');
    launcher.innerHTML = '<span>Controls</span><span aria-hidden="true">≡</span>';
    const body = document.createElement('div');
    body.id = 'particle-controls-body';
    body.className = 'particle-controls-body';
    body.hidden = true;
    launcher.addEventListener('click', () => invokePaneAction(ui => ui.togglePane()));
    el.append(launcher, body);
    document.body.appendChild(el);
  }
  return el;
}

function buildParamsFromNetwork(pn) {
  const o = pn.options || {};
  return {
    // Background
    background: o.background || '#000000',

    // Particles
    particleColor: o.particleColor || '#ffffff',
    particleSize: o.particleSize != null ? o.particleSize : 1,
    particleColorCycling: !!o.particleColorCycling,
    particleCyclingSpeed: o.particleCyclingSpeed != null ? o.particleCyclingSpeed : 10,
    particleRepulsion: !!o.particleRepulsion,
    particleAttraction: !!o.particleAttraction,
    particleAttractionForce: o.particleAttractionForce != null ? o.particleAttractionForce : 5,
    particleCollision: !!o.particleCollision,
    collisionSound: !!pn._collisionAudio,

    // Lines
    gradientEffect: o.gradientEffect !== false,
    gradientColor1: o.gradientColor1 || '#00bfff',
    gradientColor2: o.gradientColor2 || '#ff4500',
    lineColorCycling: o.lineColorCycling !== false,
    lineCyclingSpeed: o.lineCyclingSpeed != null ? o.lineCyclingSpeed : 50,
    randomizeDistanceColors: !!o.randomizeDistanceColors,
    colorDifferentiationMethod: (o.colorDifferentiationMethod || 'hueDistance'),
    distanceColorCyclingSpeed: o.distanceColorCyclingSpeed != null ? o.distanceColorCyclingSpeed : (o.lineCyclingSpeed != null ? o.lineCyclingSpeed : 50),

    // Interaction
    interactive: o.interactive !== false,
    proximityEffectColor: o.proximityEffectColor || '#ff0000',
    proximityEffectDistance: o.proximityEffectDistance != null ? o.proximityEffectDistance : 100,
    // UI shows radius in px; internal stores units (px/10)
    attractionRange: o.attractionRange != null ? (o.attractionRange * 10) : 10,
    attractionIntensity: o.attractionIntensity != null ? o.attractionIntensity : 1,
    repulsionRange: o.repulsionRange != null ? (o.repulsionRange * 10) : 10,
    repulsionIntensity: o.repulsionIntensity != null ? o.repulsionIntensity : 1,

    // Physics
    speed: typeof o.velocity === 'number' ? o.velocity : 0.66,
    density: pn.options && pn.options.density ? pn.options.density : 10000,
    boundaryMode: o.boundaryMode || 'bounce',

    // Effects
    opacity: o.opacity != null ? o.opacity : 0.7,
    useDistanceEffect: !!o.useDistanceEffect,
    maxColorChangeDistance: o.maxColorChangeDistance != null ? o.maxColorChangeDistance : 120,
    startColor: o.startColor || '#0BDA51',
    endColor: o.endColor || '#BF00FF',
    lineConnectionDistance: o.lineConnectionDistance != null ? o.lineConnectionDistance : 120,
    adaptiveLineDetail: o.adaptiveLineDetail === true,
    cellularLineClusters: o.cellularLineClusters === true,
    blackHoleLineColor: o.blackHoleLineColor === true,
    particleInteractionDistance: o.particleInteractionDistance != null ? o.particleInteractionDistance : 50,
    particleRepulsionForce: o.particleRepulsionForce != null ? o.particleRepulsionForce : 5,

    // Perf
    performanceOverlay: !!o.performanceOverlay,
    autoAdaptiveLineDetail: o.autoAdaptiveLineDetail === true,

    // Trails
    trails: !!o.trails,
    trailFade: o.trailFade != null ? o.trailFade : 0.08,

    // Electric lines
    lineJitter: !!o.lineJitter,
    lineJitterSegments: o.lineJitterSegments != null ? o.lineJitterSegments : 6,
    lineJitterAmplitude: o.lineJitterAmplitude != null ? o.lineJitterAmplitude : 0.12,

    // Curved drift motion
    curvedDrift: !!o.curvedDrift,
    // Expose UI 1..100 (100 => internal 0.20)
    curvedDriftCurvature: o.curvedDriftCurvature != null ? Math.round(o.curvedDriftCurvature * 500) : 60,
    curvedDriftNoiseSpeed: o.curvedDriftNoiseSpeed != null ? o.curvedDriftNoiseSpeed : 1.5,

    // Gather
    gatherRadius: o.gatherRadius != null ? o.gatherRadius : 100,

    // Gravity wells
    gravityWellsEnabled: o.gravityWellsEnabled !== false,
    gravityWellPresetOrbitAssist: pn.gravityWellPresetOrbitAssist !== false,
    gravityWellMotion: o.gravityWellMotion || 'system',
    gravityWellAccelerationCapped: pn.gravityWellAccelerationCapped !== false,
    gravityWellAccelerationLimit: Number.isFinite(pn.gravityWellAccelerationLimit) ? pn.gravityWellAccelerationLimit : 1.5,
    gravityWellForceMultiplier: Number.isFinite(o.gravityWellForceMultiplier) ? o.gravityWellForceMultiplier : 1,
    gravityWellSpin: Number.isFinite(o.gravityWellSpin) ? o.gravityWellSpin : 0.2,
    cursorCaptureForceMultiplier: Number.isFinite(o.cursorCaptureForceMultiplier) ? o.cursorCaptureForceMultiplier : 1,
    cursorCaptureMaxSpeed: Number.isFinite(o.cursorCaptureMaxSpeed) ? o.cursorCaptureMaxSpeed : 2.64,
  };
}

// Ensure global access for scripted tweaks
window.applyParamsToNetwork = applyParamsToNetwork;

async function buildPane() {
  const pn = window.particleInstance;
  const generation = lifecycleGeneration;
  if (!pn || pn._destroyed) return null;
  const [{ Pane }] = await Promise.all([import(TWEAKPANE_URL), window.loadGravityWellPresets()]);
  if (generation !== lifecycleGeneration || pn !== window.particleInstance || pn._destroyed) return null;

  // Color methods array (shared by hotkey handler and randomize function)
  const colorMethods = ['hueDistance','complementary','triadic','analogous','labPerceptual','wcagContrast'];

  const container = ensurePaneContainer();
  const paneBody = container.querySelector('.particle-controls-body');
  const paneLauncher = container.querySelector('.particle-controls-launcher');
  const pane = new Pane({ container: paneBody });

  const PARAMS = buildParamsFromNetwork(pn);
  const adaptiveLineDetailController = pn._adaptiveLineDetailController;
  // Snapshot current as reset baseline rather than global defaults
  const DEFAULTS = { ...PARAMS, collisionSound: false };
  // A speed shortcut can run before the lazy panel is created.
  if (Number.isFinite(pn._initialControlSpeed)) DEFAULTS.speed = pn._initialControlSpeed;
  if (adaptiveLineDetailController) {
    DEFAULTS.adaptiveLineDetail = adaptiveLineDetailController.initialAdaptiveLineDetail;
  }
  const STARTUP_PHYSICS = RESETTABLE_PHYSICS_KEYS.reduce((physics, key) => {
    physics[key] = DEFAULTS[key];
    return physics;
  }, {});
  const forceProfileDefaults = {
    attraction: {
      distance: DEFAULTS.particleInteractionDistance,
      force: DEFAULTS.particleAttractionForce
    },
    repulsion: {
      distance: DEFAULTS.particleInteractionDistance,
      force: DEFAULTS.particleRepulsionForce
    }
  };
  const forceProfiles = {
    attraction: { ...forceProfileDefaults.attraction },
    repulsion: { ...forceProfileDefaults.repulsion }
  };
  let refreshingParticleForceControls = false;

  function forceParamKey(mode) {
    return mode === 'attraction' ? 'particleAttractionForce' : 'particleRepulsionForce';
  }

  function captureParticleForceProfile(mode) {
    if (!mode || !forceProfiles[mode]) return;
    forceProfiles[mode].distance = PARAMS.particleInteractionDistance;
    forceProfiles[mode].force = PARAMS[forceParamKey(mode)];
  }

  function restoreParticleForceProfile(mode) {
    const profile = forceProfiles[mode];
    if (!profile) return;
    PARAMS.particleInteractionDistance = profile.distance;
    PARAMS[forceParamKey(mode)] = profile.force;
  }

  function resetParticleForceProfiles() {
    Object.assign(forceProfiles.attraction, forceProfileDefaults.attraction);
    Object.assign(forceProfiles.repulsion, forceProfileDefaults.repulsion);
  }

  function currentParticleForceMode() {
    if (PARAMS.particleAttraction && !PARAMS.particleRepulsion) return 'attraction';
    if (PARAMS.particleRepulsion && !PARAMS.particleAttraction) return 'repulsion';
    return null;
  }

  function doResetPhysics() {
    changeCollisionSound(false);
    const nextPhysics = { ...STARTUP_PHYSICS };
    const activePreset = pn.activeGravityWellPreset && window.GravityWellPresets
      ? window.GravityWellPresets.get(pn.activeGravityWellPreset.id)
      : null;
    if (activePreset) {
      nextPhysics.speed = activePreset.motion.velocity;
      nextPhysics.gravityWellSpin = activePreset.motion.gravityWellSpin;
      nextPhysics.gravityWellForceMultiplier = activePreset.motion.gravityWellForceMultiplier;
      nextPhysics.gravityWellAccelerationCapped = activePreset.motion.gravityWellAccelerationCapped;
      nextPhysics.gravityWellAccelerationLimit = activePreset.motion.gravityWellAccelerationLimit;
      nextPhysics.curvedDrift = activePreset.motion.curvedDrift;
    }
    resetParticleForceProfiles();
    applyPhysicsParamsToNetwork(pn, nextPhysics);
    Object.assign(PARAMS, nextPhysics);
    if (activePreset && typeof pn._setPresetRecommendedMotionActive === 'function') {
      pn._setPresetRecommendedMotionActive(true);
    }
    pn._gatherActive = false;
    if (typeof pn._clearInteractivePointerForces === 'function') pn._clearInteractivePointerForces();
    else {
      pn.attractionForce = null;
      pn.repulsionForce = null;
      if (typeof pn._stopCursorCapture === 'function') pn._stopCursorCapture();
    }
    updateParticleForceRanges(true);
    updateGravityLimitState();
    updateVisibility();
    refreshPhysicsControls();
    if (window.hotkeyManager && typeof window.hotkeyManager.showToast === 'function') {
      window.hotkeyManager.showToast('Physics reset', { duration: 1500 });
    }
  }
  const initialRecommendedParticleForceMaximum = recommendedParticleForceMaximum(pn);
  const WELL_PARAMS = {
    radius: pn.options.gravityWellRadius || 150,
    strength: pn.options.gravityWellStrength || 12,
    innerColor: pn.options.blackHoleInnerColor || '#ff8080',
    outerColor: pn.options.blackHoleOuterColor || '#3633ff'
  };

  // Shared reset that truly restores defaults and clears transient state
  function doReset() {
    changeCollisionSound(false);
    if (adaptiveLineDetailController) adaptiveLineDetailController.reset();
    Object.keys(DEFAULTS).forEach(k => { PARAMS[k] = DEFAULTS[k]; });
    resetParticleForceProfiles();
    pn.gravityWellInfoExpanded = false;
    applyParamsToNetwork(pn, PARAMS);
    // Clear transient forces and effects
    try {
      if (pn) {
        pn.attractionForce = null;
        pn.repulsionForce = null;
        pn._gatherActive = false;
        if (typeof pn._stopCursorCapture === 'function') pn._stopCursorCapture();
        pn.forceHueSweep = false;
        if (typeof pn.resetGravityWellPreset === 'function') pn.resetGravityWellPreset();
        if (typeof pn.clearGravityWells === 'function') pn.clearGravityWells();
        // Wipe 2D canvas (clear trails immediately)
        if (pn.g && pn.i && pn.i.size) {
          pn.g.clearRect(0, 0, pn.i.size.width, pn.i.size.height);
        }
        // Wipe GL buffers
        if (pn.glRenderer && pn.glRenderer.gl) {
          const gl = pn.glRenderer.gl;
          gl.clear(gl.COLOR_BUFFER_BIT);
        }
        // Rebuild particles for a pristine state
        if (typeof pn._rebuildOnResize === 'function') pn._rebuildOnResize();
      }
    } catch (_) {}
    updateParticleForceRanges(true);
    updateVisibility();
    if (typeof pane.refresh === 'function') {
      refreshingParticleForceControls = true;
      try {
        pane.refresh();
      } finally {
        refreshingParticleForceControls = false;
      }
    }
  }

  // Top-level Performance Overlay checkbox (pinned at top)
  pane.addBinding(PARAMS, 'performanceOverlay', { label: 'Performance Overlay' })
    .on('change', () => applyParamsToNetwork(pn, PARAMS));

  // Changing what is shown must never change the simulation settings.
  const view = { advanced: false };
  const advancedSwitch = pane.addBinding(view, 'advanced', { label: 'Advanced Settings' })
    .on('change', () => updateVisibility());
  advancedSwitch.element.title = 'Show detailed line effects, particle forces, well physics and interaction settings.';

  // Tabs to compact the UI
  const tabs = pane.addTab({ pages: [
    { title: 'Main' },
    { title: 'Wells' },
    { title: 'Advanced' },
  ]});

  // Quick
  const main = tabs.pages[0];
  const mainBg = main.addFolder({ title: 'Background', expanded: true });
  mainBg.addBinding(PARAMS, 'background', { view: 'color', label: 'Background' }).on('change', () => applyParamsToNetwork(pn, PARAMS));
  // Lines (core)
  const mainLines = main.addFolder({ title: 'Lines', expanded: true });
  const bindAutoDetail = mainLines.addBinding(PARAMS, 'autoAdaptiveLineDetail', { label: 'Auto Line Detail' })
    .on('change', () => {
      if (PARAMS.autoAdaptiveLineDetail) adaptiveLineDetailController?.reset();
      applyParamsToNetwork(pn, PARAMS);
    });
  bindAutoDetail.element.title = 'Adjust line detail automatically in crowded scenes. Leave off to choose detail yourself.';
  const bindAdaptiveLineDetail = mainLines.addBinding(PARAMS, 'adaptiveLineDetail', { label: 'Adaptive Line Detail' })
    .on('change', () => {
      if (adaptiveLineDetailController) {
        if (!adaptiveLineDetailController.isSyncingBindings()) {
          adaptiveLineDetailController.noteManualChange(PARAMS.adaptiveLineDetail);
          PARAMS.autoAdaptiveLineDetail = false;
          bindAutoDetail.refresh();
        }
      }
      applyParamsToNetwork(pn, PARAMS);
    });
  if (adaptiveLineDetailController) {
    adaptiveLineDetailController.attachParams(PARAMS, bindAdaptiveLineDetail);
  }
  const bindGridEffect = mainLines.addBinding(PARAMS, 'cellularLineClusters', { label: 'Grid Effect' })
    .on('change', () => applyParamsToNetwork(pn, PARAMS));
  const bindHoleTint = mainLines.addBinding(PARAMS, 'blackHoleLineColor', { label: 'Black Hole Line Color' })
    .on('change', () => applyParamsToNetwork(pn, PARAMS));
  const bindUseDistance = mainLines.addBinding(PARAMS, 'useDistanceEffect', { label: 'Distance Color Effect' }).on('change', () => {
    if (PARAMS.useDistanceEffect) {
      PARAMS.gradientEffect = false;
    }
    applyParamsToNetwork(pn, PARAMS);
    updateVisibility();
  });
  const bindMaxColorDist = mainLines.addBinding(PARAMS, 'maxColorChangeDistance', { min: 20, max: 400, step: 5, label: 'Max Color Change Distance' }).on('change', () => applyParamsToNetwork(pn, PARAMS));
  const bindStartColor = mainLines.addBinding(PARAMS, 'startColor', { view: 'color', label: 'Start Color' }).on('change', () => applyParamsToNetwork(pn, PARAMS));
  const bindEndColor = mainLines.addBinding(PARAMS, 'endColor', { view: 'color', label: 'End Color' }).on('change', () => applyParamsToNetwork(pn, PARAMS));
  const bindRandDistColors = mainLines.addBinding(PARAMS, 'randomizeDistanceColors', { label: 'Randomize Distance Colors' }).on('change', () => {
    if (PARAMS.randomizeDistanceColors && PARAMS.useDistanceEffect) {
      PARAMS.lineColorCycling = false;
    }
    applyParamsToNetwork(pn, PARAMS);
  });
  const bindDistCycleSpeed = mainLines.addBinding(PARAMS, 'distanceColorCyclingSpeed', { min: 0, max: 100, step: 1, label: 'Distance Cycling Speed' }).on('change', () => applyParamsToNetwork(pn, PARAMS));
  // Gradient Effect
  const bindGradientEffect = mainLines.addBinding(PARAMS, 'gradientEffect', { label: 'Gradient Color Effect' }).on('change', () => {
    if (PARAMS.gradientEffect) {
      PARAMS.useDistanceEffect = false;
    }
    applyParamsToNetwork(pn, PARAMS);
    updateVisibility();
  });
  const bindGradient1 = mainLines.addBinding(PARAMS, 'gradientColor1', { view: 'color', label: 'Gradient Color 1' }).on('change', () => applyParamsToNetwork(pn, PARAMS));
  const bindGradient2 = mainLines.addBinding(PARAMS, 'gradientColor2', { view: 'color', label: 'Gradient Color 2' }).on('change', () => applyParamsToNetwork(pn, PARAMS));
  const bindLineColorCycling = mainLines.addBinding(PARAMS, 'lineColorCycling', { label: 'Line Color Cycling' }).on('change', () => { applyParamsToNetwork(pn, PARAMS); updateVisibility(); });
  const bindLineCyclingSpeed = mainLines.addBinding(PARAMS, 'lineCyclingSpeed', { min: 0, max: 100, step: 1, label: 'Line Color Cycling Speed' }).on('change', () => applyParamsToNetwork(pn, PARAMS));
  
  mainLines.addBinding(PARAMS, 'lineConnectionDistance', { min: 20, max: 300, step: 5, label: 'Line Connection Distance' }).on('change', () => applyParamsToNetwork(pn, PARAMS));
  const bindColorMethod = mainLines.addBinding(PARAMS, 'colorDifferentiationMethod', {
    label: 'Color Differentiation Method',
    options: {
      "Hue Distance": 'hueDistance', 
      Complementary: 'complementary', 
      Triadic: 'triadic', 
      Analogous: 'analogous', 
      "Lab Perceptual": 'labPerceptual', 
      "WCAG Contrast": 'wcagContrast'
    }
  }).on('change', () => {
    applyParamsToNetwork(pn, PARAMS);
  });
  // Effects (combined)
  const mainEffects = main.addFolder({ title: 'Effects', expanded: true });
  mainEffects.addBinding(PARAMS, 'trails', { label: 'Trails (Hide Lines)' }).on('change', () => applyParamsToNetwork(pn, PARAMS));
  const bindTrailFade = mainEffects.addBinding(PARAMS, 'trailFade', { min: 0.01, max: 0.3, step: 0.01, label: 'Trail Fade' }).on('change', () => applyParamsToNetwork(pn, PARAMS));
  const bindLineJitter = mainEffects.addBinding(PARAMS, 'lineJitter', { label: 'Electric Lines' }).on('change', () => { applyParamsToNetwork(pn, PARAMS); updateVisibility(); });
  const bindJitterSegments = mainEffects.addBinding(PARAMS, 'lineJitterSegments', { min: 6, max: 24, step: 1, label: 'Jitter Segments' }).on('change', () => applyParamsToNetwork(pn, PARAMS));
  const bindJitterAmplitude = mainEffects.addBinding(PARAMS, 'lineJitterAmplitude', { min: 0.0, max: 0.5, step: 0.01, label: 'Jitter Amplitude' }).on('change', () => applyParamsToNetwork(pn, PARAMS));

  // Particles
  const mainParticles = main.addFolder({ title: 'Particles', expanded: true });
  mainParticles.addBinding(PARAMS, 'particleSize', { min: 1, max: 8, step: 1, label: 'Size' }).on('change', () => applyParamsToNetwork(pn, PARAMS));
  const bindParticleColor = mainParticles.addBinding(PARAMS, 'particleColor', { view: 'color', label: 'Particle Color' }).on('change', () => applyParamsToNetwork(pn, PARAMS));
  const bindParticleColorCycling = mainParticles.addBinding(PARAMS, 'particleColorCycling', { label: 'Particle Color Cycling' }).on('change', () => { applyParamsToNetwork(pn, PARAMS); updateVisibility(); });
  const bindParticleCyclingSpeed = mainParticles.addBinding(PARAMS, 'particleCyclingSpeed', { min: 0, max: 10, step: 0.1, label: 'Particle Color Cycling Speed' }).on('change', () => applyParamsToNetwork(pn, PARAMS));

  // Particle collisions and forces
  const bindParticleCollision = mainParticles.addBinding(PARAMS, 'particleCollision', { label: 'Particle Collision' }).on('change', () => {
    if (refreshingGravityWellControls) return;
    applyParamsToNetwork(pn, PARAMS);
    updateVisibility();
  });
  const bindCollisionSound = mainParticles.addBinding(PARAMS, 'collisionSound', { label: 'Collision Sound (S)' })
    .on('change', () => {
      if (!refreshingGravityWellControls) changeCollisionSound(PARAMS.collisionSound);
    });
  function changeCollisionSound(enabled) {
    PARAMS.collisionSound = setCollisionSound(pn, enabled, () => {
      PARAMS.collisionSound = false;
      bindCollisionSound.refresh();
      window.hotkeyManager.showToast('Collision audio unavailable');
    });
    bindCollisionSound.refresh();
  }
  const bindParticleAttraction = mainParticles.addBinding(PARAMS, 'particleAttraction', { label: 'Particle Attraction' }).on('change', () => {
    if (refreshingParticleForceControls || refreshingGravityWellControls) return;
    refreshingParticleForceControls = true;
    try {
      if (PARAMS.particleAttraction) {
        if (PARAMS.particleRepulsion) captureParticleForceProfile('repulsion');
        PARAMS.particleRepulsion = false;
        restoreParticleForceProfile('attraction');
        setParticleForceBindingMaximum(
          bindParticleAttractionForce,
          Math.max(PARTICLE_FORCE_RECOMMENDED_MAX, PARAMS.particleAttractionForce)
        );
      } else {
        captureParticleForceProfile('attraction');
      }
      applyParamsToNetwork(pn, PARAMS);
      if (PARAMS.particleAttraction) {
        bindParticleInteractionDistance.refresh();
        bindParticleAttractionForce.refresh();
      }
      if (!PARAMS.particleRepulsion) {
        bindParticleRepulsion.refresh();
      }
      updateVisibility();
      updateParticleForceRanges(true);
    } finally {
      refreshingParticleForceControls = false;
    }
  });
  const bindParticleRepulsion = mainParticles.addBinding(PARAMS, 'particleRepulsion', { label: 'Particle Repulsion' }).on('change', () => {
    if (refreshingParticleForceControls || refreshingGravityWellControls) return;
    refreshingParticleForceControls = true;
    try {
      if (PARAMS.particleRepulsion) {
        if (PARAMS.particleAttraction) captureParticleForceProfile('attraction');
        PARAMS.particleAttraction = false;
        restoreParticleForceProfile('repulsion');
        setParticleForceBindingMaximum(
          bindParticleRepulsionForce,
          Math.max(PARTICLE_FORCE_RECOMMENDED_MAX, PARAMS.particleRepulsionForce)
        );
      } else {
        captureParticleForceProfile('repulsion');
      }
      applyParamsToNetwork(pn, PARAMS);
      if (PARAMS.particleRepulsion) {
        bindParticleInteractionDistance.refresh();
        bindParticleRepulsionForce.refresh();
      }
      if (!PARAMS.particleAttraction) {
        bindParticleAttraction.refresh();
      }
      updateVisibility();
      updateParticleForceRanges(true);
    } finally {
      refreshingParticleForceControls = false;
    }
  });
  const bindParticleInteractionDistance = mainParticles.addBinding(PARAMS, 'particleInteractionDistance', { min: 0, max: 200, step: 1, label: 'Interaction Distance' }).on('change', () => {
    if (refreshingGravityWellControls) return;
    applyParamsToNetwork(pn, PARAMS);
    captureParticleForceProfile(currentParticleForceMode());
    updateParticleForceRanges();
  });
  const bindParticleAttractionForce = mainParticles.addBinding(PARAMS, 'particleAttractionForce', {
    min: 0,
    max: Math.max(initialRecommendedParticleForceMaximum, PARAMS.particleAttractionForce),
    step: PARTICLE_FORCE_SLIDER_STEP,
    label: 'Attraction Force'
  }).on('change', () => {
    if (refreshingGravityWellControls) return;
    applyParamsToNetwork(pn, PARAMS);
    captureParticleForceProfile(currentParticleForceMode());
    updateParticleForceRanges();
  });
  const bindParticleRepulsionForce = mainParticles.addBinding(PARAMS, 'particleRepulsionForce', {
    min: 0,
    max: Math.max(initialRecommendedParticleForceMaximum, PARAMS.particleRepulsionForce),
    step: PARTICLE_FORCE_SLIDER_STEP,
    label: 'Repulsion Force'
  }).on('change', () => {
    if (refreshingGravityWellControls) return;
    applyParamsToNetwork(pn, PARAMS);
    captureParticleForceProfile(currentParticleForceMode());
    updateParticleForceRanges();
  });

  const wellsPage = tabs.pages[1];
  const presetBrowser = createGravityWellPresetBrowser(pn);
  const browsePresetsButton = wellsPage.addButton({ title: 'Browse Presets' });
  browsePresetsButton.element.classList.add('preset-button-pair', 'preset-button-pair-first');
  browsePresetsButton.on('click', () => presetBrowser.open(browsePresetsButton.element.querySelector('button')));
  const presetTrigger = browsePresetsButton.element.querySelector('button');
  presetTrigger.setAttribute('aria-haspopup', 'dialog');
  presetTrigger.setAttribute('aria-controls', 'well-preset-browser');
  const randomPresetButton = wellsPage.addButton({ title: 'Random Preset' });
  randomPresetButton.element.classList.add('preset-button-pair', 'preset-button-pair-last');
  const randomPresetTrigger = randomPresetButton.element.querySelector('button');
  randomPresetTrigger.classList.add('random-preset-button');
  randomPresetTrigger.title = 'Apply a different preset. Orbit Assist follows the setting below.';
  randomPresetButton.on('click', () => {
    const catalogue = window.GravityWellPresets;
    const previousId = pn.activeGravityWellPreset?.id || pn.lastGravityWellPresetId;
    const candidates = catalogue.presets.filter(preset => preset.id !== previousId);
    const preset = candidates[Math.floor(Math.random() * candidates.length)];
    if (preset) pn.applyGravityWellPreset(preset.id);
  });
  const PRESET_PARAMS = { name: 'Custom', spacing: 100, rotation: 0, strength: 100 };
  let refreshingPresetControls = false;
  let refreshingGravityWellControls = false;
  const bindPresetOrbitAssist = wellsPage.addBinding(PARAMS, 'gravityWellPresetOrbitAssist', {
    label: 'Orbit Assist'
  }).on('change', () => {
    if (!refreshingGravityWellControls) {
      pn.setGravityWellPresetOrbitAssist(PARAMS.gravityWellPresetOrbitAssist);
    }
  });
  bindPresetOrbitAssist.element.classList.add('orbit-assist-control');
  bindPresetOrbitAssist.element.title = 'Keeps preset particles in broad moving orbits and prevents collapse. Turn off for natural well physics.';
  bindPresetOrbitAssist.element.querySelector('input')?.setAttribute('aria-label', 'Orbit Assist');
  let refreshPresetMotionControls = () => {};
  let refreshPhysicsControls = () => {};
  function applyGravityMotionParams() {
    if (!refreshingGravityWellControls) applyParamsToNetwork(pn, PARAMS);
  }
  const presetFolder = wellsPage.addFolder({ title: 'Arrangement', expanded: true });
  const bindPresetName = presetFolder.addBinding(PRESET_PARAMS, 'name', { label: 'Preset', readonly: true });
  function adjustPreset(event) {
    if (refreshingPresetControls || !pn.activeGravityWellPreset) return;
    pn.updateGravityWellPreset({
      spacing: PRESET_PARAMS.spacing,
      rotation: PRESET_PARAMS.rotation,
      strength: PRESET_PARAMS.strength
    }, { last: event.last });
  }
  const bindPresetSpacing = presetFolder.addBinding(PRESET_PARAMS, 'spacing', {
    min: 60, max: 140, step: 1, label: 'Spacing', format: value => `${value.toFixed(0)}%`
  }).on('change', adjustPreset);
  const bindPresetRotation = presetFolder.addBinding(PRESET_PARAMS, 'rotation', {
    min: 0, max: 360, step: 1, label: 'Rotation', format: value => `${value.toFixed(0)}°`
  }).on('change', adjustPreset);
  const bindPresetStrength = presetFolder.addBinding(PRESET_PARAMS, 'strength', {
    min: 25, max: 200, step: 1, label: 'Strength', format: value => `${value.toFixed(0)}%`
  }).on('change', adjustPreset);
  const reapplyPresetButton = presetFolder.addButton({ title: 'Reapply Preset' });
  reapplyPresetButton.on('click', () => {
    if (pn.lastGravityWellPresetId) pn.applyGravityWellPreset(pn.lastGravityWellPresetId);
  });

  function syncPresetControls() {
    const active = pn.activeGravityWellPreset;
    const preset = active && window.GravityWellPresets.get(active.id);
    PRESET_PARAMS.name = preset ? preset.name : 'Custom';
    bindPresetName.element.title = PRESET_PARAMS.name;
    if (active) {
      PRESET_PARAMS.spacing = active.spacing;
      PRESET_PARAMS.rotation = active.rotation;
      PRESET_PARAMS.strength = active.strength;
    }
    refreshingPresetControls = true;
    try {
      bindPresetName.refresh();
      [bindPresetSpacing, bindPresetRotation, bindPresetStrength].forEach(control => {
        control.disabled = !active;
        control.refresh();
      });
    } finally {
      refreshingPresetControls = false;
    }
    reapplyPresetButton.disabled = !pn.lastGravityWellPresetId;
  }

  const globalWellsFolder = wellsPage.addFolder({ title: 'Global Physics', expanded: true });
  const bindGravityWellsEnabled = globalWellsFolder.addBinding(PARAMS, 'gravityWellsEnabled', { label: 'Global Enabled' })
    .on('change', applyGravityMotionParams);
  globalWellsFolder.addBinding(PARAMS, 'gravityWellMotion', {
    label: 'Motion',
    options: { System: 'system', Animate: 'animate', Static: 'static' }
  }).on('change', () => applyParamsToNetwork(pn, PARAMS));
  const bindGravityAccelerationCapped = globalWellsFolder.addBinding(PARAMS, 'gravityWellAccelerationCapped', {
    label: 'Limit Acceleration'
  }).on('change', () => {
    applyGravityMotionParams();
    updateGravityLimitState();
  });
  const bindGravityAccelerationLimit = globalWellsFolder.addBinding(PARAMS, 'gravityWellAccelerationLimit', {
    min: 0, max: 10, step: 0.1, label: 'Maximum Acceleration'
  }).on('change', applyGravityMotionParams);
  const bindGravityForceMultiplier = globalWellsFolder.addBinding(PARAMS, 'gravityWellForceMultiplier', {
    min: 0, max: 5, step: 0.1, label: 'All Wells Force', format: value => `${Math.round(value * 100)}%`
  }).on('change', applyGravityMotionParams);
  bindGravityForceMultiplier.element.title = 'Scales every black and white hole equally without changing their balance.';
  const bindGravitySpin = globalWellsFolder.addBinding(PARAMS, 'gravityWellSpin', {
    min: -1, max: 1, step: 0.01, label: 'Particle Spin'
  }).on('change', applyGravityMotionParams);

  function updateGravityLimitState() {
    bindGravityAccelerationLimit.disabled = !PARAMS.gravityWellAccelerationCapped;
  }

  const manageWellsFolder = wellsPage.addFolder({ title: 'Add / Manage', expanded: true });
  manageWellsFolder.addButton({ title: 'Add Black Hole' }).on('click', () => {
    PARAMS.gravityWellsEnabled = true;
    bindGravityWellsEnabled.refresh();
    pn.beginGravityWellPlacement('black', false);
  });
  manageWellsFolder.addButton({ title: 'Add White Hole' }).on('click', () => {
    PARAMS.gravityWellsEnabled = true;
    bindGravityWellsEnabled.refresh();
    pn.beginGravityWellPlacement('white', false);
  });
  const clearWellsButton = manageWellsFolder.addButton({ title: 'Clear All' });
  clearWellsButton.on('click', () => pn.clearGravityWells());

  const selectedWellFolder = wellsPage.addFolder({ title: 'Selected Hole', expanded: true });
  const bindWellRadius = selectedWellFolder.addBinding(WELL_PARAMS, 'radius', {
    min: 24, max: 500, step: 1, label: 'Radius'
  }).on('change', () => {
    if (!refreshingGravityWellControls) pn.updateSelectedGravityWell({ radius: WELL_PARAMS.radius });
  });
  const bindWellStrength = selectedWellFolder.addBinding(WELL_PARAMS, 'strength', {
    min: -100, max: 100, step: 0.5, label: 'Strength'
  }).on('change', () => {
    if (!refreshingGravityWellControls) pn.updateSelectedGravityWell({ strength: WELL_PARAMS.strength });
  });
  const bindWellInnerColor = selectedWellFolder.addBinding(WELL_PARAMS, 'innerColor', {
    view: 'color', label: 'Inner Color'
  }).on('change', () => {
    if (!refreshingGravityWellControls) pn.updateSelectedGravityWell({ innerColor: WELL_PARAMS.innerColor });
  });
  const bindWellOuterColor = selectedWellFolder.addBinding(WELL_PARAMS, 'outerColor', {
    view: 'color', label: 'Outer Color'
  }).on('change', () => {
    if (!refreshingGravityWellControls) pn.updateSelectedGravityWell({ outerColor: WELL_PARAMS.outerColor });
  });
  const reverseWellButton = selectedWellFolder.addButton({ title: 'Reverse Selected' });
  reverseWellButton.on('click', () => {
    const selected = pn.getSelectedGravityWell();
    if (selected) pn.reverseGravityWell(selected.id);
  });
  const repositionWellButton = selectedWellFolder.addButton({ title: 'Reposition/Resize' });
  repositionWellButton.on('click', () => pn.beginSelectedGravityWellPlacement());
  const removeWellButton = selectedWellFolder.addButton({ title: 'Remove Selected' });
  removeWellButton.on('click', () => pn.removeSelectedGravityWell());

  const captureFolder = wellsPage.addFolder({ title: 'Cursor Capture', expanded: true });
  const bindGatherRadius = captureFolder.addBinding(PARAMS, 'gatherRadius', {
    min: 0, max: 500, step: 1, label: 'Capture / Gather Radius'
  }).on('change', applyGravityMotionParams);
  const bindCaptureForceMultiplier = captureFolder.addBinding(PARAMS, 'cursorCaptureForceMultiplier', {
    min: 0, max: 5, step: 0.1, label: 'Capture Pull'
  }).on('change', applyGravityMotionParams);
  const bindCaptureMaxSpeed = captureFolder.addBinding(PARAMS, 'cursorCaptureMaxSpeed', {
    min: 0, max: 10, step: 0.01, label: 'Captured Max Speed'
  }).on('change', applyGravityMotionParams);

  function syncGravityWellControls() {
    refreshingGravityWellControls = true;
    try {
      refreshGravityWellControls();
    } finally {
      refreshingGravityWellControls = false;
    }
  }

  function refreshGravityWellControls() {
    syncPresetControls();
    PARAMS.speed = pn.options.velocity;
    PARAMS.curvedDrift = !!pn.options.curvedDrift;
    PARAMS.gravityWellsEnabled = pn.options.gravityWellsEnabled !== false;
    PARAMS.gravityWellPresetOrbitAssist = pn.gravityWellPresetOrbitAssist !== false;
    PARAMS.gravityWellAccelerationCapped = pn.gravityWellAccelerationCapped !== false;
    PARAMS.gravityWellAccelerationLimit = Number.isFinite(pn.gravityWellAccelerationLimit) ? pn.gravityWellAccelerationLimit : 1.5;
    PARAMS.gravityWellForceMultiplier = Number.isFinite(pn.options.gravityWellForceMultiplier) ? pn.options.gravityWellForceMultiplier : 1;
    PARAMS.gravityWellSpin = Number.isFinite(pn.options.gravityWellSpin) ? pn.options.gravityWellSpin : 0.2;
    PARAMS.cursorCaptureForceMultiplier = Number.isFinite(pn.options.cursorCaptureForceMultiplier) ? pn.options.cursorCaptureForceMultiplier : 1;
    PARAMS.cursorCaptureMaxSpeed = Number.isFinite(pn.options.cursorCaptureMaxSpeed) ? pn.options.cursorCaptureMaxSpeed : 2.64;
    PARAMS.gatherRadius = Number.isFinite(pn.options.gatherRadius) ? pn.options.gatherRadius : 100;
    bindGravityWellsEnabled.refresh();
    bindPresetOrbitAssist.refresh();
    bindGravityAccelerationCapped.refresh();
    bindGravityAccelerationLimit.refresh();
    bindGravityForceMultiplier.refresh();
    bindGravitySpin.refresh();
    bindGatherRadius.refresh();
    bindCaptureForceMultiplier.refresh();
    bindCaptureMaxSpeed.refresh();
    refreshPresetMotionControls();
    updateGravityLimitState();
    const selected = pn.getSelectedGravityWell();
    const disabled = !selected;
    [bindWellRadius, bindWellStrength, bindWellInnerColor, bindWellOuterColor,
      reverseWellButton, repositionWellButton, removeWellButton].forEach(control => { control.disabled = disabled; });
    clearWellsButton.disabled = pn.gravityWells.length === 0;
    if (!selected) return;
    WELL_PARAMS.radius = selected.radius;
    WELL_PARAMS.strength = selected.strength;
    WELL_PARAMS.innerColor = selected.innerColor;
    WELL_PARAMS.outerColor = selected.outerColor;
    bindWellRadius.refresh();
    bindWellStrength.refresh();
    bindWellInnerColor.refresh();
    bindWellOuterColor.refresh();
  }

  const onGravityWellsChange = () => syncGravityWellControls();
  window.addEventListener('particle-gravity-wells-change', onGravityWellsChange);
  syncGravityWellControls();

  const adv = tabs.pages[2];

  // Motion
  const motionMain = adv.addFolder({ title: 'Motion', expanded: true });
  const bindSpeed = main.addBinding(PARAMS, 'speed', { index: 0, min: 0, max: 2, step: 0.01, label: 'Speed' }).on('change', applyGravityMotionParams);
  const bindBoundaryMode = motionMain.addBinding(PARAMS, 'boundaryMode', { label: 'Boundary Mode', options: { bounce: 'bounce', wrap: 'wrap', none: 'none' }}).on('change', applyGravityMotionParams);
  const bindCurvedDrift = motionMain.addBinding(PARAMS, 'curvedDrift', { label: 'Curved Drift' }).on('change', () => { applyGravityMotionParams(); updateVisibility(); });
  const bindCurvedCurv = motionMain.addBinding(PARAMS, 'curvedDriftCurvature', { min: 1, max: 100, step: 1, label: 'Curve Intensity' }).on('change', applyGravityMotionParams);
  const bindCurvedNoise = motionMain.addBinding(PARAMS, 'curvedDriftNoiseSpeed', { min: 0.1, max: 4.0, step: 0.1, label: 'Noise Speed' }).on('change', applyGravityMotionParams);

  // Interaction
  const inter = adv.addFolder({ title: 'Interaction', expanded: true });
  const bindInteractive = inter.addBinding(PARAMS, 'interactive', { label: 'Interactive' })
    .on('change', () => { applyGravityMotionParams(); updateVisibility(); });

  const proximityFolder = inter.addFolder({ title: 'Pointer Highlight', expanded: true });
  const bindProxColor = proximityFolder.addBinding(PARAMS, 'proximityEffectColor', { view: 'color', label: 'Highlight Color' })
    .on('change', () => applyParamsToNetwork(pn, PARAMS));
  const bindProxDistance = proximityFolder.addBinding(PARAMS, 'proximityEffectDistance', { min: 20, max: 250, step: 5, label: 'Highlight Distance' })
    .on('change', () => applyParamsToNetwork(pn, PARAMS));

  const mouseForces = inter.addFolder({ title: 'Mouse Forces', expanded: true });
  const bindAttractionRange = mouseForces.addBinding(PARAMS, 'attractionRange', { min: 0, max: 300, step: 5, label: 'Repulsion Radius (px)' })
    .on('change', applyGravityMotionParams);
  const bindAttractionIntensity = mouseForces.addBinding(PARAMS, 'attractionIntensity', { min: 0, max: 30, step: 0.5, label: 'Repulsion Intensity' })
    .on('change', applyGravityMotionParams);
  const bindRepulsionRange = mouseForces.addBinding(PARAMS, 'repulsionRange', { min: 0, max: 300, step: 5, label: 'Attraction Radius (px)' })
    .on('change', applyGravityMotionParams);
  const bindRepulsionIntensity = mouseForces.addBinding(PARAMS, 'repulsionIntensity', { min: 0, max: 30, step: 0.5, label: 'Attraction Intensity' })
    .on('change', applyGravityMotionParams);

  refreshPhysicsControls = () => {
    refreshingGravityWellControls = true;
    refreshingParticleForceControls = true;
    try {
      [bindParticleCollision, bindParticleAttraction, bindParticleRepulsion,
        bindParticleInteractionDistance, bindParticleAttractionForce, bindParticleRepulsionForce,
        bindGravityWellsEnabled, bindGravityAccelerationCapped, bindGravityAccelerationLimit,
        bindGravityForceMultiplier, bindGravitySpin, bindGatherRadius, bindCaptureForceMultiplier,
        bindCaptureMaxSpeed, bindSpeed, bindBoundaryMode, bindCurvedDrift, bindCurvedCurv,
        bindCurvedNoise, bindInteractive, bindAttractionRange, bindAttractionIntensity,
        bindRepulsionRange, bindRepulsionIntensity].forEach(binding => binding.refresh());
    } finally {
      refreshingParticleForceControls = false;
      refreshingGravityWellControls = false;
    }
  };

  // Tweakpane hides the page and its tab button separately.
  const advancedTab = tabs.element.querySelectorAll('.tp-tbiv')[2];
  const advancedOnly = [bindAdaptiveLineDetail, bindGridEffect, bindHoleTint, bindUseDistance, bindColorMethod,
    bindTrailFade, bindParticleRepulsion, bindParticleAttraction, globalWellsFolder, captureFolder];

  // Dependent visibility logic
  function updateVisibility() {
    const advanced = view.advanced;
    if (!advanced && adv.selected) main.selected = true;
    if (advancedTab) advancedTab.style.display = advanced ? '' : 'none';
    adv.hidden = !advanced;
    for (const control of advancedOnly) control.hidden = !advanced;
    bindCollisionSound.disabled = !PARAMS.particleCollision;
    if (!PARAMS.particleCollision && pn._collisionAudio) changeCollisionSound(false);
    // Gradient colors visible only when gradient effect is on
    bindGradient1.hidden = !PARAMS.gradientEffect;
    bindGradient2.hidden = !PARAMS.gradientEffect;
    // Show line cycling speed only when cycling is enabled
    const lineCycleOn = !!PARAMS.lineColorCycling;
    bindLineCyclingSpeed.hidden = !advanced || !lineCycleOn;
    // Mutual exclusion handled by on-change; keep both toggles enabled
    // Show particle cycling speed only when particle cycling is enabled
    const particleCycleOn = !!PARAMS.particleColorCycling;
    bindParticleCyclingSpeed.hidden = !advanced || !particleCycleOn;
    // Show inter-particle interaction controls
    const particleRepulsionOn = !!PARAMS.particleRepulsion;
    const particleAttractionOn = !!PARAMS.particleAttraction;
    bindParticleInteractionDistance.hidden = !advanced || !(particleRepulsionOn || particleAttractionOn);
    bindParticleRepulsionForce.hidden = !advanced || !particleRepulsionOn;
    bindParticleAttractionForce.hidden = !advanced || !particleAttractionOn;
    // Distance Effect children
    const distOn = !!PARAMS.useDistanceEffect;
    bindMaxColorDist.hidden = !advanced || !distOn;
    bindStartColor.hidden = !advanced || !distOn;
    bindEndColor.hidden = !advanced || !distOn;
    bindRandDistColors.hidden = !advanced || !distOn;
    bindDistCycleSpeed.hidden = !advanced || !distOn;
    // Electric lines advanced controls
    const jitterOn = !!PARAMS.lineJitter;
    bindJitterSegments.hidden = !advanced || !jitterOn;
    bindJitterAmplitude.hidden = !advanced || !jitterOn;
    // Curved drift controls hidden when off (keep Attraction Radius visible)
    const curvedOn = !!PARAMS.curvedDrift;
    bindCurvedCurv.hidden = !curvedOn;
    bindCurvedNoise.hidden = !curvedOn;
    // Interaction: hide dependents when Interactive is OFF
    const interactiveOn = !!PARAMS.interactive;
    bindProxColor.hidden = !interactiveOn;
    bindProxDistance.hidden = !interactiveOn;
    bindAttractionRange.hidden = !interactiveOn;
    bindAttractionIntensity.hidden = !interactiveOn;
    bindRepulsionRange.hidden = !interactiveOn;
    bindRepulsionIntensity.hidden = !interactiveOn;
  }
  updateVisibility();
  refreshPresetMotionControls = () => {
    bindSpeed.refresh();
    bindCurvedDrift.refresh();
    updateVisibility();
  };

  // Actions at bottom of Main tab
  const mainActions = main.addFolder({ title: 'Actions', expanded: true });
  const actionsRandBtn = mainActions.addButton({ title: 'Randomize Visuals' });
  actionsRandBtn.on('click', randomizeVisualParams);
  const actionsResetPhysicsBtn = mainActions.addButton({ title: 'Reset Physics' });
  actionsResetPhysicsBtn.element.querySelector('button')?.classList.add('physics-reset-button');
  actionsResetPhysicsBtn.on('click', doResetPhysics);
  const actionsResetBtn = mainActions.addButton({ title: 'Reset to Default' });
  actionsResetBtn.on('click', doReset);
  const actionsResetEffectsBtn = mainActions.addButton({ title: 'Reset Effects Only' });
  actionsResetEffectsBtn.on('click', () => {
    PARAMS.trails = DEFAULTS.trails;
    PARAMS.trailFade = DEFAULTS.trailFade;
    PARAMS.lineJitter = DEFAULTS.lineJitter;
    PARAMS.lineJitterSegments = DEFAULTS.lineJitterSegments;
    PARAMS.lineJitterAmplitude = DEFAULTS.lineJitterAmplitude;
    PARAMS.curvedDrift = DEFAULTS.curvedDrift;
    PARAMS.curvedDriftCurvature = DEFAULTS.curvedDriftCurvature;
    PARAMS.curvedDriftNoiseSpeed = DEFAULTS.curvedDriftNoiseSpeed;
    applyParamsToNetwork(pn, PARAMS);
    if (typeof pane.refresh === 'function') pane.refresh();
  });

  // Runtime → UI sync without feedback loops

  const syncIntervalMs = 100;
  let syncTimerId = null;
  let featureHideTimerId = null;
  let featureRestore = null;
  let particleForceRangeState = null;

  function setParticleForceBindingMaximum(binding, maximum) {
    const valueController = binding && binding.controller && binding.controller.valueController;
    const sliderController = valueController && valueController.sliderC_;
    const props = sliderController && sliderController.props;
    if (!props || typeof props.get !== 'function' || typeof props.set !== 'function') return false;
    if (props.get('max') === maximum) return false;
    props.set('max', maximum);
    return true;
  }

  function updateParticleForceRanges(force = false) {
    const particleCount = Number.isFinite(pn.numParticles) ? pn.numParticles : 0;
    const interactionDistance = Number.isFinite(pn.options.particleInteractionDistance)
      ? pn.options.particleInteractionDistance
      : 0;
    const width = Number.isFinite(pn.i && pn.i.size && pn.i.size.width) ? pn.i.size.width : 0;
    const height = Number.isFinite(pn.i && pn.i.size && pn.i.size.height) ? pn.i.size.height : 0;
    const attractionForce = Number.isFinite(PARAMS.particleAttractionForce) ? PARAMS.particleAttractionForce : 0;
    const repulsionForce = Number.isFinite(PARAMS.particleRepulsionForce) ? PARAMS.particleRepulsionForce : 0;
    const nextState = [particleCount, interactionDistance, width, height, attractionForce, repulsionForce].join(':');
    if (!force && nextState === particleForceRangeState) return;
    particleForceRangeState = nextState;

    const recommendedMaximum = recommendedParticleForceMaximum(pn);
    setParticleForceBindingMaximum(bindParticleAttractionForce, Math.max(recommendedMaximum, attractionForce));
    setParticleForceBindingMaximum(bindParticleRepulsionForce, Math.max(recommendedMaximum, repulsionForce));
  }

  function syncColorBinding(key, color, binding) {
    if (PARAMS[key] === color) return;
    PARAMS[key] = color;
    if (binding) binding.refresh();
  }

  function syncRuntimeToControls() {
    if (!pn) return;
    updateParticleForceRanges();
    if (PARAMS.useDistanceEffect && PARAMS.randomizeDistanceColors && pn.startColorRgb && pn.endColorRgb) {
      syncColorBinding('startColor', rgbArrayToHex(pn.startColorRgb), bindStartColor);
      syncColorBinding('endColor', rgbArrayToHex(pn.endColorRgb), bindEndColor);
    }
    if (PARAMS.lineColorCycling && pn.currentLineColor1Rgb) {
      const color1Hex = rgbArrayToHex(pn.currentLineColor1Rgb);
      const color2Hex = PARAMS.gradientEffect && pn.currentLineColor2Rgb
        ? rgbArrayToHex(pn.currentLineColor2Rgb)
        : color1Hex;
      syncColorBinding('gradientColor1', color1Hex, bindGradient1);
      syncColorBinding('gradientColor2', color2Hex, bindGradient2);
    }
    // Sync particle color control to cycling hue when particle cycling is enabled
    if (PARAMS.particleColorCycling && typeof pn.options.particleHue === 'number') {
      const h = ((pn.options.particleHue % 360) + 360) % 360;
      if (window.ColorUtils && window.ColorUtils.hslToRgb) {
        const rgb = window.ColorUtils.hslToRgb(h, 100, 50);
        const to2 = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
        syncColorBinding('particleColor', `#${to2(rgb.r)}${to2(rgb.g)}${to2(rgb.b)}`, bindParticleColor);
      }
    }
  }

  function scheduleRuntimeSync() {
    if (syncTimerId !== null || paneBody.hidden) return;
    syncTimerId = setTimeout(() => {
      syncTimerId = null;
      if (paneBody.hidden) return;
      try {
        syncRuntimeToControls();
      } finally {
        scheduleRuntimeSync();
      }
    }, syncIntervalMs);
  }

  function startRuntimeSync() {
    if (syncTimerId !== null) {
      clearTimeout(syncTimerId);
      syncTimerId = null;
    }
    syncRuntimeToControls();
    scheduleRuntimeSync();
  }

  function stopRuntimeSync() {
    if (syncTimerId === null) return;
    clearTimeout(syncTimerId);
    syncTimerId = null;
  }

  // Randomize visuals (no interaction, no background, no speed, no particle amount)

  function randomizeVisualParams({ preserveParticleSize = false } = {}) {
    // Particles
    if (!preserveParticleSize) PARAMS.particleSize = randInt(1, 6);
    if (!PARAMS.particleColorCycling) {
      PARAMS.particleColor = randHex();
    }
    PARAMS.opacity = Math.round((0.4 + rand01()*0.6) * 100) / 100; // 0.4..1.0
    // Only vary particle cycling speed if particle cycling is enabled
    if (PARAMS.particleColorCycling) {
      PARAMS.particleCyclingSpeed = randInt(0, 100);
    }

    // Lines
    // If distance effect is ON, keep gradientEffect OFF to avoid conflict; otherwise randomize gradientEffect
    if (!PARAMS.useDistanceEffect) {
      PARAMS.gradientEffect = randBool();
    } else {
      PARAMS.gradientEffect = false;
    }
    PARAMS.gradientColor1 = randHex();
    PARAMS.gradientColor2 = randHex();
    // Do not toggle lineColorCycling; only tweak speed
    PARAMS.lineCyclingSpeed = randInt(0, 100);
    
    PARAMS.lineConnectionDistance = randInt(60, 220);
    PARAMS.colorDifferentiationMethod = colorMethods[randInt(0, colorMethods.length-1)];

    // Distance effect (visual only)
    // Keep flags as-is (user choice). Only tweak colors/speeds.
    // Ensure randomizeDistanceColors defaults to true when distance effect is enabled
    if (PARAMS.useDistanceEffect) {
      PARAMS.randomizeDistanceColors = true;
    }
    PARAMS.startColor = randHex();
    PARAMS.endColor = randHex();
    PARAMS.maxColorChangeDistance = randInt(60, 240);
    PARAMS.distanceColorCyclingSpeed = randInt(0, 100);

    // Effects
    // 25% chance to enable trails
    PARAMS.trails = randBool(0.25);
    PARAMS.trailFade = Math.round((0.03 + rand01()*0.18) * 100) / 100; // 0.03..0.21
    PARAMS.lineJitter = randBool();
    PARAMS.lineJitterSegments = randInt(4, 14);
    PARAMS.lineJitterAmplitude = Math.round((0.06 + rand01()*0.18) * 100) / 100; // 0.06..0.24
    PARAMS.curvedDrift = randBool();
    PARAMS.curvedDriftCurvature = Math.round((0.05 + rand01()*0.25) * 100) / 100; // 0.05..0.3
    PARAMS.curvedDriftNoiseSpeed = Math.round((0.5 + rand01()*2.5) * 10) / 10; // 0.5..3.0

    // Respect constraints from distance effect: if distanceEffect ON, keep gradientEffect OFF
    if (PARAMS.useDistanceEffect) {
      PARAMS.gradientEffect = false;
    }
    applyParamsToNetwork(pn, PARAMS);
    if (typeof pane.refresh === 'function') pane.refresh();
  }

  // --- Unified Key Controls via HotkeyManager ---
  function togglePane() {
    const showing = paneBody.hidden;
    paneBody.hidden = !showing;
    paneLauncher.setAttribute('aria-expanded', String(showing));
    container.classList.toggle('is-open', showing);
    if (showing) {
      startRuntimeSync();
      // Fade away the features-tiles section once controls are shown
      const features = document.querySelector('.features-tiles.section');
      if (features && !features.dataset.hidden) {
        featureRestore = {
          transition: features.style.transition,
          opacity: features.style.opacity,
          pointerEvents: features.style.pointerEvents,
          display: features.style.display,
          hidden: features.dataset.hidden
        };
        features.style.transition = features.style.transition || 'opacity 400ms ease';
        features.style.opacity = '0';
        features.style.pointerEvents = 'none';
        featureHideTimerId = setTimeout(() => {
          featureHideTimerId = null;
          features.style.display = 'none';
          features.dataset.hidden = '1';
          if (typeof pn.finishStartupGravitySequence === 'function') pn.finishStartupGravitySequence();
        }, 420);
      }
    } else {
      stopRuntimeSync();
    }
  }

  // Hotkey handler functions
  const hotkeyHandlers = {
    // C - Recolor hovered gravity well, otherwise toggle controls
    handleToggleControls: function(context, event) {
      handleContextualControlsHotkey(pn, event, togglePane);
    },

    // P - Toggle Performance Overlay (merged from both handlers)
    handlePerformanceOverlay: function(context) {
      const { particleInstance, params, pane, applyParamsToNetwork } = context;
      
      if (!particleInstance) {
        console.error('Particle instance not available');
        return;
      }

      // Toggle via PARAMS if available (preferred path)
      if (params && applyParamsToNetwork) {
        params.performanceOverlay = !params.performanceOverlay;
        applyParamsToNetwork(particleInstance, params);
        if (pane && typeof pane.refresh === 'function') {
          pane.refresh();
        }
        window.hotkeyManager.showToast(
          `Performance Overlay: ${params.performanceOverlay ? 'Enabled' : 'Disabled'}`,
          { duration: 1500 }
        );
      } else if (particleInstance.performanceMonitor && particleInstance.options) {
        // Fallback: direct monitor access
        const monitor = particleInstance.performanceMonitor;
        monitor.toggleOverlay();
        const overlayEnabled = monitor.options.showOverlay;
        particleInstance.options.performanceOverlay = overlayEnabled;
        window.hotkeyManager.showToast(
          `Performance Overlay: ${overlayEnabled ? 'Enabled' : 'Disabled'}`,
          { duration: 2000 }
        );
      } else {
        console.error('Could not access performanceMonitor.');
      }
    },

    // R - Randomize Visuals
    handleRandomize: function(context) {
      const { randomizeVisualParams } = context;
      if (typeof randomizeVisualParams === 'function') {
        randomizeVisualParams();
      }
    },

    // D - Reset to Default
    handleReset: function(context) {
      const { doReset } = context;
      if (typeof doReset === 'function') {
        doReset();
      }
    },

    // H - Show Help
    handleHelp: function(context) {
      if (window.hotkeyManager && typeof window.hotkeyManager.showHelp === 'function') {
        window.hotkeyManager.showHelp({ position: 'bottom-right', duration: 3000, includeMouse: true });
      } else {
        console.error('HotkeyManager.showHelp not available');
      }
    },

    // M - Cycle Color Method
    handleColorMethod: function() {
      const next = (colorMethods.indexOf(PARAMS.colorDifferentiationMethod) + 1) % colorMethods.length;
      PARAMS.colorDifferentiationMethod = colorMethods[next];
      applyParamsToNetwork(pn, PARAMS);
      bindColorMethod.refresh();
      window.hotkeyManager.showToast(`Color Method: ${PARAMS.colorDifferentiationMethod}`, { duration: 2000 });
    },

    // Shift+B runs the benchmark after the first module load.
    handleBenchmark: () => startBenchmark(pn)
  };

  // Register all hotkeys with HotkeyManager
  if (window.hotkeyManager) {
    const context = {
      particleInstance: pn,
      params: PARAMS,
      refreshSpeed: () => {
        refreshingGravityWellControls = true;
        try { bindSpeed.refresh(); } finally { refreshingGravityWellControls = false; }
      },
      pane: pane,
      container: container,
      applyParamsToNetwork: applyParamsToNetwork,
      randomizeVisualParams: randomizeVisualParams,
      doReset: doReset,
      togglePane: togglePane
    };
    
    window.hotkeyManager.setContext(context);
    
    window.hotkeyManager.register('c', hotkeyHandlers.handleToggleControls, 'Copy Selection (Ctrl+C) / Recolor Hovered Hole / Toggle Controls', { preventDefault: false });
    window.hotkeyManager.register('v', (context, event) => handlePasteSelectionHotkey(pn, event), 'Paste Selection (Ctrl+V)', { preventDefault: false });
    window.hotkeyManager.register('z', (context, event) => handleUndoSelectionHotkey(pn, event), 'Undo Paste or Deletion (Ctrl+Z)', { preventDefault: false });
    window.hotkeyManager.register('a', (context, event) => handleSelectAllHotkey(pn, event), 'Select All (Ctrl+A) / Hold to Gather', { preventDefault: false });
    window.hotkeyManager.register('p', hotkeyHandlers.handlePerformanceOverlay, 'Performance Overlay');
    window.hotkeyManager.register('r', hotkeyHandlers.handleRandomize, 'Randomize Visuals');
    window.hotkeyManager.register('d', hotkeyHandlers.handleReset, 'Reset to Default');
    window.hotkeyManager.register('h', hotkeyHandlers.handleHelp, 'Show Help');
    window.hotkeyManager.register('m', hotkeyHandlers.handleColorMethod, 'Cycle Color Method');
    window.hotkeyManager.register('b', (context, event) => {
      if (event && event.shiftKey) hotkeyHandlers.handleBenchmark(context);
      else pn.beginGravityWellPlacement('black', true);
    }, 'Add Black Hole (Shift+B Benchmark)');
    window.hotkeyManager.register('w', () => pn.beginGravityWellPlacement('white', true), 'Add White Hole');
    window.hotkeyManager.register('i', (context, event) => {
      handleGravityWellInfoHotkey(pn, event, window.hotkeyManager);
    }, 'Toggle Gravity Well Information');
    window.hotkeyManager.register('l', () => {
      const capped = pn.toggleGravityWellAccelerationCap();
      window.hotkeyManager.showToast(`Gravity acceleration: ${capped ? `Capped at ${pn.gravityWellAccelerationLimit}` : 'Unlimited'}`, { duration: 1500 });
    }, 'Toggle Unlimited Gravity Acceleration');
    window.hotkeyManager.register('delete', () => handleDeleteSelectionHotkey(pn), 'Delete Selection / Remove Gravity Well Under Pointer');
    window.hotkeyManager.register('escape', () => pn.cancelGravityWellPlacement(), 'Cancel or Deselect Gravity Well');
    
    console.log('HotkeyManager: All hotkeys registered', Array.from(window.hotkeyManager.handlers.keys()));
  } else {
    console.error('HotkeyManager not available - hotkeys will not work');
  }

  const ui = {
    pane,
    container,
    params: PARAMS,
    gravityWellParams: WELL_PARAMS,
    gravityWellPresetParams: PRESET_PARAMS,
    syncGravityWellControls,
    changeCollisionSound,
    doResetPhysics,
    doReset,
    randomizeVisualParams,
    togglePane,
    hotkeyHandlers,
    destroy() {
      stopRuntimeSync();
      presetBrowser.destroy();
      window.removeEventListener('particle-gravity-wells-change', onGravityWellsChange);
      if (window.particleSettingsUi === ui) window.particleSettingsUi = null;
      if (featureHideTimerId !== null) clearTimeout(featureHideTimerId);
      featureHideTimerId = null;
      if (featureRestore) {
        const features = document.querySelector('.features-tiles.section');
        if (features) {
          features.style.transition = featureRestore.transition;
          features.style.opacity = featureRestore.opacity;
          features.style.pointerEvents = featureRestore.pointerEvents;
          features.style.display = featureRestore.display;
          if (typeof featureRestore.hidden === 'undefined') delete features.dataset.hidden;
          else features.dataset.hidden = featureRestore.hidden;
        }
        featureRestore = null;
      }
      if (pane && typeof pane.dispose === 'function') pane.dispose();
      if (container.parentNode) container.parentNode.removeChild(container);
    }
  };
  activeUi = ui;
  window.particleSettingsUi = ui;
  return ui;
}

function ensurePaneBuilt() {
  if (!paneBuildPromise) {
    paneBuildPromise = buildPane().catch(error => {
      paneBuildPromise = null;
      throw error;
    });
  }
  return paneBuildPromise;
}

async function invokePaneAction(action) {
  try {
    const ui = await ensurePaneBuilt();
    if (ui) action(ui);
  } catch (error) {
    console.error('Failed to load settings controls', error);
  }
}

function installVisibilityLifecycle(pn) {
  if (pn._handleVisibilityChange) return;

  pn._resumeOnVisible = false;
  pn._handleVisibilityChange = function () {
    if (document.hidden) {
      if (pn._adaptiveLineDetailController) pn._adaptiveLineDetailController.pause();
      pn._resumeOnVisible = pn._shouldAnimate() &&
        (pn._resumeOnVisible || pn._rafActive || pn._rafId != null);
      if (pn._rafId != null) cancelAnimationFrame(pn._rafId);
      pn._rafActive = false;
      pn._rafId = null;
      return;
    }

    if (pn._adaptiveLineDetailController) pn._adaptiveLineDetailController.resume();
    const shouldResume = pn._resumeOnVisible && pn._shouldAnimate();
    pn._resumeOnVisible = false;
    if (shouldResume && !pn._rafActive && pn._rafId == null) {
      pn._resetSimulationClock(performance.now());
      pn._rafActive = true;
      pn._rafId = requestAnimationFrame(pn.update);
    }
  };
  document.addEventListener('visibilitychange', pn._handleVisibilityChange);

  if (document.hidden) pn._handleVisibilityChange();
}

function registerBootstrapHotkeys() {
  window.removeEventListener('DOMContentLoaded', registerBootstrapHotkeys);
  const pn = window.particleInstance;
  const manager = window.hotkeyManager;
  if (!pn || !manager) {
    console.error('Particle controls bootstrap unavailable');
    return;
  }

  const params = buildParamsFromNetwork(pn);
  pn._initialControlSpeed = params.speed;
  installAutoAdaptiveLineDetail(pn, params);
  installVisibilityLifecycle(pn);
  manager.setContext({
    particleInstance: pn,
    params,
    pane: null,
    container: null,
    applyParamsToNetwork
  });

  ensurePaneContainer();

  if (mobileControls) mobileControls.destroy();
  mobileControls = mountMobileControls(pn, {
    randomizeVisuals: () => invokePaneAction(ui =>
      ui.randomizeVisualParams({ preserveParticleSize: true }))
  });

  manager.register('c', (context, event) => {
    handleContextualControlsHotkey(pn, event, () => invokePaneAction(ui => ui.togglePane()));
  }, 'Copy Selection (Ctrl+C) / Recolor Hovered Hole / Toggle Controls', { preventDefault: false });
  manager.register('v', (context, event) => handlePasteSelectionHotkey(pn, event), 'Paste Selection (Ctrl+V)', { preventDefault: false });
  manager.register('z', (context, event) => handleUndoSelectionHotkey(pn, event), 'Undo Paste or Deletion (Ctrl+Z)', { preventDefault: false });
  manager.register('a', (context, event) => handleSelectAllHotkey(pn, event), 'Select All (Ctrl+A) / Hold to Gather', { preventDefault: false });
  // Use event.key so Shift+= and the number pad share the same handler.
  // HotkeyManager leaves browser zoom and editable fields alone.
  let speedToast;
  function changeSpeed(context, event) {
    const step = event.key === '+' ? 10 : -10;
    const speed = Math.max(0, Math.min(200, Math.round(pn.options.velocity * 100) + step)) / 100;
    if (event.repeat && pn.options.velocity === speed) return;
    context.params.speed = speed;
    applyPhysicsParamsToNetwork(pn, { speed });
    context.refreshSpeed?.();
    speedToast?.remove();
    speedToast = manager.showToast('Speed ' + speed.toFixed(2), { duration: 1000 });
  }
  manager.register('+', changeSpeed, 'Increase Particle Speed');
  manager.register('-', changeSpeed, 'Decrease Particle Speed');
  manager.register('s', (context, event) => {
    if (event.repeat || event.shiftKey) return;
    if (!pn.options.particleCollision) {
      manager.showToast('Enable Particle Collision in Controls first');
      return;
    }
    const enable = !pn._collisionAudio;
    if (activeUi) activeUi.changeCollisionSound(enable);
    else context.params.collisionSound = setCollisionSound(pn, enable,
      () => manager.showToast('Collision audio unavailable'));
    if (!!pn._collisionAudio === enable) {
      manager.showToast(enable ? 'Collision sound on' : 'Collision sound off');
    }
  }, 'Toggle Collision Sound');
  manager.register('p', () => {
    const monitor = pn.performanceMonitor;
    if (!monitor || !pn.options) return;
    monitor.toggleOverlay();
    pn.options.performanceOverlay = monitor.options.showOverlay;
    params.performanceOverlay = monitor.options.showOverlay;
    manager.showToast(
      `Performance Overlay: ${monitor.options.showOverlay ? 'Enabled' : 'Disabled'}`,
      { duration: 1500 }
    );
  }, 'Performance Overlay');
  manager.register('r', () => invokePaneAction(ui => ui.randomizeVisualParams()), 'Randomize Visuals');
  manager.register('d', () => invokePaneAction(ui => ui.doReset()), 'Reset to Default');
  manager.register('h', () => manager.showHelp({
    position: 'bottom-right',
    duration: 3000,
    includeMouse: true
  }), 'Show Help');
  manager.register('m', () => invokePaneAction(ui => ui.hotkeyHandlers.handleColorMethod(manager.context)), 'Cycle Color Method');
  manager.register('b', (context, event) => {
    if (!event || !event.shiftKey) {
      pn.beginGravityWellPlacement('black', true);
      return;
    }
    startBenchmark(pn);
  }, 'Add Black Hole (Shift+B Benchmark)');
  manager.register('w', () => pn.beginGravityWellPlacement('white', true), 'Add White Hole');
  manager.register('i', (context, event) => {
    handleGravityWellInfoHotkey(pn, event, manager);
  }, 'Toggle Gravity Well Information');
  manager.register('l', () => {
    const capped = pn.toggleGravityWellAccelerationCap();
    manager.showToast(`Gravity acceleration: ${capped ? `Capped at ${pn.gravityWellAccelerationLimit}` : 'Unlimited'}`, { duration: 1500 });
  }, 'Toggle Unlimited Gravity Acceleration');
  manager.register('delete', () => handleDeleteSelectionHotkey(pn), 'Delete Selection / Remove Gravity Well Under Pointer');
  manager.register('escape', () => pn.cancelGravityWellPlacement(), 'Cancel or Deselect Gravity Well');

  console.log('HotkeyManager: Bootstrap hotkeys registered', Array.from(manager.handlers.keys()));
}

function destroySettingsOwnership() {
  lifecycleGeneration++;
  const pn = window.particleInstance;
  if (mobileControls) mobileControls.destroy();
  mobileControls = null;
  if (activeUi) activeUi.destroy();
  activeUi = null;
  if (pn && pn._adaptiveLineDetailController) pn._adaptiveLineDetailController.destroy();
  window.particleSettingsUi = null;
  paneBuildPromise = null;
  const strayContainer = document.getElementById('tp-container');
  if (strayContainer && strayContainer.parentNode) strayContainer.parentNode.removeChild(strayContainer);
}

window.destroyParticleExperience = function () {
  const pn = window.particleInstance;
  destroySettingsOwnership();
  if (pn && pn._handleVisibilityChange) {
    document.removeEventListener('visibilitychange', pn._handleVisibilityChange);
    pn._handleVisibilityChange = null;
  }
  if (window._benchmarkRunner) {
    if (typeof window._benchmarkRunner.destroy === 'function') window._benchmarkRunner.destroy();
    window._benchmarkRunner = null;
  }
  if (window.hotkeyManager && typeof window.hotkeyManager.destroy === 'function') {
    window.hotkeyManager.destroy();
  }
  if (pn && typeof pn.destroy === 'function') pn.destroy();
  window.particleInstance = null;
};

window.createParticleExperience = function () {
  if (window.particleInstance && !window.particleInstance._destroyed) return window.particleInstance;
  if (!window.hotkeyManager || window.hotkeyManager._destroyed) {
    window.hotkeyManager = new window.HotkeyManager();
  }
  const pn = window.createParticleNetwork();
  if (pn) registerBootstrapHotkeys();
  return pn;
};

window.addEventListener('DOMContentLoaded', registerBootstrapHotkeys);
