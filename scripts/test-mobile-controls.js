#!/usr/bin/env node

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

function parseArgs(argv) {
  const options = { url: null, section: 'all', screenshotDir: null, headed: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--section') options.section = argv[++i];
    else if (arg === '--screenshot-dir') options.screenshotDir = argv[++i];
    else if (arg === '--headed') options.headed = true;
    else if (!options.url) options.url = arg;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!options.url) throw new Error('Usage: rtk node scripts/test-mobile-controls.js <url> [--section gestures|palette] [--screenshot-dir DIR]');
  if (!['all', 'gestures', 'palette'].includes(options.section)) throw new Error(`Unknown section: ${options.section}`);
  return options;
}

async function load(page, url) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction(() => window.particleInstance && window.particleInstance.canvas, null, { timeout: 30000 });
}

async function sendCanvasPointer(page, type, pointerId, point, buttons = 1) {
  await page.evaluate(({ type, pointerId, point, buttons }) => {
    const canvas = window.particleInstance.canvas;
    const rect = canvas.getBoundingClientRect();
    canvas.dispatchEvent(new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId,
      pointerType: 'touch',
      isPrimary: pointerId === 1,
      buttons,
      clientX: rect.left + point.x,
      clientY: rect.top + point.y
    }));
  }, { type, pointerId, point, buttons });
}

async function tapControl(page, selector, pointerId) {
  await page.evaluate(({ selector, pointerId }) => {
    const control = document.querySelector(selector);
    if (!control) throw new Error(`Missing control: ${selector}`);
    const rect = control.getBoundingClientRect();
    const init = {
      bubbles: true,
      cancelable: true,
      pointerId,
      pointerType: 'touch',
      isPrimary: true,
      clientX: rect.left + rect.width / 2,
      clientY: rect.top + rect.height / 2
    };
    control.dispatchEvent(new PointerEvent('pointerdown', { ...init, buttons: 1 }));
    control.dispatchEvent(new PointerEvent('pointerup', { ...init, buttons: 0 }));
  }, { selector, pointerId });
}

async function holdControl(page, selector, pointerId, duration) {
  const point = await page.evaluate(({ selector, pointerId }) => {
    const control = document.querySelector(selector);
    if (!control) throw new Error(`Missing control: ${selector}`);
    const rect = control.getBoundingClientRect();
    const point = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    control.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true,
      cancelable: true,
      pointerId,
      pointerType: 'touch',
      isPrimary: true,
      buttons: 1,
      clientX: point.x,
      clientY: point.y
    }));
    return point;
  }, { selector, pointerId });
  await page.waitForTimeout(duration);
  await page.evaluate(({ selector, pointerId, point }) => {
    const control = document.querySelector(selector);
    control.dispatchEvent(new PointerEvent('pointerup', {
      bubbles: true,
      cancelable: true,
      pointerId,
      pointerType: 'touch',
      isPrimary: true,
      buttons: 0,
      clientX: point.x,
      clientY: point.y
    }));
  }, { selector, pointerId, point });
}

async function startControlPointer(page, selector, pointerId) {
  return page.evaluate(({ selector, pointerId }) => {
    const control = document.querySelector(selector);
    if (!control) throw new Error(`Missing control: ${selector}`);
    const rect = control.getBoundingClientRect();
    const point = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    control.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true,
      cancelable: true,
      pointerId,
      pointerType: 'touch',
      isPrimary: true,
      buttons: 1,
      clientX: point.x,
      clientY: point.y
    }));
    return point;
  }, { selector, pointerId });
}

async function finishControlPointer(page, selector, type, pointerId, point, offset = { x: 0, y: 0 }) {
  await page.evaluate(({ selector, type, pointerId, point, offset }) => {
    const control = document.querySelector(selector);
    if (!control) throw new Error(`Missing control: ${selector}`);
    control.dispatchEvent(new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId,
      pointerType: 'touch',
      isPrimary: true,
      buttons: type === 'pointerup' || type === 'pointercancel' ? 0 : 1,
      clientX: point.x + offset.x,
      clientY: point.y + offset.y
    }));
  }, { selector, type, pointerId, point, offset });
}

async function openCountDialogWithHold(page, pointerId) {
  await holdControl(page, '[data-mobile-particle-count-trigger]', pointerId, 575);
  await page.waitForFunction(() => document.querySelector('[data-mobile-particle-count-dialog]')?.open);
}

async function submitCountDialog(page, value) {
  return page.evaluate(value => {
    const dialog = document.querySelector('[data-mobile-particle-count-dialog]');
    const input = dialog.querySelector('[data-mobile-particle-count-input]');
    input.value = value;
    dialog.querySelector('form').requestSubmit();
    return {
      open: dialog.open,
      error: dialog.querySelector('[data-mobile-particle-count-error]').textContent,
      invalid: input.getAttribute('aria-invalid'),
      focused: document.activeElement === input
    };
  }, value);
}

async function dragPaletteToken(page, type, destination, pointerId) {
  await page.evaluate(({ type, destination, pointerId }) => {
    const token = document.querySelector(`[data-hole-type="${type}"]`);
    if (!token) throw new Error(`Missing ${type} hole token`);
    const tokenRect = token.getBoundingClientRect();
    const start = { x: tokenRect.left + tokenRect.width / 2, y: tokenRect.top + tokenRect.height / 2 };
    const init = {
      bubbles: true,
      cancelable: true,
      pointerId,
      pointerType: 'touch',
      isPrimary: true
    };
    token.dispatchEvent(new PointerEvent('pointerdown', {
      ...init,
      buttons: 1,
      clientX: start.x,
      clientY: start.y
    }));
    window.dispatchEvent(new PointerEvent('pointermove', {
      ...init,
      buttons: 1,
      clientX: destination.x,
      clientY: destination.y
    }));
    window.dispatchEvent(new PointerEvent('pointerup', {
      ...init,
      buttons: 0,
      clientX: destination.x,
      clientY: destination.y
    }));
  }, { type, destination, pointerId });
}

async function dragExistingWellToToken(page, well, type, pointerId) {
  const destination = await page.evaluate(type => {
    const canvasRect = window.particleInstance.canvas.getBoundingClientRect();
    const tokenRect = document.querySelector(`[data-hole-type="${type}"]`).getBoundingClientRect();
    return {
      x: tokenRect.left + tokenRect.width / 2 - canvasRect.left,
      y: tokenRect.top + tokenRect.height / 2 - canvasRect.top
    };
  }, type);
  await sendCanvasPointer(page, 'pointerdown', pointerId, well);
  const neutral = { x: Math.min(300, well.x + 50), y: Math.min(760, well.y + 30) };
  await sendCanvasPointer(page, 'pointermove', pointerId, neutral);
  await sendCanvasPointer(page, 'pointermove', pointerId, neutral);
  const armedAwayFromButton = await page.evaluate(type => {
    const target = document.querySelector(`[data-hole-type="${type}"]`);
    return target.classList.contains('is-delete-option') &&
      !target.classList.contains('is-delete-target') &&
      getComputedStyle(target.querySelector('.mobile-hole-trash')).display === 'block';
  }, type);
  await sendCanvasPointer(page, 'pointermove', pointerId, destination);
  await sendCanvasPointer(page, 'pointermove', pointerId, destination);
  const feedback = await page.evaluate(type => {
    const target = document.querySelector(`[data-hole-type="${type}"]`);
    const other = document.querySelector(`[data-hole-type="${type === 'black' ? 'white' : 'black'}"]`);
    return {
      option: target.classList.contains('is-delete-option'),
      target: target.classList.contains('is-delete-target'),
      trashVisible: getComputedStyle(target.querySelector('.mobile-hole-trash')).display === 'block',
      label: target.getAttribute('aria-label'),
      otherUnchanged: !other.classList.contains('is-delete-option') &&
        getComputedStyle(other.querySelector('.mobile-hole-trash')).display === 'none'
    };
  }, type);
  feedback.armedAwayFromButton = armedAwayFromButton;
  await sendCanvasPointer(page, 'pointerup', pointerId, destination, 0);
  feedback.cleared = await page.evaluate(type => {
    const target = document.querySelector(`[data-hole-type="${type}"]`);
    return !target.classList.contains('is-delete-option') &&
      target.getAttribute('aria-label') === `Drag ${type} hole onto canvas`;
  }, type);
  return feedback;
}

async function resetSingleParticle(page) {
  await page.evaluate(() => {
    const pn = window.particleInstance;
    pn.options.interactive = true;
    pn.options.velocity = 0;
    pn.options.curvedDrift = false;
    pn.options.particleCollision = false;
    pn.options.particleAttraction = false;
    pn.options.particleRepulsion = false;
    pn.setParticleCount(1);
    pn.clearGravityWells();
    if (pn._rafId != null) cancelAnimationFrame(pn._rafId);
    pn._rafId = null;
    pn._rafActive = false;
    pn.posX[0] = 100;
    pn.posY[0] = 300;
    pn.velX[0] = 0;
    pn.velY[0] = 0;
    pn.o[0].x = 100;
    pn.o[0].y = 300;
    pn.o[0].velocity.x = 0;
    pn.o[0].velocity.y = 0;
  });
}

async function runGestures(page, screenshotDir) {
  await resetSingleParticle(page);
  await sendCanvasPointer(page, 'pointerdown', 1, { x: 220, y: 300 });
  const oneFingerVelocity = await page.evaluate(() => {
    const pn = window.particleInstance;
    pn._updateSoA();
    return pn.velX[0];
  });
  await sendCanvasPointer(page, 'pointerup', 1, { x: 220, y: 300 }, 0);
  assert(oneFingerVelocity > 0, `one finger should pull inward, got vx=${oneFingerVelocity}`);

  await resetSingleParticle(page);
  await sendCanvasPointer(page, 'pointerdown', 1, { x: 200, y: 280 });
  await sendCanvasPointer(page, 'pointerdown', 2, { x: 240, y: 320 });
  const twoFingerVelocity = await page.evaluate(() => {
    const pn = window.particleInstance;
    pn._updateSoA();
    return pn.velX[0];
  });
  await sendCanvasPointer(page, 'pointerup', 2, { x: 240, y: 320 }, 0);
  await sendCanvasPointer(page, 'pointerup', 1, { x: 200, y: 280 }, 0);
  assert(twoFingerVelocity < 0, `two fingers should push outward, got vx=${twoFingerVelocity}`);

  const mobileWellInfluence = await page.evaluate(() => {
    const pn = window.particleInstance;
    const previousSpin = pn.options.gravityWellSpin;
    const sample = (type, distance) => {
      pn.clearGravityWells();
      pn.addGravityWell(type, 195, 422, 60);
      pn.posX[0] = 195 + distance;
      pn.posY[0] = 422;
      pn.velX[0] = 0;
      pn.velY[0] = 0;
      pn.options.gravityWellSpin = 0;
      pn._updateSoA();
      return pn.velX[0];
    };
    const result = {
      mobileLayout: pn._mobileLayoutMedia?.matches === true,
      blackInside: sample('black', 100),
      blackOutside: sample('black', 150),
      whiteInside: sample('white', 100),
      whiteOutside: sample('white', 150)
    };
    pn.options.gravityWellSpin = previousSpin;
    pn.clearGravityWells();
    return result;
  });
  assert.strictEqual(mobileWellInfluence.mobileLayout, true);
  assert(mobileWellInfluence.blackInside > 0, 'black-hole core should push outward inside the safe-orbit shell');
  assert.strictEqual(mobileWellInfluence.blackOutside, 0, 'black hole should stop beyond its mobile influence radius');
  assert(mobileWellInfluence.whiteInside > 0, 'white hole should repel inside the mobile influence radius');
  assert.strictEqual(mobileWellInfluence.whiteOutside, 0, 'white hole should stop beyond its mobile influence radius');

  const mobileBlackHoleOrbit = await page.evaluate(() => {
    const pn = window.particleInstance;
    const previous = {
      interactive: pn.options.interactive,
      velocity: pn.options.velocity,
      curvedDrift: pn.options.curvedDrift,
      boundaryMode: pn.options.boundaryMode,
      gravityWellSpin: pn.options.gravityWellSpin
    };
    const center = { x: pn.i.size.width * 0.5, y: pn.i.size.height * 0.5 };
    const stopLoop = () => {
      if (pn._rafId != null) cancelAnimationFrame(pn._rafId);
      pn._rafId = null;
      pn._rafActive = false;
    };

    pn.options.interactive = false;
    pn.options.velocity = 0.66;
    pn.options.curvedDrift = false;
    pn.options.boundaryMode = 'bounce';
    pn.options.gravityWellSpin = 0.2;
    pn.attractionForce = null;
    pn.repulsionForce = null;
    pn.setParticleCount(1);
    pn.clearGravityWells();
    const well = pn.addGravityWell('black', center.x, center.y, 60);
    stopLoop();
    pn.posX[0] = center.x + well.radius;
    pn.posY[0] = center.y;
    pn.velX[0] = 0;
    pn.velY[0] = 0.66;
    pn.sizeA[0] = 1;

    const envelope = Math.max(
      well.radius,
      Math.min(well.radius * 2, Math.min(pn.i.size.width, pn.i.size.height) * 0.45)
    );
    let maxDistance = 0;
    let wallHits = 0;
    for (let frame = 0; frame < 1000; frame++) {
      pn._updateSoA();
      maxDistance = Math.max(maxDistance, Math.hypot(pn.posX[0] - center.x, pn.posY[0] - center.y));
      const size = pn.sizeA[0];
      if (pn.posX[0] <= size || pn.posX[0] >= pn.i.size.width - size ||
          pn.posY[0] <= size || pn.posY[0] >= pn.i.size.height - size) wallHits++;
    }

    const result = { radius: well.radius, envelope, maxDistance, wallHits };
    pn.clearGravityWells();
    Object.assign(pn.options, previous);
    return result;
  });
  assert.strictEqual(mobileBlackHoleOrbit.radius, 60, 'orbit containment must not resize the visible phone well');
  assert(mobileBlackHoleOrbit.maxDistance <= mobileBlackHoleOrbit.envelope + 0.01,
    `default mobile black-hole orbit escaped ${mobileBlackHoleOrbit.envelope}px: ${mobileBlackHoleOrbit.maxDistance}`);
  assert.strictEqual(mobileBlackHoleOrbit.wallHits, 0, 'default mobile black-hole orbit reached a viewport wall');

  const mobileOrbitEnvelopes = await page.evaluate(() => {
    const pn = window.particleInstance;
    const previous = {
      interactive: pn.options.interactive,
      velocity: pn.options.velocity,
      curvedDrift: pn.options.curvedDrift,
      boundaryMode: pn.options.boundaryMode,
      gravityWellSpin: pn.options.gravityWellSpin
    };
    const center = { x: pn.i.size.width * 0.5, y: pn.i.size.height * 0.5 };
    const viewportLimit = Math.min(pn.i.size.width, pn.i.size.height) * 0.45;
    const stopLoop = () => {
      if (pn._rafId != null) cancelAnimationFrame(pn._rafId);
      pn._rafId = null;
      pn._rafActive = false;
    };
    const setParticle = (distance, tangentialVelocity, outwardVelocity) => {
      pn.posX[0] = center.x;
      pn.posY[0] = center.y + distance;
      pn.velX[0] = tangentialVelocity;
      pn.velY[0] = outwardVelocity;
      pn.sizeA[0] = 1;
    };
    const resultAfterStep = envelope => {
      pn._updateSoA();
      const dx = pn.posX[0] - center.x;
      const dy = pn.posY[0] - center.y;
      const distance = Math.hypot(dx, dy);
      const unitX = dx / distance;
      const unitY = dy / distance;
      return {
        envelope,
        distance,
        radialVelocity: pn.velX[0] * unitX + pn.velY[0] * unitY,
        tangentialVelocity: -pn.velX[0] * unitY + pn.velY[0] * unitX
      };
    };
    const sampleBlackHole = radius => {
      pn.clearGravityWells();
      const well = pn.addGravityWell('black', center.x, center.y, radius);
      stopLoop();
      const envelope = Math.max(well.radius, Math.min(well.radius * 2, viewportLimit));
      setParticle(envelope - 1, 3, 20);
      return { radius: well.radius, ...resultAfterStep(envelope) };
    };

    pn.options.interactive = false;
    pn.options.velocity = 0;
    pn.options.curvedDrift = false;
    pn.options.boundaryMode = 'none';
    pn.options.gravityWellSpin = 0;
    pn.attractionForce = null;
    pn.repulsionForce = null;
    pn.setParticleCount(1);
    stopLoop();

    const cases = [60, 150, 220].map(sampleBlackHole);

    pn.clearGravityWells();
    const strong = pn.addGravityWell('black', center.x, center.y, 60);
    strong.strength = 100;
    const weak = pn.addGravityWell('black', center.x, center.y, 150);
    weak.strength = 0.1;
    stopLoop();
    setParticle(119, 3, 20);
    const strongestOverlap = resultAfterStep(120);

    pn.clearGravityWells();
    pn.addGravityWell('white', center.x, center.y, 60);
    stopLoop();
    setParticle(119, 3, 20);
    const whiteHole = resultAfterStep(120);

    pn.clearGravityWells();
    Object.assign(pn.options, previous);
    return { viewportLimit, cases, strongestOverlap, whiteHole };
  });
  const expectedEnvelopes = new Map([[60, 120], [150, 175.5], [220, 220]]);
  for (const sample of mobileOrbitEnvelopes.cases) {
    const expected = expectedEnvelopes.get(sample.radius);
    assert(Math.abs(sample.envelope - expected) < 0.001,
      `unexpected ${sample.radius}px mobile orbit envelope: ${sample.envelope}`);
    assert(sample.distance <= expected + 0.01,
      `${sample.radius}px mobile black hole escaped its ${expected}px envelope: ${sample.distance}`);
    assert(sample.radialVelocity <= 0.001,
      `${sample.radius}px mobile containment retained outward radial velocity: ${sample.radialVelocity}`);
    assert(Math.abs(sample.tangentialVelocity) > 1,
      `${sample.radius}px mobile containment removed tangential motion: ${sample.tangentialVelocity}`);
  }
  const intentionallyLarge = mobileOrbitEnvelopes.cases.find(sample => sample.radius === 220);
  assert(intentionallyLarge.distance > mobileOrbitEnvelopes.viewportLimit,
    'an intentionally large mobile black hole was clamped below its own radius');
  assert(mobileOrbitEnvelopes.strongestOverlap.distance <= 120.01,
    `overlapping black holes did not use the strongest envelope: ${mobileOrbitEnvelopes.strongestOverlap.distance}`);
  assert(mobileOrbitEnvelopes.strongestOverlap.radialVelocity <= 0.001 &&
    Math.abs(mobileOrbitEnvelopes.strongestOverlap.tangentialVelocity) > 1,
  'strongest-envelope containment must remove only outward radial velocity');
  assert(mobileOrbitEnvelopes.whiteHole.distance > 120 && mobileOrbitEnvelopes.whiteHole.radialVelocity > 0,
    'mobile white-hole motion should remain unconstrained outside its influence radius');

  const mobileSnapIds = await page.evaluate(() => {
    const pn = window.particleInstance;
    pn.clearGravityWells();
    const active = pn.addGravityWell('black', 120, 420, 60);
    const targetX = pn.addGravityWell('white', 210, 240, 60);
    const targetY = pn.addGravityWell('black', 360, 700, 60);
    return { active: active.id, targetX: targetX.id, targetY: targetY.id };
  });
  await sendCanvasPointer(page, 'pointerdown', 1, { x: 120, y: 420 });
  await sendCanvasPointer(page, 'pointermove', 1, { x: 220, y: 690 });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const mobileSnapEntered = await page.evaluate(ids => {
    const pn = window.particleInstance;
    const well = pn.getGravityWell(ids.active);
    return {
      x: well.x,
      y: well.y,
      selectedId: pn.selectedGravityWellId,
      selectedWellIds: Array.from(pn.selectedGravityWellIds),
      state: pn._gravityWellSnapState ? { ...pn._gravityWellSnapState } : null,
      guide: pn._getGravityWellGuideState ? pn._getGravityWellGuideState() : null,
      measurements: pn._getGravityWellMeasurements().map(measurement => ({ ...measurement })),
      layout: pn._gravityWellOverlayLayout ? JSON.parse(JSON.stringify(pn._gravityWellOverlayLayout)) : null,
      overlay: pn._gravityWellOverlay ? {
        width: pn._gravityWellOverlay.width,
        height: pn._gravityWellOverlay.height,
        cssWidth: pn._gravityWellOverlay.style.width,
        cssHeight: pn._gravityWellOverlay.style.height
      } : null
    };
  }, mobileSnapIds);
  if (screenshotDir) {
    fs.mkdirSync(screenshotDir, { recursive: true });
    await page.screenshot({ path: path.join(screenshotDir, 'drag-info-phone-dpr2.png') });
  }
  const mobileAdjustOrigin = { x: 80, y: 780 };
  await sendCanvasPointer(page, 'pointerdown', 2, mobileAdjustOrigin);
  await sendCanvasPointer(page, 'pointermove', 2, { x: mobileAdjustOrigin.x, y: mobileAdjustOrigin.y - 48 });
  const mobileRadiusOnly = await page.evaluate(id => {
    const pn = window.particleInstance;
    const well = pn.getGravityWell(id);
    return {
      x: well.x,
      y: well.y,
      radius: well.radius,
      snap: pn._gravityWellSnapState ? { ...pn._gravityWellSnapState } : null,
      guide: pn._getGravityWellGuideState ? pn._getGravityWellGuideState() : null
    };
  }, mobileSnapIds.active);
  await sendCanvasPointer(page, 'pointerup', 2, { x: mobileAdjustOrigin.x, y: mobileAdjustOrigin.y - 48 }, 0);
  await sendCanvasPointer(page, 'pointermove', 1, { x: 225, y: 715 });
  const mobileSnapHeld = await page.evaluate(id => {
    const well = window.particleInstance.getGravityWell(id);
    return { x: well.x, y: well.y };
  }, mobileSnapIds.active);
  await sendCanvasPointer(page, 'pointermove', 1, { x: 227, y: 720 });
  await sendCanvasPointer(page, 'pointermove', 1, { x: 223, y: 713 });
  const mobileOutsideEntry = await page.evaluate(id => {
    const well = window.particleInstance.getGravityWell(id);
    return { x: well.x, y: well.y };
  }, mobileSnapIds.active);
  await sendCanvasPointer(page, 'pointercancel', 1, { x: 223, y: 713 }, 0);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const mobileSnapCancelled = await page.evaluate(() => {
    const pn = window.particleInstance;
    return {
      snap: pn._gravityWellSnapState,
      guide: pn._gravityWellGuideState,
      drag: pn._gravityWellDrag,
      selectedId: pn.selectedGravityWellId,
      selectedWellIds: Array.from(pn.selectedGravityWellIds),
      selectionMarkers: pn._gravityWellOverlayLayout?.selectionMarkers || []
    };
  });
  assert.deepStrictEqual({ x: mobileSnapEntered.x, y: mobileSnapEntered.y }, { x: 210, y: 700 },
    'touch snapping did not use the 12px entry threshold on both axes');
  assert.strictEqual(mobileSnapEntered.state?.snapXTargetId, mobileSnapIds.targetX);
  assert.strictEqual(mobileSnapEntered.state?.snapYTargetId, mobileSnapIds.targetY);
  assert.deepStrictEqual(mobileSnapHeld, { x: 210, y: 700 }, 'touch snapping did not hold through the 16px release threshold');
  assert.deepStrictEqual(mobileOutsideEntry, { x: 223, y: 713 }, 'touch snapping reacquired outside the 12px entry threshold');
  assert(mobileSnapEntered.guide && mobileSnapEntered.guide.xLabel === 'X 210 px' &&
    mobileSnapEntered.guide.yLabel === 'Y 700 px', 'touch drag did not expose coordinate guides');
  assert(mobileSnapEntered.layout?.metadataRecords?.length === mobileSnapEntered.measurements.length &&
    mobileSnapEntered.layout.metadataRecords.every(record => record.positionLabel && record.radiusLabel && record.behaviorLabel),
    'touch drag measurements did not expose target metadata');
  assert(mobileSnapEntered.selectedId === mobileSnapIds.active && !mobileSnapEntered.selectedWellIds.length &&
    !mobileSnapEntered.layout?.selectionMarkers?.length,
  'touch drag promoted transient manipulation into persistent well selection');
  assert(mobileRadiusOnly.x === 210 && mobileRadiusOnly.y === 700 && mobileRadiusOnly.radius > 60 &&
    mobileRadiusOnly.snap?.snapXTargetId === mobileSnapIds.targetX &&
    mobileRadiusOnly.snap?.snapYTargetId === mobileSnapIds.targetY &&
    mobileRadiusOnly.guide?.xLabel === 'X 210 px' && mobileRadiusOnly.guide?.yLabel === 'Y 700 px',
  'radius-only touch adjustment changed the snapped center or cleared annotations');
  assert(mobileSnapEntered.layout && mobileSnapEntered.layout.guideLabels.length === 2 &&
    mobileSnapEntered.layout.metadataLabels.length === 2, 'DPR2 touch drag did not paint shared overlay annotations');
  assert(mobileSnapEntered.layout.gridLines.length === 30 &&
    mobileSnapEntered.layout.gridLines.some(line =>
      line.axis === 'x' && line.fraction === 1 / 16 && line.tier === 'minor') &&
    mobileSnapEntered.layout.gridLines.some(line =>
      line.axis === 'x' && line.fraction === 1 / 8 && line.tier === 'minor') &&
    mobileSnapEntered.layout.gridLines.some(line =>
      line.axis === 'y' && line.fraction === 15 / 16 && line.tier === 'minor') &&
    mobileSnapEntered.layout.centerMarker?.x === 195 && mobileSnapEntered.layout.centerMarker?.y === 422,
  'DPR2 touch drag did not expose the denser logical-coordinate grid and center marker');
  assert.deepStrictEqual(mobileSnapEntered.overlay, {
    width: 780,
    height: 1688,
    cssWidth: '390px',
    cssHeight: '844px'
  }, 'gravity overlay did not keep logical CSS coordinates at DPR2');
  assert.deepStrictEqual(mobileSnapCancelled, {
    snap: null,
    guide: null,
    drag: null,
    selectedId: null,
    selectedWellIds: [],
    selectionMarkers: []
  },
    'touch pointer cancellation left transient snap or guide state behind');

  const movedWell = await page.evaluate(() => {
    const pn = window.particleInstance;
    pn.clearGravityWells();
    return pn.addGravityWell('black', 180, 420, 80).id;
  });
  await sendCanvasPointer(page, 'pointerdown', 1, { x: 180, y: 420 });
  await sendCanvasPointer(page, 'pointermove', 1, { x: 215, y: 445 });
  await sendCanvasPointer(page, 'pointerup', 1, { x: 215, y: 445 }, 0);
  const moved = await page.evaluate(id => {
    const pn = window.particleInstance;
    const well = pn.getGravityWell(id);
    const selectionOverlay = document.querySelector('.particle-selection-overlay');
    return {
      x: well.x,
      y: well.y,
      radius: well.radius,
      strength: well.strength,
      selectedId: pn.selectedGravityWellId,
      selectedWellIds: Array.from(pn.selectedGravityWellIds),
      selectionOverlayHidden: !selectionOverlay || getComputedStyle(selectionOverlay).display === 'none'
    };
  }, movedWell);
  assert(moved.x > 200 && moved.y > 435, 'one-finger well drag did not move the well');
  assert.strictEqual(moved.radius, 80);
  assert(moved.selectedId === null && !moved.selectedWellIds.length && moved.selectionOverlayHidden,
    'one-finger well drag left persistent well selection after release');

  const adjustOrigin = { x: 150, y: 700 };
  await sendCanvasPointer(page, 'pointerdown', 1, { x: moved.x, y: moved.y });
  await sendCanvasPointer(page, 'pointerdown', 2, adjustOrigin);
  await sendCanvasPointer(page, 'pointermove', 2, { x: adjustOrigin.x + 8, y: adjustOrigin.y - 8 });
  const withinTolerance = await page.evaluate(id => {
    const pn = window.particleInstance;
    const well = pn.getGravityWell(id);
    return { mode: pn._mobileGesture.mode, radius: well.radius, strength: well.strength };
  }, movedWell);
  assert.deepStrictEqual(withinTolerance, { mode: 'well-adjust', radius: 80, strength: 12 });

  await sendCanvasPointer(page, 'pointermove', 2, { x: adjustOrigin.x, y: adjustOrigin.y - 72 });
  const larger = await page.evaluate(id => {
    const well = window.particleInstance.getGravityWell(id);
    return { radius: well.radius, strength: well.strength };
  }, movedWell);
  assert(larger.radius > 120, `upward second-finger movement did not increase radius, got ${larger.radius}`);
  assert.strictEqual(larger.strength, 12, 'vertical movement should not change strength');

  await sendCanvasPointer(page, 'pointermove', 2, { x: adjustOrigin.x, y: adjustOrigin.y + 52 });
  const smaller = await page.evaluate(id => {
    const well = window.particleInstance.getGravityWell(id);
    return { radius: well.radius, strength: well.strength };
  }, movedWell);
  assert(smaller.radius < 60, `downward second-finger movement did not decrease radius, got ${smaller.radius}`);
  assert.strictEqual(smaller.strength, 12, 'vertical movement should not change strength');

  await sendCanvasPointer(page, 'pointermove', 2, { x: adjustOrigin.x + 76, y: adjustOrigin.y });
  const faster = await page.evaluate(id => {
    const well = window.particleInstance.getGravityWell(id);
    return { radius: well.radius, strength: well.strength };
  }, movedWell);
  assert(Math.abs(faster.strength) > 12, `rightward second-finger movement did not increase speed, got ${faster.strength}`);
  assert.strictEqual(faster.radius, 80, 'horizontal movement should not change radius');

  await sendCanvasPointer(page, 'pointermove', 2, { x: adjustOrigin.x - 76, y: adjustOrigin.y });
  const slower = await page.evaluate(id => {
    const well = window.particleInstance.getGravityWell(id);
    return { radius: well.radius, strength: well.strength };
  }, movedWell);
  assert(Math.abs(slower.strength) < 12, `leftward second-finger movement did not decrease speed, got ${slower.strength}`);
  assert.strictEqual(slower.radius, 80, 'horizontal movement should not change radius');
  assert.strictEqual(Math.sign(slower.strength), Math.sign(faster.strength));

  await sendCanvasPointer(page, 'pointerup', 2, { x: adjustOrigin.x - 76, y: adjustOrigin.y }, 0);
  const resumedMode = await page.evaluate(() => window.particleInstance._mobileGesture.mode);
  assert.strictEqual(resumedMode, 'well-move', 'releasing the second finger should resume one-finger well movement');
  await sendCanvasPointer(page, 'pointerup', 1, { x: moved.x, y: moved.y }, 0);

  await page.evaluate(id => window.particleInstance.updateGravityWell(id, { radius: 80, strength: -12 }), movedWell);
  await sendCanvasPointer(page, 'pointerdown', 1, { x: moved.x, y: moved.y });
  await sendCanvasPointer(page, 'pointerdown', 2, adjustOrigin);
  await sendCanvasPointer(page, 'pointermove', 2, { x: adjustOrigin.x + 76, y: adjustOrigin.y });
  const reversedFaster = await page.evaluate(id => window.particleInstance.getGravityWell(id).strength, movedWell);
  assert(reversedFaster < -12, `rightward movement should increase reversed-well speed, got ${reversedFaster}`);
  await sendCanvasPointer(page, 'pointermove', 2, { x: adjustOrigin.x - 76, y: adjustOrigin.y });
  const reversedSlower = await page.evaluate(id => window.particleInstance.getGravityWell(id).strength, movedWell);
  assert(reversedSlower > -12 && reversedSlower < 0, `leftward movement should decrease reversed-well speed, got ${reversedSlower}`);
  await sendCanvasPointer(page, 'pointerup', 2, { x: adjustOrigin.x - 76, y: adjustOrigin.y }, 0);
  await sendCanvasPointer(page, 'pointerup', 1, { x: moved.x, y: moved.y }, 0);

  const strengthBefore = await page.evaluate(id => window.particleInstance.getGravityWell(id).strength, movedWell);
  const strengthPoint = await page.evaluate(id => {
    const well = window.particleInstance.getGravityWell(id);
    return { x: well.x, y: well.y };
  }, movedWell);
  await sendCanvasPointer(page, 'pointerdown', 1, strengthPoint);
  await page.waitForTimeout(740);
  await sendCanvasPointer(page, 'pointermove', 1, { x: strengthPoint.x, y: strengthPoint.y - 48 });
  await sendCanvasPointer(page, 'pointerup', 1, { x: strengthPoint.x, y: strengthPoint.y - 48 }, 0);
  const strengthAfter = await page.evaluate(id => window.particleInstance.getGravityWell(id).strength, movedWell);
  assert(Math.abs(strengthAfter) > Math.abs(strengthBefore), 'upward long-press drag did not increase strength');
  assert.strictEqual(Math.sign(strengthAfter), Math.sign(strengthBefore));

  const decreasePoint = await page.evaluate(id => {
    const well = window.particleInstance.getGravityWell(id);
    return { x: well.x, y: well.y };
  }, movedWell);
  await sendCanvasPointer(page, 'pointerdown', 1, decreasePoint);
  await page.waitForTimeout(740);
  await sendCanvasPointer(page, 'pointermove', 1, { x: decreasePoint.x, y: decreasePoint.y + 24 });
  await sendCanvasPointer(page, 'pointerup', 1, { x: decreasePoint.x, y: decreasePoint.y + 24 }, 0);
  const strengthDecreased = await page.evaluate(id => window.particleInstance.getGravityWell(id).strength, movedWell);
  assert(Math.abs(strengthDecreased) < Math.abs(strengthAfter), 'downward long-press drag did not decrease strength');
  assert.strictEqual(Math.sign(strengthDecreased), Math.sign(strengthAfter));

  await sendCanvasPointer(page, 'pointerdown', 1, decreasePoint);
  await sendCanvasPointer(page, 'pointercancel', 1, decreasePoint, 0);
  const cancelled = await page.evaluate(() => {
    const pn = window.particleInstance;
    return {
      mode: pn._mobileGesture.mode,
      pointers: pn._activePointers.size,
      timer: pn._mobileGesture.holdTimer,
      drag: pn._gravityWellDrag
    };
  });
  assert.deepStrictEqual(cancelled, { mode: 'idle', pointers: 0, timer: null, drag: null });

  const beforeRandom = await page.evaluate(() => {
    const pn = window.particleInstance;
    window.__mobileRandomizeEvents = 0;
    window.addEventListener('particle-mobile-randomize', () => { window.__mobileRandomizeEvents++; });
    pn.setParticleCount(64);
    pn.options.particleSize = 7;
    if (window.particleSettingsUi) window.particleSettingsUi.params.particleSize = 7;
    return { size: pn.options.particleSize, count: pn.numParticles, opacity: pn.options.opacity };
  });
  for (const [id, point] of [[1, { x: 70, y: 620 }], [2, { x: 120, y: 620 }], [3, { x: 170, y: 620 }]]) {
    await sendCanvasPointer(page, 'pointerdown', id, point);
  }
  for (const [id, point] of [[3, { x: 170, y: 620 }], [2, { x: 120, y: 620 }], [1, { x: 70, y: 620 }]]) {
    await sendCanvasPointer(page, 'pointerup', id, point, 0);
  }
  await page.waitForFunction(before => {
    const pn = window.particleInstance;
    return pn.options.opacity !== before.opacity || pn.options.lineConnectionDistance !== 120;
  }, beforeRandom, { timeout: 5000 });
  const afterRandom = await page.evaluate(() => ({
    size: window.particleInstance.options.particleSize,
    count: window.particleInstance.numParticles,
    events: window.__mobileRandomizeEvents
  }));
  assert.deepStrictEqual(afterRandom, { size: beforeRandom.size, count: beforeRandom.count, events: 1 });

  for (const [id, point] of [[4, { x: 70, y: 660 }], [5, { x: 120, y: 660 }], [6, { x: 170, y: 660 }]]) {
    await sendCanvasPointer(page, 'pointerdown', id, point);
  }
  await sendCanvasPointer(page, 'pointermove', 4, { x: 100, y: 660 });
  for (const [id, point] of [[6, { x: 170, y: 660 }], [5, { x: 120, y: 660 }], [4, { x: 100, y: 660 }]]) {
    await sendCanvasPointer(page, 'pointerup', id, point, 0);
  }
  await page.waitForTimeout(100);
  assert.strictEqual(await page.evaluate(() => window.__mobileRandomizeEvents), 1, 'three-finger drag randomized visuals');

  return {
    oneFingerVelocity,
    twoFingerVelocity,
    mobileWellInfluence,
    mobileBlackHoleOrbit,
    mobileOrbitEnvelopes,
    mobileSnap: { ids: mobileSnapIds, entered: mobileSnapEntered, radiusOnly: mobileRadiusOnly, held: mobileSnapHeld,
      outsideEntry: mobileOutsideEntry, cancelled: mobileSnapCancelled },
    moved,
    wellAdjust: { withinTolerance, larger, smaller, faster, slower, resumedMode, reversedFaster, reversedSlower },
    strengthBefore,
    strengthAfter,
    strengthDecreased,
    cancelled,
    beforeRandom,
    afterRandom
  };
}

async function runPalette(page, screenshotDir) {
  await page.waitForSelector('[data-mobile-particle-controls]');
  await page.waitForTimeout(3950);
  const layout = await page.evaluate(() => {
    const root = document.querySelector('[data-mobile-particle-controls]');
    const controls = Array.from(root.querySelectorAll('button')).map(button => {
      const rect = button.getBoundingClientRect();
      return {
        label: button.getAttribute('aria-label'),
        width: rect.width,
        height: rect.height,
        top: rect.top,
        bottom: rect.bottom
      };
    });
    const rect = root.getBoundingClientRect();
    const holeRect = root.querySelector('.mobile-hole-bank').getBoundingClientRect();
    const countRect = root.querySelector('.mobile-particle-count-controls').getBoundingClientRect();
    return {
      display: getComputedStyle(root).display,
      opacity: Number(getComputedStyle(root).opacity),
      rect: {
        left: rect.left,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
        width: rect.width,
        height: rect.height
      },
      groupGap: countRect.left - holeRect.right,
      flexDirection: getComputedStyle(root).flexDirection,
      controls
    };
  });
  assert.notStrictEqual(layout.display, 'none');
  assert(layout.opacity < 0.6, `idle palette should be translucent, got ${layout.opacity}`);
  assert.strictEqual(layout.flexDirection, 'row', 'normal phone toolbar should use one row');
  assert(layout.rect.width <= 288, `phone toolbar should be at most 288px wide, got ${layout.rect.width}`);
  assert(layout.rect.height <= 56, `phone toolbar should be at most 56px tall, got ${layout.rect.height}`);
  assert.strictEqual(layout.controls.length, 6, 'toolbar should expose black, white, minus, count, plus, and help buttons');
  assert(layout.controls.every(control => control.width >= 44 && control.height >= 44), 'mobile touch targets must be at least 44px');
  assert(layout.controls.every(control => Math.abs(control.top - layout.controls[0].top) < 1), 'toolbar buttons should share one row');
  assert(layout.groupGap <= 4, `toolbar group gap should be at most 4px, got ${layout.groupGap}`);
  assert(layout.rect.left >= 0 && layout.rect.top >= 0 && layout.rect.right <= 390 && layout.rect.bottom <= 844);
  assert(Math.abs(390 - layout.rect.right - 12) < 1,
    `phone toolbar should be top-right: ${JSON.stringify(layout.rect)}`);

  await page.locator('[data-mobile-hotkey-help]').tap();
  await page.waitForSelector('#hotkey-guide.is-visible');
  const touchHelp = await page.evaluate(() => ({
    expanded: document.querySelector('[data-mobile-hotkey-help]').getAttribute('aria-expanded'),
    active: document.querySelector('[data-mobile-particle-controls]').classList.contains('is-help-open'),
    text: document.getElementById('hotkey-guide').textContent,
    fits: (() => {
      const rect = document.getElementById('hotkey-guide').getBoundingClientRect();
      return rect.left >= 0 && rect.top >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight;
    })()
  }));
  assert.strictEqual(touchHelp.expanded, 'true');
  assert.strictEqual(touchHelp.active, true);
  assert.match(touchHelp.text, /H = Show Help/);
  assert.strictEqual(touchHelp.fits, true, 'touch shortcut guide should fit the viewport');
  await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointerdown', {
    bubbles: true,
    pointerId: 31,
    pointerType: 'touch',
    isPrimary: true,
    clientX: 20,
    clientY: 400
  })));
  await page.waitForTimeout(220);
  assert.strictEqual(await page.locator('#hotkey-guide').count(), 0, 'outside touch should dismiss shortcut help');
  assert.strictEqual(await page.locator('[data-mobile-hotkey-help]').getAttribute('aria-expanded'), 'false');
  await page.locator('[data-mobile-hotkey-help]').tap();
  await page.waitForSelector('#hotkey-guide.is-visible');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(220);
  assert.strictEqual(await page.locator('#hotkey-guide').count(), 0, 'Escape should dismiss shortcut help');

  await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointerdown', {
    bubbles: true,
    pointerId: 30,
    pointerType: 'touch',
    isPrimary: true,
    clientX: 40,
    clientY: 400
  })));
  assert.strictEqual(await page.locator('[data-mobile-particle-controls]').evaluate(root => root.classList.contains('is-active')), true,
    'touch activity should reveal the toolbar');
  await page.waitForTimeout(2400);
  await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointermove', {
    bubbles: true,
    pointerId: 30,
    pointerType: 'touch',
    isPrimary: true,
    clientX: 42,
    clientY: 402
  })));
  await page.waitForTimeout(700);
  assert.strictEqual(await page.locator('[data-mobile-particle-controls]').evaluate(root => root.classList.contains('is-active')), true,
    'latest touch activity should reset the 3s deadline');
  const touchActiveOpacity = await page.locator('[data-mobile-particle-controls]').evaluate(root =>
    Number(getComputedStyle(root).opacity));
  assert(touchActiveOpacity >= 0.94,
    `touch activity should retain the stronger active opacity, got ${touchActiveOpacity}`);
  await page.waitForTimeout(2400);
  assert.strictEqual(await page.locator('[data-mobile-particle-controls]').evaluate(root => root.classList.contains('is-active')), false,
    'toolbar should leave its active state after 3s without activity');
  await page.waitForTimeout(950);
  const touchIdleOpacity = await page.locator('[data-mobile-particle-controls]').evaluate(root => Number(getComputedStyle(root).opacity));
  assert(touchIdleOpacity >= 0.08 && touchIdleOpacity <= 0.12,
    `touch toolbar should fade near 0.1 opacity, got ${touchIdleOpacity}`);

  const adaptiveDefaults = await page.evaluate(() => {
    const createRuntime = options => window.ParticleNetworkConfig.createRuntimeConfig(options, () => 1, () => 1);
    return {
      phoneDefault: createRuntime({}).adaptiveLineDetail,
      phoneExplicitFalse: createRuntime({ adaptiveLineDetail: false }).adaptiveLineDetail,
      phoneExplicitTrue: createRuntime({ adaptiveLineDetail: true }).adaptiveLineDetail,
      liveValue: window.particleInstance.options.adaptiveLineDetail
    };
  });
  assert.deepStrictEqual(adaptiveDefaults, {
    phoneDefault: false,
    phoneExplicitFalse: false,
    phoneExplicitTrue: true,
    liveValue: false
  });

  await page.evaluate(() => window.particleInstance.clearGravityWells());
  await dragPaletteToken(page, 'black', { x: 206, y: 411 }, 29);
  await dragPaletteToken(page, 'white', { x: 137, y: 205 }, 30);
  const fractionalPaletteWells = await page.evaluate(() => {
    const pn = window.particleInstance;
    const layout = pn._gravityWellOverlayLayout;
    return {
      width: pn.i.size.width,
      height: pn.i.size.height,
      wells: pn.gravityWells.map(well => ({ type: well.type, x: well.x, y: well.y })),
      snap: pn._gravityWellSnapState,
      guide: pn._gravityWellGuideState,
      selectedId: pn.selectedGravityWellId,
      selectedWellIds: Array.from(pn.selectedGravityWellIds),
      informationScope: layout?.informationScope ?? null,
      metadataCount: layout?.metadataRecords?.length || 0,
      selectionMarkerCount: layout?.selectionMarkers?.length || 0,
      overlayHidden: !pn._gravityWellOverlay || pn._gravityWellOverlay.style.display === 'none'
    };
  });
  if (screenshotDir) {
    fs.mkdirSync(screenshotDir, { recursive: true });
    await page.screenshot({ path: path.join(screenshotDir, 'mobile-well-placement-released.png') });
  }
  assert.strictEqual(fractionalPaletteWells.wells[0].x, fractionalPaletteWells.width / 2,
    'touch palette placement should snap to the canvas center X slot');
  assert.strictEqual(fractionalPaletteWells.wells[0].y, fractionalPaletteWells.height / 2,
    'touch palette placement should snap to the canvas center Y slot');
	assert.strictEqual(fractionalPaletteWells.wells[1].x, fractionalPaletteWells.width * 3 / 8,
	  'touch palette placement should snap to the nearest uniform eighth X slot');
  assert.strictEqual(fractionalPaletteWells.wells[1].y, fractionalPaletteWells.height / 4,
    'touch palette placement should snap to the canvas quarter Y slot');
  assert.strictEqual(fractionalPaletteWells.snap, null, 'fraction palette commit left snap state behind');
  assert.strictEqual(fractionalPaletteWells.guide, null, 'fraction palette commit left guide state behind');
  assert.strictEqual(fractionalPaletteWells.selectedId, null,
    'touch palette placement should not leave the new well selected');
  assert.deepStrictEqual(fractionalPaletteWells.selectedWellIds, [],
    'touch palette placement should not leave a persistent well selection');
  assert.strictEqual(fractionalPaletteWells.informationScope, null,
    'touch palette placement should not leave well information visible');
  assert.strictEqual(fractionalPaletteWells.metadataCount, 0,
    'touch palette placement should clear well metadata after drop');
  assert.strictEqual(fractionalPaletteWells.selectionMarkerCount, 0,
    'touch palette placement should clear the cyan selection ellipse after drop');
  assert.strictEqual(fractionalPaletteWells.overlayHidden, true,
    'touch palette placement should hide the guide overlay after drop');

  await page.evaluate(() => window.particleInstance.clearGravityWells());
  await dragPaletteToken(page, 'black', { x: 110, y: 360 }, 31);
  await dragPaletteToken(page, 'white', { x: 120, y: 540 }, 32);
  const paletteState = await page.evaluate(() => {
    const pn = window.particleInstance;
    return {
      wells: pn.gravityWells.map(well => ({
        type: well.type,
        x: well.x,
        y: well.y,
        radius: well.radius
      })),
      snap: pn._gravityWellSnapState,
      guide: pn._gravityWellGuideState
    };
  });
  const wells = paletteState.wells;
  assert.deepStrictEqual(wells.map(well => well.type), ['black', 'white']);
  assert(wells.every(well => well.radius === 60), `mobile well default radius should be 60px: ${JSON.stringify(wells)}`);
  assert.strictEqual(wells[1].x, wells[0].x, 'mobile palette placement did not share touch snapping');
  assert.strictEqual(paletteState.snap, null, 'palette commit left snap latches behind');
  assert.strictEqual(paletteState.guide, null, 'palette commit left guide state behind');

  const blackDeleteReady = await dragExistingWellToToken(page, wells[0], 'black', 33);
  assert.deepStrictEqual(blackDeleteReady, {
    option: true,
    target: true,
    trashVisible: true,
    label: 'Delete held black hole',
    otherUnchanged: true,
    armedAwayFromButton: true,
    cleared: true
  }, 'black-hole button did not become an accessible trash target');
  const afterBlackDelete = await page.evaluate(() => window.particleInstance.gravityWells.map(well => well.type));
  assert.deepStrictEqual(afterBlackDelete, ['white'], 'dropping a black hole on its icon should delete it');

  const whiteDeleteReady = await dragExistingWellToToken(page, wells[1], 'white', 34);
  assert.deepStrictEqual(whiteDeleteReady, {
    option: true,
    target: true,
    trashVisible: true,
    label: 'Delete held white hole',
    otherUnchanged: true,
    armedAwayFromButton: true,
    cleared: true
  }, 'white-hole button did not become an accessible trash target');
  const afterWhiteDelete = await page.evaluate(() => window.particleInstance.gravityWells.map(well => well.type));
  assert.deepStrictEqual(afterWhiteDelete, [], 'dropping a white hole on its icon should delete it');

  const countBefore = await page.evaluate(() => window.particleInstance.numParticles);
  await tapControl(page, '[data-mobile-count="increase"]', 41);
  const countAfter = await page.evaluate(() => window.particleInstance.numParticles);
  assert.strictEqual(countAfter, Math.min(20000, countBefore + Math.max(16, Math.round(countBefore * 0.25))));
  const readout = await page.textContent('[data-mobile-particle-count]');
  assert.strictEqual(Number(readout), countAfter);

  await holdControl(page, '[data-mobile-count="increase"]', 42, 850);
  const repeatedCount = await page.evaluate(() => window.particleInstance.numParticles);
  assert(repeatedCount > countAfter + Math.max(16, Math.round(countAfter * 0.25)), 'held count control did not repeat');
  await page.waitForTimeout(250);
  assert.strictEqual(await page.evaluate(() => window.particleInstance.numParticles), repeatedCount, 'count repeated after release');

  await page.evaluate(() => window.particleInstance.setParticleCount(20));
  await holdControl(page, '[data-mobile-count="decrease"]', 43, 850);
  const minimumCount = await page.evaluate(() => window.particleInstance.numParticles);
  assert.strictEqual(minimumCount, 16, 'mobile count control did not preserve its minimum');
  assert.strictEqual(Number(await page.textContent('[data-mobile-particle-count]')), 16);
  assert.strictEqual(await page.isDisabled('[data-mobile-count="decrease"]'), true, 'decrease should disable at 16');

  await page.evaluate(() => window.particleInstance.setParticleCount(19990));
  await holdControl(page, '[data-mobile-count="increase"]', 45, 850);
  assert.strictEqual(await page.evaluate(() => window.particleInstance.numParticles), 20000, 'mobile count control exceeded its maximum');
  assert.strictEqual(await page.isDisabled('[data-mobile-count="increase"]'), true, 'increase should disable at 20,000');

  const repeatStops = {};
  for (const [reason, pointerId] of [['pointercancel', 46], ['blur', 47], ['hidden', 48]]) {
    await page.evaluate(() => window.particleInstance.setParticleCount(100));
    const point = await startControlPointer(page, '[data-mobile-count="increase"]', pointerId);
    await page.waitForTimeout(610);
    if (reason === 'pointercancel') {
      await finishControlPointer(page, '[data-mobile-count="increase"]', 'pointercancel', pointerId, point);
    } else if (reason === 'blur') {
      await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    } else {
      await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, value: true });
        document.dispatchEvent(new Event('visibilitychange'));
        delete document.hidden;
      });
    }
    repeatStops[reason] = await page.evaluate(() => window.particleInstance.numParticles);
    await page.waitForTimeout(300);
    assert.strictEqual(await page.evaluate(() => window.particleInstance.numParticles), repeatStops[reason],
      `particle repeat continued after ${reason}`);
  }

  const countTrigger = '[data-mobile-particle-count-trigger]';
  await tapControl(page, countTrigger, 50);
  await page.waitForTimeout(100);
  assert.strictEqual(await page.isVisible('[data-mobile-particle-count-dialog][open]'), false,
    'short count tap should not open the dialog');

  const movedPoint = await startControlPointer(page, countTrigger, 51);
  await finishControlPointer(page, countTrigger, 'pointermove', 51, movedPoint, { x: 13, y: 0 });
  await page.waitForTimeout(575);
  await finishControlPointer(page, countTrigger, 'pointerup', 51, movedPoint, { x: 13, y: 0 });
  assert.strictEqual(await page.isVisible('[data-mobile-particle-count-dialog][open]'), false,
    'movement beyond 12px should cancel the count hold');

  const delayedTimerHoldOpened = await page.evaluate(() => {
    const trigger = document.querySelector('[data-mobile-particle-count-trigger]');
    const rect = trigger.getBoundingClientRect();
    const point = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    const init = {
      bubbles: true,
      cancelable: true,
      pointerId: 59,
      pointerType: 'touch',
      isPrimary: true
    };
    trigger.dispatchEvent(new PointerEvent('pointerdown', {
      ...init,
      buttons: 1,
      clientX: point.x,
      clientY: point.y
    }));
    const deadline = performance.now() + 575;
    while (performance.now() < deadline) {}
    trigger.dispatchEvent(new PointerEvent('pointerup', {
      ...init,
      buttons: 0,
      clientX: point.x,
      clientY: point.y
    }));
    return document.querySelector('[data-mobile-particle-count-dialog]').open;
  });
  assert.strictEqual(delayedTimerHoldOpened, true,
    'elapsed hold time should survive a delayed timer callback');
  await page.click('[data-mobile-particle-count-close]');

  const triggerBounds = await page.locator(countTrigger).boundingBox();
  await page.mouse.move(triggerBounds.x + triggerBounds.width / 2, triggerBounds.y + triggerBounds.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(575);
  await page.mouse.up();
  await page.waitForFunction(() => document.querySelector('[data-mobile-particle-count-dialog]')?.open);
  assert.strictEqual(await page.isVisible('[data-mobile-particle-count-dialog][open]'), true,
    'native pointer click compatibility should not close a completed hold');
  await page.click('[data-mobile-particle-count-close]');

  const holdCancellationCases = [
    ['pointercancel', 52],
    ['lostpointercapture', 53],
    ['blur', 54],
    ['hidden', 55]
  ];
  for (const [reason, pointerId] of holdCancellationCases) {
    const point = await startControlPointer(page, countTrigger, pointerId);
    if (reason === 'pointercancel') {
      await finishControlPointer(page, countTrigger, 'pointercancel', pointerId, point);
    } else if (reason === 'lostpointercapture') {
      await finishControlPointer(page, countTrigger, 'lostpointercapture', pointerId, point);
    } else if (reason === 'blur') {
      await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    } else {
      await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, value: true });
        document.dispatchEvent(new Event('visibilitychange'));
        delete document.hidden;
      });
    }
    await page.waitForTimeout(575);
    await finishControlPointer(page, countTrigger, 'pointerup', pointerId, point);
    assert.strictEqual(await page.isVisible('[data-mobile-particle-count-dialog][open]'), false,
      `${reason} should cancel a pending count hold`);
  }

  await openCountDialogWithHold(page, 56);
  assert.strictEqual(await page.locator('[data-mobile-particle-count-dialog]').count(), 1,
    'a completed hold should open exactly one dialog');
  const inputContract = await page.evaluate(() => {
    const dialog = document.querySelector('[data-mobile-particle-count-dialog]');
    const input = dialog.querySelector('[data-mobile-particle-count-input]');
    const error = dialog.querySelector('[data-mobile-particle-count-error]');
    const close = dialog.querySelector('[data-mobile-particle-count-close]');
    const submit = dialog.querySelector('[data-mobile-particle-count-submit]');
    const form = dialog.querySelector('form');
    const closeRect = close.getBoundingClientRect();
    const inputRect = input.getBoundingClientRect();
    const submitRect = submit.getBoundingClientRect();
    const formRect = form.getBoundingClientRect();
    return {
      inputMode: input.getAttribute('inputmode'),
      pattern: input.getAttribute('pattern'),
      enterKeyHint: input.getAttribute('enterkeyhint'),
      autocomplete: input.getAttribute('autocomplete'),
      spellcheck: input.getAttribute('spellcheck'),
      inputType: input.type,
      errorRole: error.getAttribute('role'),
      focused: document.activeElement === input,
      closeLabel: close.getAttribute('aria-label'),
      closeText: close.textContent,
      closeTarget: { width: closeRect.width, height: closeRect.height },
      closeAtTopRight: closeRect.top - formRect.top <= 20 && formRect.right - closeRect.right <= 20,
      cancelButtons: dialog.querySelectorAll('[data-mobile-particle-count-cancel]').length,
      inlineEntry: Math.abs(inputRect.top - submitRect.top) < 1 &&
        Math.abs(inputRect.bottom - submitRect.bottom) < 1,
      inputHeight: inputRect.height,
      submitTarget: { width: submitRect.width, height: submitRect.height }
    };
  });
  assert.deepStrictEqual(inputContract, {
    inputMode: 'numeric',
    pattern: '[0-9]*',
    enterKeyHint: 'done',
    autocomplete: 'off',
    spellcheck: 'false',
    inputType: 'text',
    errorRole: 'alert',
    focused: true,
    closeLabel: 'Close particle count dialog',
    closeText: '\u00d7',
    closeTarget: { width: 44, height: 44 },
    closeAtTopRight: true,
    cancelButtons: 0,
    inlineEntry: true,
    inputHeight: 44,
    submitTarget: { width: 56, height: 44 }
  });
  if (screenshotDir) {
    fs.mkdirSync(screenshotDir, { recursive: true });
    await page.screenshot({ path: path.join(screenshotDir, 'mobile-count-dialog.png') });
  }

  const invalidInputs = ['', '   ', 'abc', '1e3', '12.5', '-20', '+20', '1 20', '15', '20001'];
  const countBeforeInvalid = await page.evaluate(() => window.particleInstance.numParticles);
  for (const value of invalidInputs) {
    const result = await submitCountDialog(page, value);
    assert.strictEqual(result.open, true, `invalid input ${JSON.stringify(value)} closed the dialog`);
    assert(result.error.length > 0, `invalid input ${JSON.stringify(value)} did not show an error`);
    assert.strictEqual(result.invalid, 'true');
    assert.strictEqual(result.focused, true, `invalid input ${JSON.stringify(value)} did not retain input focus`);
    assert.strictEqual(await page.evaluate(() => window.particleInstance.numParticles), countBeforeInvalid);
  }
  if (screenshotDir) {
    await page.screenshot({ path: path.join(screenshotDir, 'mobile-count-dialog-error.png') });
  }
  const invalidDialogLayout = await page.evaluate(() => {
    const dialog = document.querySelector('[data-mobile-particle-count-dialog]');
    const form = dialog.querySelector('form');
    const title = dialog.querySelector('h2');
    const entry = dialog.querySelector('.mobile-particle-count-entry');
    const toRect = element => {
      const rect = element.getBoundingClientRect();
      return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
    };
    return {
      viewport: { width: window.innerWidth, height: window.innerHeight },
      scroll: { x: window.scrollX, y: window.scrollY },
      position: getComputedStyle(dialog).position,
      dialog: toRect(dialog),
      form: toRect(form),
      title: toRect(title),
      entry: toRect(entry)
    };
  });
  assert(invalidDialogLayout.dialog.top >= 0 &&
    invalidDialogLayout.dialog.bottom <= invalidDialogLayout.viewport.height,
    `invalid dialog escaped the phone viewport: ${JSON.stringify(invalidDialogLayout)}`);

  await page.evaluate(() => {
    window.__mobileCountEvents = 0;
    window.addEventListener('particle-count-change', () => { window.__mobileCountEvents++; });
  });
  const validResult = await submitCountDialog(page, ' 256 ');
  assert.strictEqual(validResult.open, false);
  await page.waitForFunction(() =>
    document.activeElement === document.querySelector('[data-mobile-particle-count-trigger]'));
  const validCountState = await page.evaluate(() => ({
    count: window.particleInstance.numParticles,
    readout: Number(document.querySelector('[data-mobile-particle-count]').textContent),
    events: window.__mobileCountEvents,
    focusedTrigger: document.activeElement === document.querySelector('[data-mobile-particle-count-trigger]'),
    triggerLabel: document.querySelector('[data-mobile-particle-count-trigger]').getAttribute('aria-label')
  }));
  assert.deepStrictEqual(validCountState, {
    count: 256,
    readout: 256,
    events: 1,
    focusedTrigger: true,
    triggerLabel: 'Set exact particle count, currently 256'
  });

  await page.focus(countTrigger);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('[data-mobile-particle-count-dialog]')?.open);
  await page.evaluate(() => { window.__mobileCountEvents = 0; });
  const unchangedResult = await submitCountDialog(page, '256');
  assert.strictEqual(unchangedResult.open, false);
  assert.strictEqual(await page.evaluate(() => window.__mobileCountEvents), 0,
    'submitting the current count should not dispatch a change event');

  await page.focus(countTrigger);
  await page.keyboard.press('Enter');
  await page.fill('[data-mobile-particle-count-input]', '257');
  await page.evaluate(() => { window.__mobileCountEvents = 0; });
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !document.querySelector('[data-mobile-particle-count-dialog]')?.open);
  assert.deepStrictEqual(await page.evaluate(() => ({
    count: window.particleInstance.numParticles,
    events: window.__mobileCountEvents,
    focusedTrigger: document.activeElement === document.querySelector('[data-mobile-particle-count-trigger]')
  })), { count: 257, events: 1, focusedTrigger: true },
    'Enter should submit the inline exact-count form and restore focus');

  await page.focus(countTrigger);
  await page.keyboard.press('Enter');
  const maximumResult = await submitCountDialog(page, ' 20000 ');
  assert.strictEqual(maximumResult.open, false, 'the exact-count dialog should accept 20,000');
  assert.strictEqual(await page.evaluate(() => window.particleInstance.numParticles), 20000);
  assert.strictEqual(await page.isDisabled('[data-mobile-count="increase"]'), true,
    'the increase control should disable after entering 20,000 exactly');
  await page.evaluate(() => window.particleInstance.setParticleCount(256));

  await page.focus(countTrigger);
  await page.keyboard.press('Space');
  await page.waitForFunction(() => document.querySelector('[data-mobile-particle-count-dialog]')?.open);
  await page.fill('[data-mobile-particle-count-input]', '333');
  await page.click('[data-mobile-particle-count-close]');
  assert.strictEqual(await page.evaluate(() => window.particleInstance.numParticles), 256,
    'the close button should leave particle count unchanged');
  assert.strictEqual(await page.evaluate(() =>
    document.activeElement === document.querySelector('[data-mobile-particle-count-trigger]')), true,
    'the close button should restore focus to the count trigger');

  await page.focus(countTrigger);
  await page.keyboard.press('Enter');
  await page.fill('[data-mobile-particle-count-input]', '444');
  await page.keyboard.press('Escape');
  assert.strictEqual(await page.isVisible('[data-mobile-particle-count-dialog][open]'), false);
  assert.strictEqual(await page.evaluate(() => window.particleInstance.numParticles), 256,
    'Escape should leave particle count unchanged');

  await page.focus(countTrigger);
  await page.keyboard.press('Enter');
  await page.fill('[data-mobile-particle-count-input]', '555');
  await page.evaluate(() => {
    const dialog = document.querySelector('[data-mobile-particle-count-dialog]');
    const rect = dialog.getBoundingClientRect();
    dialog.dispatchEvent(new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      clientX: Math.max(0, rect.left - 4),
      clientY: Math.max(0, rect.top - 4)
    }));
  });
  assert.strictEqual(await page.isVisible('[data-mobile-particle-count-dialog][open]'), false);
  assert.strictEqual(await page.evaluate(() => window.particleInstance.numParticles), 256,
    'backdrop dismissal should leave particle count unchanged');

  await page.keyboard.press('c');
  await page.waitForFunction(
    () => window.particleSettingsUi && !document.querySelector('.particle-controls-body')?.hidden,
    null,
    { timeout: 30000 }
  );
  const mobilePaneAdaptive = await page.evaluate(() => {
    const container = document.getElementById('tp-container');
    const label = Array.from(container.querySelectorAll('*')).find(element =>
      element.children.length === 0 && element.textContent.trim() === 'Adaptive Line Detail');
    const paneRect = container.getBoundingClientRect();
    const labelStyle = label ? getComputedStyle(label) : null;
    return {
      runtime: window.particleInstance.options.adaptiveLineDetail,
      pane: window.particleSettingsUi.params.adaptiveLineDetail,
      hasLabel: Boolean(label),
      paneTop: paneRect.top,
      paneLeft: paneRect.left,
      fontFamily: labelStyle?.fontFamily,
      fontSize: labelStyle ? parseFloat(labelStyle.fontSize) : 0
    };
  });
  assert.strictEqual(mobilePaneAdaptive.runtime, false);
  assert.strictEqual(mobilePaneAdaptive.pane, false);
  assert.strictEqual(mobilePaneAdaptive.hasLabel, true);
	assert.strictEqual(mobilePaneAdaptive.paneTop, 12, 'the settings panel should be at the top-left');
	assert.strictEqual(mobilePaneAdaptive.paneLeft, 12, 'the settings panel should be at the top-left');
	assert(!mobilePaneAdaptive.fontFamily.includes('Fira Code') && mobilePaneAdaptive.fontSize >= 12,
	  `the settings panel should use the larger readable UI font: ${JSON.stringify(mobilePaneAdaptive)}`);
  if (screenshotDir) {
    await page.screenshot({ path: path.join(screenshotDir, 'mobile-adaptive-line-detail.png') });
  }
  await page.keyboard.press('c');

  await page.focus(countTrigger);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('[data-mobile-particle-count-dialog]')?.open);
  const recreatedFromOpenDialog = await page.evaluate(() => {
    window.destroyParticleExperience();
    const pn = window.createParticleExperience();
    return {
      roots: document.querySelectorAll('[data-mobile-particle-controls]').length,
      dialogs: document.querySelectorAll('[data-mobile-particle-count-dialog]').length,
      closeButtons: document.querySelectorAll('[data-mobile-particle-count-close]').length,
      count: pn.numParticles,
      openDialogs: document.querySelectorAll('[data-mobile-particle-count-dialog][open]').length
    };
  });
  assert.deepStrictEqual(recreatedFromOpenDialog, {
    roots: 1,
    dialogs: 1,
    closeButtons: 1,
    count: recreatedFromOpenDialog.count,
    openDialogs: 0
  });

  await startControlPointer(page, countTrigger, 57);
  await page.waitForTimeout(100);

  const recreated = await page.evaluate(() => {
    window.destroyParticleExperience();
    const pn = window.createParticleExperience();
    return {
      roots: document.querySelectorAll('[data-mobile-particle-controls]').length,
      dialogs: document.querySelectorAll('[data-mobile-particle-count-dialog]').length,
      closeButtons: document.querySelectorAll('[data-mobile-particle-count-close]').length,
      count: pn.numParticles,
      readout: Number(document.querySelector('[data-mobile-particle-count]').textContent),
      dialogOpen: document.querySelector('[data-mobile-particle-count-dialog]').open
    };
  });
  await page.waitForTimeout(575);
  assert.deepStrictEqual(recreated, {
    roots: 1,
    dialogs: 1,
    closeButtons: 1,
    count: recreated.count,
    readout: recreated.count,
    dialogOpen: false
  });
  assert.strictEqual(await page.locator('[data-mobile-particle-count-dialog][open]').count(), 0,
    'destroy should cancel a pending count hold');

  await startControlPointer(page, '[data-mobile-count="increase"]', 58);
  await page.waitForTimeout(100);
  const destroyedRepeat = await page.evaluate(() => {
    window.destroyParticleExperience();
    const pn = window.createParticleExperience();
    return pn.numParticles;
  });
  await page.waitForTimeout(700);
  assert.strictEqual(await page.evaluate(() => window.particleInstance.numParticles), destroyedRepeat,
    'destroy should stop pending count repeat timers');

  return {
    layout,
    adaptiveDefaults,
    fractionalPaletteWells,
    wells,
    deleted: { blackDeleteReady, afterBlackDelete, whiteDeleteReady, afterWhiteDelete },
    countBefore,
    countAfter,
    readout,
    repeatedCount,
    minimumCount,
    repeatStops,
    touchActiveOpacity,
    touchIdleOpacity,
    inputContract,
    invalidDialogLayout,
    validCountState,
    mobilePaneAdaptive,
    recreated
  };
}

async function runDesktop(browser, options, browserErrors) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('console', message => {
    if (message.type() === 'error') browserErrors.push({ surface: 'desktop', text: message.text() });
  });
  page.on('pageerror', error => browserErrors.push({ surface: 'desktop', text: String(error) }));
  await load(page, options.url);
  const desktopLayout = await page.evaluate(() => {
    const root = document.querySelector('[data-mobile-particle-controls]');
    const rect = root?.getBoundingClientRect();
    const controls = root ? Array.from(root.querySelectorAll('button')).map(button => {
      const buttonRect = button.getBoundingClientRect();
      return { width: buttonRect.width, height: buttonRect.height };
    }) : [];
    return {
      hidden: !root || getComputedStyle(root).display === 'none',
      rect: rect ? { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom } : null,
      controls
    };
  });
  assert.strictEqual(desktopLayout.hidden, false, 'quick controls should be visible on desktop');
  assert(desktopLayout.rect.left >= 0 && desktopLayout.rect.top >= 0 && desktopLayout.rect.right <= 1280 &&
    desktopLayout.rect.bottom <= 720, `desktop toolbar escaped the viewport: ${JSON.stringify(desktopLayout)}`);
  assert(Math.abs(1280 - desktopLayout.rect.right - 12) < 1,
    `desktop toolbar should be top-right: ${JSON.stringify(desktopLayout.rect)}`);
  assert(desktopLayout.controls.length === 6 && desktopLayout.controls.every(control =>
    control.width >= 44 && control.height >= 44), 'desktop toolbar should retain six 44px targets');

  const desktopHelpButton = page.locator('[data-mobile-hotkey-help]');
  await desktopHelpButton.hover();
  await page.waitForSelector('#hotkey-guide.is-visible');
  const desktopHelp = await page.evaluate(() => {
    const button = document.querySelector('[data-mobile-hotkey-help]').getBoundingClientRect();
    const guide = document.getElementById('hotkey-guide').getBoundingClientRect();
    return { below: guide.top >= button.bottom, text: document.getElementById('hotkey-guide').textContent };
  });
  assert.strictEqual(desktopHelp.below, true, 'desktop shortcut guide should open below the help button');
  assert.match(desktopHelp.text, /H = Show Help/);
  await page.mouse.move(600, 400);
  await page.waitForTimeout(220);
  assert.strictEqual(await page.locator('#hotkey-guide').count(), 0, 'shortcut guide should fade after pointer leave');
  await desktopHelpButton.focus();
  await page.waitForSelector('#hotkey-guide.is-visible');
  await page.evaluate(() => document.querySelector('[data-mobile-hotkey-help]').blur());
  await page.waitForTimeout(220);
  assert.strictEqual(await page.locator('#hotkey-guide').count(), 0, 'shortcut guide should fade after keyboard blur');

  await page.waitForTimeout(2400);
  await page.mouse.move(40, 400);
  await page.waitForTimeout(700);
  assert.strictEqual(await page.locator('[data-mobile-particle-controls]').evaluate(root => root.classList.contains('is-active')), true,
    'desktop pointer activity should reset the 3s deadline');
  const desktopActiveOpacity = await page.locator('[data-mobile-particle-controls]').evaluate(root =>
    Number(getComputedStyle(root).opacity));
  assert(desktopActiveOpacity >= 0.70 && desktopActiveOpacity <= 0.74,
    `desktop fine-pointer activity should use restrained opacity, got ${desktopActiveOpacity}`);
  if (options.screenshotDir) {
    fs.mkdirSync(options.screenshotDir, { recursive: true });
    await page.screenshot({ path: path.join(options.screenshotDir, 'desktop-toolbar-refined.png') });
  }
  await page.waitForTimeout(2400);
  assert.strictEqual(await page.locator('[data-mobile-particle-controls]').evaluate(root => root.classList.contains('is-active')), false,
    'desktop toolbar should begin fading after the reset deadline');
  await page.waitForTimeout(950);
  const desktopIdleOpacity = await page.locator('[data-mobile-particle-controls]').evaluate(root => Number(getComputedStyle(root).opacity));
  assert(desktopIdleOpacity >= 0.08 && desktopIdleOpacity <= 0.12,
    `desktop toolbar should fade near 0.1 opacity, got ${desktopIdleOpacity}`);
  await page.keyboard.press('ArrowDown');
  assert.strictEqual(await page.locator('[data-mobile-particle-controls]').evaluate(root => root.classList.contains('is-active')), true,
    'desktop key activity should reveal the toolbar');

  await page.click('[data-mobile-particle-count-trigger]');
  await page.waitForFunction(() => document.querySelector('[data-mobile-particle-count-dialog]')?.open);
  assert.strictEqual(await page.isVisible('[data-mobile-particle-count-dialog][open]'), true,
    'desktop count click should open the exact-count dialog immediately');
  const desktopDialogLayout = await page.evaluate(() => {
    const dialog = document.querySelector('[data-mobile-particle-count-dialog]');
    const input = dialog.querySelector('[data-mobile-particle-count-input]').getBoundingClientRect();
    const submit = dialog.querySelector('[data-mobile-particle-count-submit]').getBoundingClientRect();
    const close = dialog.querySelector('[data-mobile-particle-count-close]').getBoundingClientRect();
    return {
      cancelButtons: dialog.querySelectorAll('[data-mobile-particle-count-cancel]').length,
      inlineEntry: Math.abs(input.top - submit.top) < 1 && Math.abs(input.bottom - submit.bottom) < 1,
      closeTarget: { width: close.width, height: close.height }
    };
  });
  assert.deepStrictEqual(desktopDialogLayout, {
    cancelButtons: 0,
    inlineEntry: true,
    closeTarget: { width: 44, height: 44 }
  });
  if (options.screenshotDir) {
    await page.screenshot({ path: path.join(options.screenshotDir, 'desktop-count-dialog-refined.png') });
  }
  await page.waitForTimeout(3100);
  assert.strictEqual(await page.locator('[data-mobile-particle-controls]').evaluate(root => root.classList.contains('is-active')), true,
    'an open dialog should keep the toolbar visible beyond the activity deadline');
  await page.click('[data-mobile-particle-count-close]');
  assert.strictEqual(await page.evaluate(() =>
    document.activeElement === document.querySelector('[data-mobile-particle-count-trigger]')), true,
    'desktop close button should restore focus to the count trigger');

  await page.evaluate(() => window.particleInstance.clearGravityWells());
  const blackToken = await page.locator('[data-hole-type="black"]').boundingBox();
  await page.mouse.move(blackToken.x + blackToken.width / 2, blackToken.y + blackToken.height / 2);
  await page.mouse.down();
  await page.mouse.move(649, 100, { steps: 4 });
  await page.mouse.up();
  const mousePlacedWells = await page.evaluate(() => window.particleInstance.gravityWells.map(well => ({
    type: well.type, x: well.x, y: well.y, radius: well.radius
  })));
  assert.strictEqual(mousePlacedWells.length, 1, 'desktop mouse palette drag should place a well');
  assert.strictEqual(mousePlacedWells[0].type, 'black');
  assert.strictEqual(mousePlacedWells[0].x, 649, 'desktop palette drag should retain the 8px mouse snap threshold');
  assert.strictEqual(mousePlacedWells[0].radius, 150,
    'desktop palette drag should retain the configured desktop well radius');

  await page.evaluate(() => document.activeElement?.blur());
  await page.mouse.move(mousePlacedWells[0].x, mousePlacedWells[0].y);
  await page.mouse.down();
  await page.waitForTimeout(3150);
  const stationaryWellDrag = await page.evaluate(() => ({
    dragging: !!window.particleInstance._gravityWellDrag,
    active: document.querySelector('[data-mobile-particle-controls]').classList.contains('is-active')
  }));
  await page.mouse.up();
  await page.waitForTimeout(3150);
  const stationaryWellRelease = await page.evaluate(() => ({
    dragging: !!window.particleInstance._gravityWellDrag,
    active: document.querySelector('[data-mobile-particle-controls]').classList.contains('is-active')
  }));
  await page.waitForTimeout(950);
  stationaryWellRelease.opacity = await page.locator('[data-mobile-particle-controls]').evaluate(root =>
    Number(getComputedStyle(root).opacity));
  assert(stationaryWellDrag.dragging && stationaryWellDrag.active,
    `stationary desktop well drag should keep the toolbar visible: ${JSON.stringify(stationaryWellDrag)}`);
  assert.strictEqual(stationaryWellRelease.dragging, false,
    'stationary desktop well drag should finish on real mouse release');
  assert.strictEqual(stationaryWellRelease.active, false,
    'toolbar expiry should re-check busy state and fade after a stationary well release');
  assert(stationaryWellRelease.opacity >= 0.08 && stationaryWellRelease.opacity <= 0.12,
    `toolbar should settle near idle opacity after stationary well release, got ${stationaryWellRelease.opacity}`);

  await page.evaluate(() => window.particleInstance.setParticleCount(100));
  const plus = page.locator('[data-mobile-count="increase"]');
  await plus.click();
  const mouseClickCount = await page.evaluate(() => window.particleInstance.numParticles);
  assert.strictEqual(mouseClickCount, 125, 'desktop mouse click should step the particle count');
  const plusBox = await plus.boundingBox();
  await page.evaluate(() => window.particleInstance.setParticleCount(16));
  await page.mouse.move(plusBox.x + plusBox.width / 2, plusBox.y + plusBox.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(3100);
  const mouseRepeatState = await page.evaluate(() => ({
    count: window.particleInstance.numParticles,
    active: document.querySelector('[data-mobile-particle-controls]').classList.contains('is-active'),
    repeating: document.querySelector('[data-mobile-particle-controls]').classList.contains('is-repeating')
  }));
  await page.mouse.up();
  assert(mouseRepeatState.count > 32 && mouseRepeatState.active && mouseRepeatState.repeating,
    `desktop mouse hold should repeat and keep the toolbar visible: ${JSON.stringify(mouseRepeatState)}`);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  const reducedMotionTransition = await page.locator('[data-mobile-particle-controls]').evaluate(root =>
    getComputedStyle(root).transitionDuration);
  assert(reducedMotionTransition.split(',').every(duration => duration.trim() === '0s'),
    `reduced motion should remove toolbar transitions, got ${reducedMotionTransition}`);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const adaptiveDefaults = await page.evaluate(() => {
    const createRuntime = options => window.ParticleNetworkConfig.createRuntimeConfig(options, () => 1, () => 1);
    return {
      desktopDefault: createRuntime({}).adaptiveLineDetail,
      desktopExplicitFalse: createRuntime({ adaptiveLineDetail: false }).adaptiveLineDetail,
      desktopExplicitTrue: createRuntime({ adaptiveLineDetail: true }).adaptiveLineDetail,
      liveValue: window.particleInstance.options.adaptiveLineDetail
    };
  });
  assert.deepStrictEqual(adaptiveDefaults, {
    desktopDefault: false,
    desktopExplicitFalse: false,
    desktopExplicitTrue: true,
    liveValue: false
  });
  const distantWellVelocity = await page.evaluate(() => {
    const pn = window.particleInstance;
    pn.options.velocity = 0;
    pn.options.gravityWellSpin = 0;
    pn.setParticleCount(1);
    pn.clearGravityWells();
    pn.addGravityWell('black', 400, 360, 60);
    pn.posX[0] = 550;
    pn.posY[0] = 360;
    pn.velX[0] = 0;
    pn.velY[0] = 0;
    pn._updateSoA();
    return pn.velX[0];
  });
  assert(distantWellVelocity < 0, 'desktop gravity wells should retain their existing unbounded falloff');
  const unconstrainedOrbit = await page.evaluate(() => {
    const pn = window.particleInstance;
    pn.options.interactive = false;
    pn.options.velocity = 0;
    pn.options.curvedDrift = false;
    pn.options.boundaryMode = 'none';
    pn.options.gravityWellSpin = 0;
    pn.attractionForce = null;
    pn.repulsionForce = null;
    pn.clearGravityWells();
    pn.addGravityWell('black', 400, 360, 60);
    pn.posX[0] = 519;
    pn.posY[0] = 360;
    pn.velX[0] = 20;
    pn.velY[0] = 3;
    pn.sizeA[0] = 1;
    pn._updateSoA();
    const dx = pn.posX[0] - 400;
    const dy = pn.posY[0] - 360;
    const distance = Math.hypot(dx, dy);
    return {
      distance,
      radialVelocity: (pn.velX[0] * dx + pn.velY[0] * dy) / distance
    };
  });
  assert(unconstrainedOrbit.distance > 120 && unconstrainedOrbit.radialVelocity > 0,
    `desktop black-hole orbit should remain unconstrained: ${JSON.stringify(unconstrainedOrbit)}`);
  const recreateActivity = await page.evaluate(() => {
    window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 91, pointerType: 'mouse', isPrimary: true }));
    window.destroyParticleExperience();
    window.createParticleExperience();
    return document.querySelectorAll('[data-mobile-particle-controls]').length;
  });
  await page.waitForTimeout(700);
  const recreatedActive = await page.locator('[data-mobile-particle-controls]').evaluate(root => root.classList.contains('is-active'));
  assert.strictEqual(recreateActivity, 1, 'destroy/recreate should leave one desktop toolbar');
  assert.strictEqual(recreatedActive, true, 'stale activity cleanup should not fade the recreated toolbar early');
  await context.close();
  return { desktopLayout, desktopActiveOpacity, desktopIdleOpacity, desktopDialogLayout,
    adaptiveDefaults, mousePlacedWells, mouseClickCount,
    stationaryWellDrag, stationaryWellRelease, mouseRepeatState, reducedMotionTransition, recreateActivity, recreatedActive,
    distantWellVelocity, unconstrainedOrbit };
}

async function runLandscape(browser, options, browserErrors) {
  const context = await browser.newContext({
    viewport: { width: 844, height: 390 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true
  });
  const page = await context.newPage();
  page.on('console', message => {
    if (message.type() === 'error') browserErrors.push({ surface: 'landscape', text: message.text() });
  });
  page.on('pageerror', error => browserErrors.push({ surface: 'landscape', text: String(error) }));
  await load(page, options.url);
  await page.waitForSelector('[data-mobile-particle-controls]');
  await page.waitForTimeout(3950);
  const layout = await page.evaluate(() => {
    const root = document.querySelector('[data-mobile-particle-controls]');
    const rect = root.getBoundingClientRect();
    const controls = Array.from(root.querySelectorAll('button')).map(button => {
      const buttonRect = button.getBoundingClientRect();
      return { width: buttonRect.width, height: buttonRect.height, top: buttonRect.top };
    });
    return {
      display: getComputedStyle(root).display,
      flexDirection: getComputedStyle(root).flexDirection,
      opacity: Number(getComputedStyle(root).opacity),
      left: rect.left,
      top: rect.top,
      right: rect.right,
      bottom: rect.bottom,
      width: rect.width,
      height: rect.height,
      controls
    };
  });
  assert.notStrictEqual(layout.display, 'none');
  assert(layout.left >= 0 && layout.top >= 0 && layout.right <= 844 && layout.bottom <= 390);
  assert(Math.abs(844 - layout.right - 12) < 1,
    `landscape toolbar should be top-right: ${JSON.stringify(layout)}`);
  assert(layout.opacity < 0.6);
  assert.strictEqual(layout.flexDirection, 'row');
  assert(layout.width <= 288 && layout.height <= 56, `landscape toolbar is not compact: ${JSON.stringify(layout)}`);
  assert.strictEqual(layout.controls.length, 6, 'landscape toolbar should retain all six controls');
  assert(layout.controls.every(control => control.width >= 44 && control.height >= 44));
  assert(layout.controls.every(control => Math.abs(control.top - layout.controls[0].top) < 1));
  if (options.screenshotDir) {
    fs.mkdirSync(options.screenshotDir, { recursive: true });
    await page.screenshot({ path: path.join(options.screenshotDir, 'mobile-controls-landscape.png') });
  }
  await page.focus('[data-mobile-particle-count-trigger]');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('[data-mobile-particle-count-dialog]')?.open);
  const dialogLayout = await page.evaluate(() => {
    const rect = document.querySelector('[data-mobile-particle-count-dialog]').getBoundingClientRect();
    return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
  });
  assert(dialogLayout.left >= 0 && dialogLayout.top >= 0 && dialogLayout.right <= 844 && dialogLayout.bottom <= 390,
    `landscape dialog escaped its viewport: ${JSON.stringify(dialogLayout)}`);
  if (options.screenshotDir) {
    await page.screenshot({ path: path.join(options.screenshotDir, 'mobile-count-dialog-landscape.png') });
  }
  await page.keyboard.press('Escape');
  await context.close();
  return { ...layout, dialogLayout };
}

async function runNarrow(browser, url, browserErrors) {
  const context = await browser.newContext({
    viewport: { width: 240, height: 480 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true
  });
  const page = await context.newPage();
  page.on('console', message => {
    if (message.type() === 'error') browserErrors.push({ surface: 'narrow', text: message.text() });
  });
  page.on('pageerror', error => browserErrors.push({ surface: 'narrow', text: String(error) }));
  await load(page, url);
  const layout = await page.evaluate(() => {
    const root = document.querySelector('[data-mobile-particle-controls]');
    const rect = root.getBoundingClientRect();
    const controls = Array.from(root.querySelectorAll('button')).map(button => {
      const buttonRect = button.getBoundingClientRect();
      return { width: buttonRect.width, height: buttonRect.height };
    });
    return {
      flexDirection: getComputedStyle(root).flexDirection,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      left: rect.left,
      top: rect.top,
      right: rect.right,
      bottom: rect.bottom,
      controls
    };
  });
  assert.strictEqual(layout.flexDirection, 'column', 'very narrow layout should stack the control groups');
  assert(layout.left >= 0 && layout.top >= 0 && layout.right <= layout.viewportWidth &&
    layout.bottom <= layout.viewportHeight,
    `narrow toolbar escaped its viewport: ${JSON.stringify(layout)}`);
  assert(Math.abs(layout.viewportWidth - layout.right - 12) < 1,
    `narrow toolbar should be top-right: ${JSON.stringify(layout)}`);
  assert(layout.controls.every(control => control.width >= 44 && control.height >= 44));
  await page.focus('[data-mobile-particle-count-trigger]');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('[data-mobile-particle-count-dialog]')?.open);
  const narrowDialogLayout = await page.evaluate(() => {
    const dialog = document.querySelector('[data-mobile-particle-count-dialog]');
    const dialogRect = dialog.getBoundingClientRect();
    const inputRect = dialog.querySelector('[data-mobile-particle-count-input]').getBoundingClientRect();
    const submitRect = dialog.querySelector('[data-mobile-particle-count-submit]').getBoundingClientRect();
    return {
      dialog: { left: dialogRect.left, right: dialogRect.right },
      viewportWidth: window.innerWidth,
      inline: Math.abs(submitRect.top - inputRect.top) < 1 &&
        Math.abs(submitRect.bottom - inputRect.bottom) < 1,
      inputHeight: inputRect.height,
      submit: { width: submitRect.width, height: submitRect.height }
    };
  });
  assert(narrowDialogLayout.dialog.left >= 0 &&
    narrowDialogLayout.dialog.right <= narrowDialogLayout.viewportWidth,
    `narrow dialog escaped its viewport: ${JSON.stringify(narrowDialogLayout)}`);
  assert.strictEqual(narrowDialogLayout.inline, true,
    'very narrow dialog should keep the input and OK controls inline');
  assert(narrowDialogLayout.inputHeight >= 44 && narrowDialogLayout.submit.width >= 44 &&
    narrowDialogLayout.submit.height >= 44, 'narrow dialog controls must retain 44px targets');
  await page.keyboard.press('Escape');
  await context.close();
  return { ...layout, narrowDialogLayout };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const browser = await chromium.launch({ channel: 'msedge', headless: !options.headed });
  const browserErrors = [];
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true
  });
  const page = await context.newPage();
  page.on('console', message => {
    if (message.type() === 'error') browserErrors.push({ surface: 'mobile', text: message.text() });
  });
  page.on('pageerror', error => browserErrors.push({ surface: 'mobile', text: String(error) }));

  try {
    await load(page, options.url);
    const result = {};
    if (options.section === 'all' || options.section === 'gestures') {
      result.gestures = await runGestures(page, options.screenshotDir);
    }
    if (options.section === 'all' || options.section === 'palette') {
      result.palette = await runPalette(page, options.screenshotDir);
    }
    if (options.screenshotDir) {
      fs.mkdirSync(options.screenshotDir, { recursive: true });
      await page.waitForTimeout(1500);
      await page.screenshot({ path: path.join(options.screenshotDir, 'mobile-controls.png') });
    }
    if (options.section === 'all' || options.section === 'palette') {
      result.landscape = await runLandscape(browser, options, browserErrors);
      result.narrow = await runNarrow(browser, options.url, browserErrors);
      result.desktop = await runDesktop(browser, options, browserErrors);
    }
    assert.deepStrictEqual(browserErrors, []);
    console.log(JSON.stringify({ passed: true, ...result, browserErrors }, null, 2));
  } finally {
    await context.close();
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
