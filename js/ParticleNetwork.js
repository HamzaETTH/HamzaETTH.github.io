(function (a) {
  var b =
    ("object" == typeof self && self.self === self && self) || ("object" == typeof global && global.global === global);
  "function" == typeof define && define.amd
    ? define(["exports"], function (c) {
        b.ParticleNetwork = a(b, c);
      })
    : "object" == typeof module && module.exports
    ? (module.exports = a(b, {}))
    : (b.ParticleNetwork = a(b, {}));
})(function (a, b) {
  function hexToRgb(hex) {
    if (window.ColorUtils && window.ColorUtils.hexToRgbArray) {
      return window.ColorUtils.hexToRgbArray(hex);
    }
    var bigint = parseInt(hex.slice(1), 16);
    return [(bigint >> 16) & 255, (bigint >> 8) & 255, bigint & 255];
  }

  function interpolateColor(startColor, endColor, factor) {
    if (window.ColorUtils && window.ColorUtils.interpolateRgb) {
      return window.ColorUtils.interpolateRgb(startColor, endColor, factor);
    }
    var result = [];
    for (var i = 0; i < 3; i++) result[i] = Math.round(startColor[i] + factor * (endColor[i] - startColor[i]));
    return result;
  }

  function rgbToString(rgb) {
    if (window.ColorUtils && window.ColorUtils.rgbArrayToString) {
      return window.ColorUtils.rgbArrayToString(rgb);
    }
    return "rgb(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + ")";
  }

  function hslToHex(hue, saturation, lightness) {
    var rgb = window.ColorUtils && window.ColorUtils.hslToRgb
      ? window.ColorUtils.hslToRgb(hue, saturation, lightness)
      : null;
    if (!rgb) {
      var h = ((hue % 360) + 360) % 360 / 360;
      var s = Math.max(0, Math.min(100, saturation)) / 100;
      var l = Math.max(0, Math.min(100, lightness)) / 100;
      var chroma = (1 - Math.abs(2 * l - 1)) * s;
      var segment = h * 6;
      var x = chroma * (1 - Math.abs(segment % 2 - 1));
      var r = 0, g = 0, blue = 0;
      if (segment < 1) { r = chroma; g = x; }
      else if (segment < 2) { r = x; g = chroma; }
      else if (segment < 3) { g = chroma; blue = x; }
      else if (segment < 4) { g = x; blue = chroma; }
      else if (segment < 5) { r = x; blue = chroma; }
      else { r = chroma; blue = x; }
      var match = l - chroma / 2;
      rgb = {
        r: (r + match) * 255,
        g: (g + match) * 255,
        b: (blue + match) * 255
      };
    }
    var toHex = function(value) {
      return Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0');
    };
    return '#' + toHex(rgb.r) + toHex(rgb.g) + toHex(rgb.b);
  }

  var gravityPointerStorageKey = 'pn_gravity_pointer';
  var mobileGravityWellRadius = 60;
  var mobileGravityWellInfluenceScale = 2;
  var mobileGravityWellViewportRadiusScale = 0.45;
  var mobileGravityWellContainmentTolerance = 0.01;
  var gravityWellPresetContract = typeof window !== 'undefined' ? window.GravityWellPresets : null;
  var presetEnvelopeContract = gravityWellPresetContract && gravityWellPresetContract.particleEnvelopeScale;
  var presetOrbitAssistContract = gravityWellPresetContract && gravityWellPresetContract.orbitAssistRadiusRatio;
  var presetOrbitVisualExtentScale = gravityWellPresetContract &&
    Number.isFinite(gravityWellPresetContract.visualExtentScale)
    ? gravityWellPresetContract.visualExtentScale
    : 1.65;
  var blackHoleSafeOrbitRadiusScale = presetEnvelopeContract &&
    Number.isFinite(presetEnvelopeContract.purePhysics)
    ? presetEnvelopeContract.purePhysics
    : 1.8;
  var blackHoleCoreRepulsionBoost = 4;
  var presetOrbitDesktopRatioMin = presetOrbitAssistContract && presetOrbitAssistContract.desktop &&
    Number.isFinite(presetOrbitAssistContract.desktop.min) ? presetOrbitAssistContract.desktop.min : 1.25;
  var presetOrbitDesktopRatioMax = presetOrbitAssistContract && presetOrbitAssistContract.desktop &&
    Number.isFinite(presetOrbitAssistContract.desktop.max) ? presetOrbitAssistContract.desktop.max : 1.70;
  var presetOrbitTouchRatioMin = presetOrbitAssistContract && presetOrbitAssistContract.touch &&
    Number.isFinite(presetOrbitAssistContract.touch.min) ? presetOrbitAssistContract.touch.min : 1.08;
  var presetOrbitTouchRatioMax = presetOrbitAssistContract && presetOrbitAssistContract.touch &&
    Number.isFinite(presetOrbitAssistContract.touch.max) ? presetOrbitAssistContract.touch.max : 1.20;
  var presetOrbitAnchorSwitchRatio = 1.35;
  var presetOrbitAnchorRescanMask = 15;
  var presetOrbitControlRefreshMask = 7;
  var presetOrbitRadialGain = 0.045;
  var presetOrbitSteeringGain = 0.12;
  var presetOrbitRawFieldShare = 0.25;
  var presetOrbitBlackHaloEscapeBoost = 5;
  var mobileWellAdjustDeadZone = 12;
  var mobileWellStrengthPixelsPerStep = 8;
  var startupHeroDurationMs = 10000;
  var startupGravityWellCycleMs = 10000;
  var gravityWellMouseSnapDistance = 8;
  var gravityWellTouchSnapDistance = 12;
  var gravityWellSnapReleasePadding = 4;
  var gravityWellAlignmentEpsilon = 0.01;
  var gravityWellVirtualPreviewDistance = 40;
  var gravityWellEqualGapAlignmentTolerance = 8;
  var gravityWellEqualGapRegularityTolerance = 8;
  var gravityWellCanvasFractions = [
    { value: 1 / 8, label: '1/8', tier: 'minor' },
    { value: 1 / 4, label: '1/4', tier: 'major' },
    { value: 3 / 8, label: '3/8', tier: 'minor' },
    { value: 1 / 2, label: '1/2', tier: 'center' },
    { value: 5 / 8, label: '5/8', tier: 'minor' },
    { value: 3 / 4, label: '3/4', tier: 'major' },
    { value: 7 / 8, label: '7/8', tier: 'minor' }
  ];
  var gravityWellGuideFractions = [
    { value: 1 / 16, label: '1/16', tier: 'minor' },
    gravityWellCanvasFractions[0],
    { value: 3 / 16, label: '3/16', tier: 'minor' },
    gravityWellCanvasFractions[1],
    { value: 5 / 16, label: '5/16', tier: 'minor' },
    gravityWellCanvasFractions[2],
    { value: 7 / 16, label: '7/16', tier: 'minor' },
    gravityWellCanvasFractions[3],
    { value: 9 / 16, label: '9/16', tier: 'minor' },
    gravityWellCanvasFractions[4],
    { value: 11 / 16, label: '11/16', tier: 'minor' },
    gravityWellCanvasFractions[5],
    { value: 13 / 16, label: '13/16', tier: 'minor' },
    gravityWellCanvasFractions[6],
    { value: 15 / 16, label: '15/16', tier: 'minor' }
  ];

  function effectiveGravityWellType(well) {
    var type = well && well.type === 'white' ? 'white' : 'black';
    var strength = well && Number.isFinite(well.strength) ? well.strength : 0;
    return strength < 0 ? (type === 'white' ? 'black' : 'white') : type;
  }

  function blackHoleRadialProfile(distanceSq, wellRadius) {
    wellRadius = Math.max(1, wellRadius);
    var safeOrbitRadius = wellRadius * blackHoleSafeOrbitRadiusScale;
    var safeOrbitSq = safeOrbitRadius * safeOrbitRadius;
    // Reverse attraction just outside the rendered aura, then strengthen only
    // the inner core so overlapping wells cannot cancel into a center trap.
    var radialProfile = (distanceSq - safeOrbitSq) / (distanceSq + safeOrbitSq);
    var corePenetration = Math.max(0, 1 - distanceSq / (wellRadius * wellRadius));
    return radialProfile * (1 + corePenetration * blackHoleCoreRepulsionBoost);
  }

  function presetOrbitStringHash(value) {
    var hash = 2166136261;
    value = String(value || '');
    for (var i = 0; i < value.length; i++) {
      hash ^= value.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  function presetOrbitHash(index, salt) {
    var hash = ((index + 1) ^ salt) >>> 0;
    hash = Math.imul(hash ^ (hash >>> 16), 2246822507);
    hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
    return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
  }

  function formatGravityWellMagnitude(well) {
    var strength = well && Number.isFinite(well.strength) ? well.strength : 0;
    return Math.abs(strength).toLocaleString(undefined, { maximumFractionDigits: 2 });
  }

  function mobileWellAxisDelta(delta) {
    var magnitude = Math.abs(delta);
    if (magnitude <= mobileWellAdjustDeadZone) return 0;
    return (magnitude - mobileWellAdjustDeadZone) * (delta < 0 ? -1 : 1);
  }

  var glLineColor1Scratch = new Float32Array(4);
  var glLineColor2Scratch = new Float32Array(4);
  var glSegmentColor1Scratch = new Float32Array(4);
  var glSegmentColor2Scratch = new Float32Array(4);
  function hexToRgb01(hex, target, alphaFactor) {
    if (!hex || typeof hex !== 'string') {
      console.warn('hexToRgb01: invalid hex value:', hex, 'using default #00bfff');
      hex = '#00bfff';
    }
    var normalized = hex.slice(1);
    if (normalized.length === 3) {
      normalized = normalized[0] + normalized[0] +
        normalized[1] + normalized[1] +
        normalized[2] + normalized[2];
    }
    var bigint = parseInt(normalized, 16);
    target[0] = ((bigint >> 16) & 255) / 255;
    target[1] = ((bigint >> 8) & 255) / 255;
    target[2] = (bigint & 255) / 255;
    target[3] = alphaFactor;
    return target;
  }

  function hslToRgb01(h, target, alphaFactor) {
    var x = 1 - Math.abs(((h / 60) % 2) - 1);
    var r = 0, g = 0, b = 0;
    if (0 <= h && h < 60) { r = 1; g = x; }
    else if (60 <= h && h < 120) { r = x; g = 1; }
    else if (120 <= h && h < 180) { g = 1; b = x; }
    else if (180 <= h && h < 240) { g = x; b = 1; }
    else if (240 <= h && h < 300) { r = x; b = 1; }
    else { r = 1; b = x; }
    target[0] = r;
    target[1] = g;
    target[2] = b;
    target[3] = alphaFactor;
    return target;
  }

  function copyRgb01WithAlpha(source, target, alphaFactor) {
    target[0] = source[0];
    target[1] = source[1];
    target[2] = source[2];
    target[3] = alphaFactor;
    return target;
  }

  function prepareFrameLineColors(network) {
    var options = network.options;
    var lineColor1 = network._frameLineColor1 || (network._frameLineColor1 = new Float32Array(4));
    var lineColor2 = network._frameLineColor2 || (network._frameLineColor2 = new Float32Array(4));
    var proximityColor = network._frameProximityColor || (network._frameProximityColor = new Float32Array(4));

    if (options.lineColorCycling) {
      hslToRgb01(Number.isFinite(network.lineHue1) ? network.lineHue1 : 0, lineColor1, 1);
      hslToRgb01(Number.isFinite(network.lineHue2) ? network.lineHue2 : 0, lineColor2, 1);
    } else {
      hexToRgb01(options.gradientColor1, lineColor1, 1);
      hexToRgb01(options.gradientColor2, lineColor2, 1);
    }
    hexToRgb01(options.proximityEffectColor || '#ff0000', proximityColor, 1);
  }

  var blackHoleColorScratch = new Float32Array(4);

  function ensureBlackHoleLineTintCapacity(network, count) {
    var current = network._blackHoleLineTintStrength;
    if (current && current.length >= count) return;
    var capacity = 1;
    while (capacity < count) capacity *= 2;
    network._blackHoleLineTintStrength = new Float32Array(capacity);
    network._blackHoleLineTintR = new Float32Array(capacity);
    network._blackHoleLineTintG = new Float32Array(capacity);
    network._blackHoleLineTintB = new Float32Array(capacity);
  }

  function prepareBlackHoleLineTints(network, particles, count) {
    network._blackHoleLineTintActive = false;
    if (network.options.blackHoleLineColor !== true || network.options.gravityWellsEnabled === false) return;

    var wells = network._frameGravityWells || [];
    var hasBlackHole = false;
    for (var wi = 0; wi < wells.length; wi++) {
      if (wells[wi].type === 'black') { hasBlackHole = true; break; }
    }
    if (!hasBlackHole || count <= 0) return;

    ensureBlackHoleLineTintCapacity(network, count);
    var strengths = network._blackHoleLineTintStrength;
    var tintR = network._blackHoleLineTintR;
    var tintG = network._blackHoleLineTintG;
    var tintB = network._blackHoleLineTintB;
    strengths.fill(0, 0, count);

    for (wi = 0; wi < wells.length; wi++) {
      var well = wells[wi];
      if (well.type !== 'black') continue;
      var radius = Math.max(1, Number.isFinite(well.radius) ? well.radius : 150);
      var influenceRadius = radius * 1.5;
      var influenceRadiusSq = influenceRadius * influenceRadius;
      hexToRgb01(well.innerColor, blackHoleColorScratch, 1);
      var innerR = blackHoleColorScratch[0];
      var innerG = blackHoleColorScratch[1];
      var innerB = blackHoleColorScratch[2];
      hexToRgb01(well.outerColor, blackHoleColorScratch, 1);
      var outerR = blackHoleColorScratch[0];
      var outerG = blackHoleColorScratch[1];
      var outerB = blackHoleColorScratch[2];

      for (var pi = 0; pi < count; pi++) {
        var particle = particles[pi];
        var dx = particle.x - well.x;
        var dy = particle.y - well.y;
        var distanceSq = dx * dx + dy * dy;
        if (distanceSq >= influenceRadiusSq) continue;
        var distance = Math.sqrt(distanceSq);
        var strength = 1 - distance / influenceRadius;
        strength = strength * strength * (3 - 2 * strength);
        var index = particle.index | 0;
        if (strength <= strengths[index]) continue;
        var colorFactor = Math.min(distance / radius, 1);
        strengths[index] = strength;
        tintR[index] = innerR + (outerR - innerR) * colorFactor;
        tintG[index] = innerG + (outerG - innerG) * colorFactor;
        tintB[index] = innerB + (outerB - innerB) * colorFactor;
        network._blackHoleLineTintActive = true;
      }
    }
  }

  function prepareBaseLineColorsForBlackHoleTint(network, distance, alphaFactor) {
    var options = network.options;
    if (options.useDistanceEffect) {
      var colorFactor = Math.min(distance / options.maxColorChangeDistance, 1);
      var startColor = network.startColorRgb;
      var endColor = network.endColorRgb;
      glLineColor1Scratch[0] = (startColor[0] + colorFactor * (endColor[0] - startColor[0])) / 255;
      glLineColor1Scratch[1] = (startColor[1] + colorFactor * (endColor[1] - startColor[1])) / 255;
      glLineColor1Scratch[2] = (startColor[2] + colorFactor * (endColor[2] - startColor[2])) / 255;
      glLineColor1Scratch[3] = alphaFactor;
      copyRgb01WithAlpha(glLineColor1Scratch, glLineColor2Scratch, alphaFactor);
    } else if (options.gradientEffect) {
      copyRgb01WithAlpha(network._frameLineColor1, glLineColor1Scratch, alphaFactor);
      copyRgb01WithAlpha(network._frameLineColor2, glLineColor2Scratch, alphaFactor);
    } else {
      copyRgb01WithAlpha(network._frameLineColor1, glLineColor1Scratch, alphaFactor);
      copyRgb01WithAlpha(network._frameLineColor1, glLineColor2Scratch, alphaFactor);
    }
  }

  function applyBlackHoleLineTint(network, particle, color) {
    var index = particle.index | 0;
    var strength = network._blackHoleLineTintStrength[index];
    if (!(strength > 0)) return false;
    color[0] += (network._blackHoleLineTintR[index] - color[0]) * strength;
    color[1] += (network._blackHoleLineTintG[index] - color[1]) * strength;
    color[2] += (network._blackHoleLineTintB[index] - color[2]) * strength;
    return true;
  }

  function rgb01ToCss(color) {
    return 'rgb(' + Math.round(color[0] * 255) + ',' +
      Math.round(color[1] * 255) + ',' + Math.round(color[2] * 255) + ')';
  }

  function prepareFrameParticleColor(network, dt) {
    var options = network.options;
    var particleColor = network._frameParticleColor ||
      (network._frameParticleColor = new Float32Array(4));

    if (options.particleColorCycling) {
      var hueDelta = (options.particleCyclingSpeed * 0.0003) * (dt * 60);
      options.particleHue = (options.particleHue || 0) + hueDelta;
      if (options.particleHue >= 360) options.particleHue -= 360;
      network._frameParticleCssColor = `hsl(${options.particleHue}, 100%, 50%)`;
      hslToRgb01(options.particleHue, particleColor, options.opacity);
    } else {
      network._frameParticleCssColor = options.particleColor;
      hexToRgb01(options.particleColor, particleColor, options.opacity);
    }
  }

  var LINE_DETAIL_TILE_SIZE = 24;
  var LINE_DETAIL_PRESSURE_SEGMENTS = 2048;
  var LINE_DETAIL_PRESSURE_RELEASE_SEGMENTS = 1536;
  var LINE_DETAIL_DENSITY_THRESHOLD = 24;
  var LINE_DETAIL_DENSITY_RELEASE_THRESHOLD = 20;
  var LINE_DETAIL_OVERLOAD_MIN_PAIR_WORK = 250000;
  var LINE_DETAIL_OVERLOAD_PAIR_WORK_SHARE = 0.25;
  var LINE_DETAIL_OVERLOAD_MIN_CELL_OCCUPANCY = 768;
  var LINE_DETAIL_OVERLOAD_PARTICLE_SHARE = 0.5;
  var LINE_DETAIL_OVERLOAD_RELEASE_RATIO = 0.6;
  var LINE_DETAIL_OVERLOAD_RELEASE_FRAMES = 12;
  var LINE_DETAIL_LEVELS = [
    { name: 'Full', maxLinks: 48, maxSegments: 96000, tileCapacity: 2048, sampleRate: 0.2 },
    { name: 'Balanced', maxLinks: 16, maxSegments: 32000, tileCapacity: 192, sampleRate: 0.08 },
    { name: 'Reduced', maxLinks: 8, maxSegments: 16000, tileCapacity: 48, sampleRate: 0.04 }
  ];
  var CELLULAR_LINE_DETAIL_LEVELS = [
    { name: 'Full', maxLinks: 64, maxSegments: 128000, tileCapacity: 4096 },
    { name: 'Balanced', maxLinks: 24, maxSegments: 48000, tileCapacity: 384 },
    { name: 'Reduced', maxLinks: 12, maxSegments: 24000, tileCapacity: 96 }
  ];

  function createLineDetailDiagnostics() {
    return {
      candidateConnections: 0,
      candidateSegments: 0,
      acceptedLogicalLines: 0,
      emittedSegments: 0,
      coverageRejections: 0,
      hardBudgetRejections: 0,
      coverageTileCrossings: 0,
      maxCellOccupancy: 0,
      predictedPairWork: 0,
      denseOverload: false,
      pointOnly: false,
      pressure: false,
      qualityLevel: 'Full'
    };
  }

  function resetLineDetailDiagnostics(network) {
    var diagnostics = network.lineDetailDiagnostics ||
      (network.lineDetailDiagnostics = createLineDetailDiagnostics());
    diagnostics.candidateConnections = 0;
    diagnostics.candidateSegments = 0;
    diagnostics.acceptedLogicalLines = 0;
    diagnostics.emittedSegments = 0;
    diagnostics.coverageRejections = 0;
    diagnostics.hardBudgetRejections = 0;
    diagnostics.coverageTileCrossings = 0;
    diagnostics.maxCellOccupancy = 0;
    diagnostics.predictedPairWork = 0;
    diagnostics.visitedPairs = 0;
    diagnostics.neighborGroups = 0;
    diagnostics.denseOverload = false;
    diagnostics.pointOnly = false;
    diagnostics.pressure = false;
    diagnostics.qualityLevel = LINE_DETAIL_LEVELS[network._lineDetailQualityIndex || 0].name;
    return diagnostics;
  }

  function ensureLineDetailBuffers(network) {
    var particleCapacity = Math.max(1, network.o ? network.o.length : network.numParticles || 0);
    if (!network._lineDetailLinkCounts || network._lineDetailLinkCounts.length < particleCapacity) {
      network._lineDetailLinkCounts = new Uint8Array(particleCapacity);
    } else {
      network._lineDetailLinkCounts.fill(0, 0, particleCapacity);
    }
    if (!network._lineDetailParticleTiles || network._lineDetailParticleTiles.length < particleCapacity) {
      network._lineDetailParticleTiles = new Int32Array(particleCapacity);
    }

    var width = Math.max(1, network.i.size.width);
    var height = Math.max(1, network.i.size.height);
    var columns = Math.ceil(width / LINE_DETAIL_TILE_SIZE);
    var rows = Math.ceil(height / LINE_DETAIL_TILE_SIZE);
    var coverageSize = columns * rows;
    if (!network._lineDetailCoverage || network._lineDetailCoverage.length !== coverageSize) {
      network._lineDetailCoverage = new Float32Array(coverageSize);
      network._lineDetailCoverageTouched = [];
    } else {
      var touched = network._lineDetailCoverageTouched;
      for (var i = 0; i < touched.length; i++) network._lineDetailCoverage[touched[i]] = 0;
      touched.length = 0;
    }
    if (!network._lineDetailTileOccupancy || network._lineDetailTileOccupancy.length !== coverageSize) {
      network._lineDetailTileOccupancy = new Uint16Array(coverageSize);
      network._lineDetailTileSegments = new Uint32Array(coverageSize);
    } else {
      network._lineDetailTileOccupancy.fill(0);
      network._lineDetailTileSegments.fill(0);
    }
    network._lineDetailOccupiedTileCount = 0;
    network._lineDetailCoverageColumns = columns;
    network._lineDetailCoverageRows = rows;

    var traversalCapacity = columns + rows + 2;
    if (!network._lineDetailTileScratch || network._lineDetailTileScratch.length < traversalCapacity) {
      network._lineDetailTileScratch = new Int32Array(traversalCapacity);
    }
  }

  // Infer the browser's sustainable cadence from two half-second windows.
  // A loaded scene is allowed to miss frames without lowering its own target.
  // Ignore isolated spikes, stalls and synthetic update() calls.
  function observeLineCadence(network, seconds) {
    if (!seconds || seconds > 0.25 || !network.options.autoAdaptiveLineDetail) {
      network._cadenceSeconds = network._cadenceFrames = network._previousHz = network._targetHz = 0;
      return;
    }
    network._cadenceSeconds += seconds;
    network._cadenceFrames++;
    if (network._cadenceSeconds < 0.5) return;
    var hz = Math.min(144, network._cadenceFrames / network._cadenceSeconds);
    var sustained = Math.min(hz, network._previousHz);
    if (network._adaptiveLineDetailController && network._adaptiveLineDetailController.getState().manualOverride) {
      network._targetHz = 0;
    } else if (sustained >= 85) network._targetHz = Math.max(network._targetHz, sustained);
    else if (!network._lineDetailFramePressure && hz < 85 && network._previousHz < 85) network._targetHz = 0;
    network._previousHz = hz;
    network._cadenceFrames = network._cadenceSeconds = 0;
  }

  function updateLineDetailQuality(network, now, elapsedSeconds, pressure) {
    if (now - network._lineDetailStartupTime < 2000) {
      network._lineDetailLowFpsSeconds = 0;
      network._lineDetailRecoverySeconds = 0;
      return;
    }

    var fps = elapsedSeconds > 0 ? 1 / elapsedSeconds : 60;
    var qualityIndex = network._lineDetailQualityIndex;
    var sampleSeconds = Math.min(elapsedSeconds, 1);
    // Use only the first reduction for high-refresh pressure. Keep the
    // existing lower tier for genuinely slow frames and honor manual settings.
    var target = network._targetHz;
    var low = qualityIndex === 0 && target ? target * 0.8 : 50;
    var high = qualityIndex === 1 && target ? target * 0.95 : 57;
    if (pressure && fps < low) {
      network._lineDetailLowFpsSeconds += sampleSeconds;
      network._lineDetailRecoverySeconds = 0;
      if (network._lineDetailLowFpsSeconds >= 1 && qualityIndex < LINE_DETAIL_LEVELS.length - 1) {
        network._lineDetailQualityIndex++;
        network._lineDetailLowFpsSeconds = 0;
      }
    } else if (!pressure || fps > high) {
      network._lineDetailRecoverySeconds += sampleSeconds;
      network._lineDetailLowFpsSeconds = 0;
      if (network._lineDetailRecoverySeconds >= 3 && qualityIndex > 0) {
        network._lineDetailQualityIndex--;
        network._lineDetailRecoverySeconds = 0;
      }
    } else {
      network._lineDetailLowFpsSeconds = 0;
      network._lineDetailRecoverySeconds = 0;
    }
  }

  function prepareLineDetailFrame(network) {
    network._lineDetailPreviousCandidateSegments =
      network.lineDetailDiagnostics && network.lineDetailDiagnostics.candidateSegments || 0;
    var diagnostics = resetLineDetailDiagnostics(network);
    if (network.options.adaptiveLineDetail !== true && network.options.cellularLineClusters !== true) {
      network._lineDetailQualityIndex = 0;
      network._lineDetailLowFpsSeconds = 0;
      network._lineDetailRecoverySeconds = 0;
      network._lineDetailPressure = false;
      network._lineDetailFramePressure = false;
      diagnostics.qualityLevel = 'Full';
      return false;
    }

    ensureLineDetailBuffers(network);
    return true;
  }

  function beginLineDetailFrame(network, now, elapsedSeconds, maxCellOccupancy) {
    var diagnostics = network.lineDetailDiagnostics;
    var previousCandidateSegments = network._lineDetailPreviousCandidateSegments || 0;
    var pressureShouldEnter = previousCandidateSegments >= LINE_DETAIL_PRESSURE_SEGMENTS ||
      maxCellOccupancy >= LINE_DETAIL_DENSITY_THRESHOLD;
    var pressureShouldExit = previousCandidateSegments <= LINE_DETAIL_PRESSURE_RELEASE_SEGMENTS &&
      maxCellOccupancy <= LINE_DETAIL_DENSITY_RELEASE_THRESHOLD;
    if (pressureShouldEnter) {
      network._lineDetailPressure = true;
    } else if (pressureShouldExit) {
      network._lineDetailPressure = false;
    }
    network._lineDetailFramePressure = network._lineDetailPressure;
    if (network.options.adaptiveLineDetail === true) {
      updateLineDetailQuality(network, now, elapsedSeconds, network._lineDetailFramePressure);
    } else {
      network._lineDetailQualityIndex = 0;
      network._lineDetailLowFpsSeconds = 0;
      network._lineDetailRecoverySeconds = 0;
    }
    diagnostics.maxCellOccupancy = maxCellOccupancy;
    diagnostics.pressure = network._lineDetailFramePressure;
    diagnostics.qualityLevel = LINE_DETAIL_LEVELS[network._lineDetailQualityIndex].name;
  }

  function updateDenseLineOverload(network, predictedPairWork, maxCellOccupancy) {
    var diagnostics = network.lineDetailDiagnostics;
    diagnostics.predictedPairWork = predictedPairWork;
    if (network.options.adaptiveLineDetail !== true) {
      network._lineDetailDenseOverload = false;
      network._lineDetailDenseSafeFrames = 0;
      diagnostics.denseOverload = false;
      diagnostics.pointOnly = false;
      return false;
    }

    var particleCount = Math.max(0, network.numParticles | 0);
    var pairThreshold = Math.max(
      LINE_DETAIL_OVERLOAD_MIN_PAIR_WORK,
      particleCount * particleCount * LINE_DETAIL_OVERLOAD_PAIR_WORK_SHARE
    );
    var occupancyThreshold = Math.max(
      LINE_DETAIL_OVERLOAD_MIN_CELL_OCCUPANCY,
      Math.ceil(particleCount * LINE_DETAIL_OVERLOAD_PARTICLE_SHARE)
    );
    var overloaded = predictedPairWork >= pairThreshold || maxCellOccupancy >= occupancyThreshold;
    if (overloaded) {
      network._lineDetailDenseOverload = true;
      network._lineDetailDenseSafeFrames = 0;
    } else if (network._lineDetailDenseOverload) {
      var safelyBelow = predictedPairWork <= pairThreshold * LINE_DETAIL_OVERLOAD_RELEASE_RATIO &&
        maxCellOccupancy <= occupancyThreshold * LINE_DETAIL_OVERLOAD_RELEASE_RATIO;
      network._lineDetailDenseSafeFrames = safelyBelow
        ? network._lineDetailDenseSafeFrames + 1
        : 0;
      if (network._lineDetailDenseSafeFrames >= LINE_DETAIL_OVERLOAD_RELEASE_FRAMES) {
        network._lineDetailDenseOverload = false;
        network._lineDetailDenseSafeFrames = 0;
      }
    }
    diagnostics.denseOverload = network._lineDetailDenseOverload === true;
    diagnostics.pointOnly = diagnostics.denseOverload;
    return diagnostics.denseOverload;
  }

  function lineDetailCoverageAlpha(
    network,
    particleA,
    particleB,
    alphaFactor,
    tileCapacity,
    cellularClusters,
    startTileIndex,
    endTileIndex
  ) {
    var tileSize = LINE_DETAIL_TILE_SIZE;
    var columns = network._lineDetailCoverageColumns;
    var rows = network._lineDetailCoverageRows;
    var maxX = columns * tileSize - 0.0001;
    var maxY = rows * tileSize - 0.0001;
    var x0 = Math.max(0, Math.min(maxX, particleA.x));
    var y0 = Math.max(0, Math.min(maxY, particleA.y));
    var x1 = Math.max(0, Math.min(maxX, particleB.x));
    var y1 = Math.max(0, Math.min(maxY, particleB.y));
    var tileX = startTileIndex % columns;
    var tileY = Math.floor(startTileIndex / columns);
    var endTileX = endTileIndex % columns;
    var endTileY = Math.floor(endTileIndex / columns);
    var coverage = network._lineDetailCoverage;
    var dx = x1 - x0;
    var dy = y1 - y0;
    var stepX = dx > 0 ? 1 : (dx < 0 ? -1 : 0);
    var stepY = dy > 0 ? 1 : (dy < 0 ? -1 : 0);
    var tDeltaX = stepX ? tileSize / Math.abs(dx) : Infinity;
    var tDeltaY = stepY ? tileSize / Math.abs(dy) : Infinity;
    var nextBoundaryX = stepX > 0 ? (tileX + 1) * tileSize : tileX * tileSize;
    var nextBoundaryY = stepY > 0 ? (tileY + 1) * tileSize : tileY * tileSize;
    var tMaxX = stepX ? (nextBoundaryX - x0) / dx : Infinity;
    var tMaxY = stepY ? (nextBoundaryY - y0) / dy : Infinity;
    var scratch = network._lineDetailTileScratch;
    var count = 0;

    while (count < scratch.length) {
      scratch[count++] = tileX + tileY * columns;
      if (tileX === endTileX && tileY === endTileY) break;
      if (tMaxX < tMaxY) {
        tileX += stepX;
        tMaxX += tDeltaX;
      } else if (tMaxY < tMaxX) {
        tileY += stepY;
        tMaxY += tDeltaY;
      } else {
        tileX += stepX;
        tileY += stepY;
        tMaxX += tDeltaX;
        tMaxY += tDeltaY;
      }
    }

    var remaining = 0;
    for (var i = 0; i < count; i++) {
      remaining += Math.max(0, 1 - coverage[scratch[i]] / tileCapacity);
    }
    var fadedAlpha = alphaFactor * (remaining / count);
    if (fadedAlpha < 0.02) return 0;

    var touched = network._lineDetailCoverageTouched;
    var coverageContribution = cellularClusters ? fadedAlpha : 1;
    for (var j = 0; j < count; j++) {
      var tileIndex = scratch[j];
      if (coverage[tileIndex] === 0) touched.push(tileIndex);
      coverage[tileIndex] += coverageContribution;
    }
    network.lineDetailDiagnostics.coverageTileCrossings += count;
    return fadedAlpha;
  }

  function evaluateAdaptiveLine(network, particleA, particleB, alphaFactor, segmentCount) {
    var diagnostics = network.lineDetailDiagnostics;
    diagnostics.candidateConnections++;
    diagnostics.candidateSegments += segmentCount;
    if (network.options.adaptiveLineDetail !== true && network.options.cellularLineClusters !== true) {
      diagnostics.acceptedLogicalLines++;
      diagnostics.emittedSegments += segmentCount;
      return alphaFactor;
    }

    var indexA = particleA.index | 0;
    var indexB = particleB.index | 0;
    var links = network._lineDetailLinkCounts;
    var budgetStartTile = -1;
    var budgetEndTile = -1;
    if (network._lineDetailFramePressure) {
      var cellularClusters = network.options.cellularLineClusters === true;
      var levels = cellularClusters ? CELLULAR_LINE_DETAIL_LEVELS : LINE_DETAIL_LEVELS;
      var level = levels[network._lineDetailQualityIndex];
      if (!cellularClusters && !diagnostics.neighborGroups) {
        var lowIndex = Math.min(indexA, indexB) + 1;
        var highIndex = Math.max(indexA, indexB) + 1;
        var pairHash = Math.imul(lowIndex, 0x45d9f3b) ^ Math.imul(highIndex, 0x119de1f3);
        pairHash = (pairHash ^ (pairHash >>> 16)) >>> 0;
        if (pairHash / 4294967296 >= level.sampleRate) {
          diagnostics.hardBudgetRejections++;
          return -1;
        }
      }
      if (diagnostics.emittedSegments + segmentCount > level.maxSegments ||
          links[indexA] >= level.maxLinks || links[indexB] >= level.maxLinks) {
        diagnostics.hardBudgetRejections++;
        return -1;
      }
      var particleTiles = network._lineDetailParticleTiles;
      var startTileIndex = particleTiles[indexA];
      var endTileIndex = particleTiles[indexB];
      var occupiedTileCount = Math.max(1, network._lineDetailOccupiedTileCount);
      var tileSegmentBudget = Math.max(
        segmentCount * 2,
        Math.floor(level.maxSegments * 2 / occupiedTileCount)
      );
      var tileSegments = network._lineDetailTileSegments;
      var sameTileCost = startTileIndex === endTileIndex ? segmentCount * 2 : segmentCount;
      if (tileSegments[startTileIndex] + sameTileCost > tileSegmentBudget ||
          (startTileIndex !== endTileIndex &&
            tileSegments[endTileIndex] + segmentCount > tileSegmentBudget)) {
        diagnostics.hardBudgetRejections++;
        return -1;
      }
      budgetStartTile = startTileIndex;
      budgetEndTile = endTileIndex;
      if (!cellularClusters && network._lineDetailCoverage[startTileIndex] >= level.tileCapacity &&
          network._lineDetailCoverage[endTileIndex] >= level.tileCapacity) {
        diagnostics.coverageRejections++;
        return -1;
      }
      alphaFactor = lineDetailCoverageAlpha(
        network,
        particleA,
        particleB,
        alphaFactor,
        level.tileCapacity,
        cellularClusters,
        startTileIndex,
        endTileIndex
      );
      if (!alphaFactor) {
        diagnostics.coverageRejections++;
        return -1;
      }
    }

    links[indexA]++;
    links[indexB]++;
    if (budgetStartTile >= 0) {
      if (budgetStartTile === budgetEndTile) {
        network._lineDetailTileSegments[budgetStartTile] += segmentCount * 2;
      } else {
        network._lineDetailTileSegments[budgetStartTile] += segmentCount;
        network._lineDetailTileSegments[budgetEndTile] += segmentCount;
      }
    }
    diagnostics.acceptedLogicalLines++;
    diagnostics.emittedSegments += segmentCount;
    return alphaFactor;
  }

  // We'll use the ColorUtils functions if available, otherwise use these
  function generateRandomColor() {
    return Math.floor(Math.random() * 360);
  }

  function generateDistinctColor(hue1, minDifference) {
    // Use ColorUtils if available, otherwise use the original implementation
    if (window.ColorUtils) {
      return window.ColorUtils.hueDistance(hue1, minDifference);
    } else {
      let hue2;
      const range = 360 - 2 * minDifference;
      const randomValue = Math.floor(Math.random() * range);
      hue2 = (hue1 + minDifference + randomValue) % 360;
      return hue2;
    }
  }

  var c = function (a) {
    (this.network = a),
      (this.canvas = a.canvas),
      (this.g = a.g),
      (this.x = Math.random() * a.i.size.width),
      (this.y = Math.random() * a.i.size.height),
      (this.velocity = {
        x: (Math.random() - 0.5) * a.options.velocity,
        y: (Math.random() - 0.5) * a.options.velocity,
      }),
      (this.size = a.options.particleSize),
      (this.options = a.options);

      this.hue = generateRandomColor();
      if (!Number.isFinite(this.hue)) this.hue = 0;
      this.particleColor = this.options.particleColor;
  };

  c.prototype.update = function (
    attractionForce,
    repulsionForce,
    repulsionRange,
    repulsionIntensity,
    attractionRange,
    attractionIntensity
  ) {
    var originalSpeed = this.options.velocity;
    var speedRecoveryRate = 0.01;

    if (this.options.interactive && attractionForce) {
      var attractionDx = attractionForce.x - this.x;
      var attractionDy = attractionForce.y - this.y;
      var attractionDistance = Math.sqrt(attractionDx * attractionDx + attractionDy * attractionDy);
      // Treat attractionRange as radius in pixels (UI 0..30 -> 0..300px)
      var attractionRadiusPx = (typeof attractionRange === 'number' ? attractionRange : 0) * 10;
      if (attractionRadiusPx > 0 && attractionDistance > attractionRadiusPx) {
        // Outside radius: no attraction effect
      } else {
        var safeAttractDist = Math.max(attractionDistance, 50); // Ensure minimum distance
        var attractionForceDirectionX = attractionDx / (safeAttractDist || 1);
        var attractionForceDirectionY = attractionDy / (safeAttractDist || 1);
        // Use intensity for magnitude; range is spatial radius only
        var attractionforce = (-100 / (safeAttractDist * safeAttractDist)) * attractionIntensity;
        this.velocity.x += attractionforce * attractionForceDirectionX;
        this.velocity.y += attractionforce * attractionForceDirectionY;
      }
    }

    if (this.options.interactive && repulsionForce) {
      var repulsiveDx = repulsionForce.x - this.x;
      var repulsiveDy = repulsionForce.y - this.y;
      var repulsiveDistance = Math.sqrt(repulsiveDx * repulsiveDx + repulsiveDy * repulsiveDy);
      // Treat repulsionRange as radius in pixels (UI 0..30 -> 0..300px)
      var repulsionRadiusPx = (typeof repulsionRange === 'number' ? repulsionRange : 0) * 10;
      if (repulsionRadiusPx > 0 && repulsiveDistance > repulsionRadiusPx) {
        // Outside radius: no repulsion effect
      } else {
        var safeRepulseDist = Math.max(repulsiveDistance, 50); // Ensure minimum distance
        var repulsiveForceDirectionX = repulsiveDx / (safeRepulseDist || 1);
        var repulsiveForceDirectionY = repulsiveDy / (safeRepulseDist || 1);
        // Use intensity for magnitude; range is spatial radius only
        var repulsiveforce = (100 / (safeRepulseDist * safeRepulseDist)) * repulsionIntensity;
        this.velocity.x += repulsiveforce * repulsiveForceDirectionX;
        this.velocity.y += repulsiveforce * repulsiveForceDirectionY;
      }
    }

    var currentSpeed = Math.sqrt(this.velocity.x * this.velocity.x + this.velocity.y * this.velocity.y);
    if (currentSpeed < originalSpeed) {
      this.velocity.x *= 1 + speedRecoveryRate;
      this.velocity.y *= 1 + speedRecoveryRate;
    } else if (currentSpeed > originalSpeed) {
      this.velocity.x *= 1 - speedRecoveryRate;
      this.velocity.y *= 1 - speedRecoveryRate;
    }

    // Update positions
    this.x += this.velocity.x;
    this.y += this.velocity.y;

    // Boundary handling (bounce by default)
    var mode = this.options && this.options.boundaryMode ? this.options.boundaryMode : 'bounce';
    if (mode === 'wrap') {
      if (this.x > this.canvas.width + this.size) this.x = -this.size;
      else if (this.x < -this.size) this.x = this.canvas.width + this.size;
      if (this.y > this.canvas.height + this.size) this.y = -this.size;
      else if (this.y < -this.size) this.y = this.canvas.height + this.size;
    } else if (mode === 'bounce') {
      if (this.x + this.size > this.canvas.width) { this.x = this.canvas.width - this.size; this.velocity.x = -Math.abs(this.velocity.x); }
      else if (this.x - this.size < 0) { this.x = this.size; this.velocity.x = Math.abs(this.velocity.x); }
      if (this.y + this.size > this.canvas.height) { this.y = this.canvas.height - this.size; this.velocity.y = -Math.abs(this.velocity.y); }
      else if (this.y - this.size < 0) { this.y = this.size; this.velocity.y = Math.abs(this.velocity.y); }
    }

    if (this.options.particleColorCycling) {
      var dtLocalG = (this.network && typeof this.network._dt === 'number') ? this.network._dt : (1/60);
      var hueDeltaG = (this.options.particleCyclingSpeed * 0.0003) * (dtLocalG * 60);
      this.options.particleHue = (this.options.particleHue || 0) + hueDeltaG;
      if (this.options.particleHue >= 360) this.options.particleHue -= 360;
      this.particleColor = `hsl(${this.options.particleHue}, 100%, 50%)`;
    } else {
      // Hard lock particle color when cycling is OFF, regardless of line cycling
      this.particleColor = this.options.particleColor;
    }
  };

  c.prototype.h = function (frameColor, sharedStyle) {
    this.g.beginPath();
    if (!sharedStyle) {
      this.g.fillStyle = frameColor || this.particleColor;
      this.g.globalAlpha = this.options.opacity;
    }
    this.g.arc(this.x, this.y, this.size, 0, 2 * Math.PI);
    this.g.fill();
  };

  var applyParticleInteraction = function (
    particleA,
    particleB,
    centerX,
    centerY,
    particleInteractionDistance,
    particleRepulsionForce
  ) {
    var interactionDistanceSq = particleInteractionDistance * particleInteractionDistance;
    for (var i = 0; i < 2; i++) {
      var particle = i === 0 ? particleA : particleB;
      var dx = particle.x - centerX;
      var dy = particle.y - centerY;
      var distanceSq = dx * dx + dy * dy;

      if (distanceSq < interactionDistanceSq && distanceSq > 0) {
        var distance = Math.sqrt(distanceSq);
        var forceDirectionX = dx / distance;
        var forceDirectionY = dy / distance;
        var force = (particleRepulsionForce * (particleInteractionDistance - distance)) / particleInteractionDistance;
        particle.velocity.x += forceDirectionX * force;
        particle.velocity.y += forceDirectionY * force;
      }
    }
  };

  // ParticleNetwork Class
  return (
    (b = function (a, b) {
      (this.i = a),
        (this.i.size = { width: this.i.offsetWidth, height: this.i.offsetHeight }),
        (b = void 0 !== b ? b : {});

      this._initialDesktopParticleCount = Number.isFinite(b.initialDesktopParticleCount)
        ? Math.max(0, Math.round(b.initialDesktopParticleCount))
        : null;

      this.options = window.ParticleNetworkConfig.createRuntimeConfig(
        b,
        this.setVelocity,
        this.j
      );

      this.lineDetailDiagnostics = createLineDetailDiagnostics();
      this._lineDetailQualityIndex = 0;
      this._lineDetailStartupTime = performance.now();
      this._lineDetailLowFpsSeconds = 0;
      this._lineDetailRecoverySeconds = 0;
      this._lineDetailPressure = false;
      this._lineDetailFramePressure = false;
      this._lineDetailPreviousCandidateSegments = 0;
      this._lineDetailDenseOverload = false;
      this._lineDetailDenseSafeFrames = 0;
      this._lineDetailLinkCounts = null;
      this._lineDetailParticleTiles = null;
      this._lineDetailCoverage = null;
      this._lineDetailCoverageTouched = [];
      this._lineDetailTileOccupancy = null;
      this._lineDetailTileSegments = null;
      this._lineDetailOccupiedTileCount = 0;
      this._lineDetailTileScratch = null;
      this._blackHoleLineTintStrength = null;
      this._blackHoleLineTintR = null;
      this._blackHoleLineTintG = null;
      this._blackHoleLineTintB = null;
      this._blackHoleLineTintActive = false;

      this.gravityWells = [];
      this.activeGravityWellPreset = null;
      this.lastGravityWellPresetId = null;
      this._gravityWellPresetAdjustment = null;
      this._gravityWellPresetViewport = null;
      this._gravityWellPresetUsesRecommendedMotion = false;
      this.gravityWellPresetOrbitAssist = true;
      this._presetOrbitActive = false;
      this._presetOrbitAnchors = [];
      this._presetOrbitAssignments = null;
      this._presetOrbitDesiredX = null;
      this._presetOrbitDesiredY = null;
      this._presetOrbitResidualX = null;
      this._presetOrbitResidualY = null;
      this._presetOrbitBlend = null;
      this._presetOrbitControlValid = null;
      this._presetOrbitSalt = 0;
      this._presetOrbitFrame = 0;
      this._presetOrbitRunning = false;
      this.selectedGravityWellId = null;
      this.gravityWellDraft = null;
      this._nextGravityWellId = 1;
      this._gravityPointer = null;
      this._gravityPointerInsideCanvas = false;
      this._gravityPointerId = null;
      this._restoreGravityPointerFromSession();
      this._gravityWellDrag = null;
      this._gravityWellSnapState = null;
      this._gravityWellGuideState = null;
      this._gravityWellOverlayLayout = null;
      this.gravityWellInfoExpanded = false;
      this._gravityWellInfluenceSnapshots = new Map();
      this._gravityWellInfluenceRefreshCount = 0;
      this._gravityWellAlignmentSheenTime = 0;
      this._mobileGesture = null;
      this._mobileLayoutMedia = window.matchMedia
        ? window.matchMedia('(hover: none) and (pointer: coarse)')
        : null;
      this.gravityWellAccelerationCapped = this.options.gravityWellAccelerationCapped !== false;
      this.gravityWellAccelerationLimit = Number.isFinite(this.options.gravityWellAccelerationLimit)
        ? Math.max(0, this.options.gravityWellAccelerationLimit)
        : 1.5;
      this._gravityWellOverlay = null;
      this._gravityWellMeasurements = [];
      this._gravityWellRadiusLabel = null;
      this._gravityWellStrengthLabel = null;
      this._gravityWellStrengthLabelTimer = null;
      this._startupGravityState = 'idle';
      this._startupGravityWellId = null;
      this._startupGravityIntroTimer = null;
      this._startupGravityWellTimer = null;
      this._middleSpawnActive = false;
      this._middleSpawnPointer = null;
      this._middleSpawnAccumulator = 0;
      this._cursorCaptureActive = false;
      this._cursorCapturePoint = null;
      this._cursorCaptureAppliedPoint = null;
      this._cursorCapturedParticles = null;
      this._cursorCapturePending = null;
      this._cursorCaptureHoldTimer = null;
      this._lastPrimaryEmptyDown = null;
      this._gatherActive = false;
      this.selectedParticleIndices = new Set();
      this.selectedGravityWellIds = new Set();
      this._selectionClipboard = null;
      this._selectionUndoStack = [];
      this._selectionMarqueeState = null;
      this._objectSelectionDrag = null;
      this._selectionMarqueeElement = null;
      this._selectionOverlay = null;
      this._selectionOverlayContext = null;
      this._selectionMarkerDiagnostics = [];
      this._selectionSummaryVisible = false;
      this._selectionSummaryLayout = null;

      this.init();
    }),
    // Compatibility alias for the CSS-logical coordinates used by simulation physics.
    (b.prototype._mapToCanvas = function(evt) {
      return this._mapToLogicalCanvas(evt);
    }),
    // Map DOM client coordinates to CSS-logical simulation coordinates.
    (b.prototype._mapToLogicalCanvas = function(evt) {
      // A pointer event can arrive in the same turn as a window resize. Keep
      // the simulation/canvases current before translating the coordinates.
      if (this._rebuildOnResize && this.i) {
        var currentWidth = this.i.offsetWidth || 0;
        var currentHeight = this.i.offsetHeight || 0;
        var currentDpr = window.devicePixelRatio || 1;
        if ((currentWidth && currentWidth !== this.i.size.width) ||
            (currentHeight && currentHeight !== this.i.size.height) ||
            currentDpr !== this.dpr) {
          this._rebuildOnResize();
        }
      }
      var rect = this.canvas.getBoundingClientRect();
      var width = this.i.size.width;
      var height = this.i.size.height;
      var scaleX = width / (rect.width || width || 1);
      var scaleY = height / (rect.height || height || 1);
      return {
        x: Math.max(0, Math.min(width, (evt.clientX - rect.left) * scaleX)),
        y: Math.max(0, Math.min(height, (evt.clientY - rect.top) * scaleY))
      };
    }),
    (b.prototype._restoreGravityPointerFromSession = function() {
      try {
        var stored = JSON.parse(sessionStorage.getItem(gravityPointerStorageKey) || 'null');
        if (!stored || !Number.isFinite(stored.x) || !Number.isFinite(stored.y) ||
            stored.x < 0 || stored.x > 1 || stored.y < 0 || stored.y > 1) return;
        this._gravityPointer = {
          x: stored.x * this.i.size.width,
          y: stored.y * this.i.size.height
        };
        this._gravityPointerInsideCanvas = true;
      } catch (_) {
        try { sessionStorage.removeItem(gravityPointerStorageKey); } catch (_) {}
      }
    }),
    (b.prototype._saveGravityPointerForReload = function() {
      try {
        var pointer = this._gravityPointer;
        var width = this.i && this.i.size ? this.i.size.width : 0;
        var height = this.i && this.i.size ? this.i.size.height : 0;
        if (!this._gravityPointerInsideCanvas || !pointer || !width || !height) {
          sessionStorage.removeItem(gravityPointerStorageKey);
          return;
        }
        sessionStorage.setItem(gravityPointerStorageKey, JSON.stringify({
          x: Math.max(0, Math.min(1, pointer.x / width)),
          y: Math.max(0, Math.min(1, pointer.y / height))
        }));
      } catch (_) {}
    }),
    (b.prototype._gravityWellDefaults = function(type) {
      var white = type === 'white';
      return {
        radius: this.options.gravityWellRadius || 150,
        strength: this.options.gravityWellStrength || 12,
        innerColor: white ? this.options.whiteHoleInnerColor : this.options.blackHoleInnerColor,
        outerColor: white ? this.options.whiteHoleOuterColor : this.options.blackHoleOuterColor
      };
    }),
    (b.prototype._gatherParticlesAt = function(x, y, preserveVelocity) {
      if (!this.i || !this.posX || !this.posY || !this.velX || !this.velY) return 0;
      var targetX = Math.max(0, Math.min(this.i.size.width, Number.isFinite(x) ? x : this.i.size.width * 0.5));
      var targetY = Math.max(0, Math.min(this.i.size.height, Number.isFinite(y) ? y : this.i.size.height * 0.5));
      var count = this.numParticles | 0;
      var radius = Math.max(0, this.options && Number.isFinite(this.options.gatherRadius)
        ? this.options.gatherRadius
        : 24);
      var goldenAngle = 2.399963229728653;
      for (var i = 0; i < count; i++) {
        var angle = i * goldenAngle;
        var distance = radius * Math.sqrt((i + 1) / (count + 1));
        this.posX[i] = targetX + Math.cos(angle) * distance;
        this.posY[i] = targetY + Math.sin(angle) * distance;
        if (!preserveVelocity) {
          this.velX[i] = 0;
          this.velY[i] = 0;
        }
      }
      this._syncObjectsFromSoA();
      return count;
    }),
    (b.prototype._spreadParticlesAcrossPresetViewport = function(viewport) {
      if (!this.i || !this.posX || !this.posY) return 0;
      viewport = viewport || this._getGravityWellPresetViewport();
      var insets = viewport.insets || {};
      var padding = Math.max(4, (this.options.particleSize || 2) * 2);
      var left = Math.min(this.i.size.width, Math.max(0, Number(insets.left) || 0) + padding);
      var right = Math.max(left, Math.min(this.i.size.width,
        this.i.size.width - (Number(insets.right) || 0) - padding));
      var top = Math.min(this.i.size.height, Math.max(0, Number(insets.top) || 0) + padding);
      var bottom = Math.max(top, Math.min(this.i.size.height,
        this.i.size.height - (Number(insets.bottom) || 0) - padding));
      var width = Math.max(0, right - left);
      var height = Math.max(0, bottom - top);
      var count = this.numParticles | 0;
      // A deterministic low-discrepancy sequence fills the usable rectangle without visible rows.
      for (var i = 0; i < count; i++) {
        var xFraction = (0.5 + (i + 1) * 0.7548776662466927) % 1;
        var yFraction = (0.5 + (i + 1) * 0.5698402909980532) % 1;
        this.posX[i] = left + xFraction * width;
        this.posY[i] = top + yFraction * height;
      }
      this._syncObjectsFromSoA();
      return count;
    }),
    (b.prototype._clearPresetOrbitState = function() {
      this._presetOrbitActive = false;
      this._presetOrbitAnchors = [];
      this._presetOrbitSalt = 0;
      this._presetOrbitFrame = 0;
      this._presetOrbitRunning = false;
      if (this._presetOrbitAssignments) this._presetOrbitAssignments.fill(-1);
      if (this._presetOrbitControlValid) this._presetOrbitControlValid.fill(0);
    }),
    (b.prototype._rebuildPresetOrbitAnchors = function() {
      var active = this.activeGravityWellPreset;
      var catalogue = window.GravityWellPresets;
      var preset = active && catalogue ? catalogue.get(active.id) : null;
      if (!preset || preset.stableOrbit !== true || this._gravityWellPresetUsesRecommendedMotion !== true) {
        this._clearPresetOrbitState();
        return false;
      }
      var blackWells = [];
      for (var i = 0; i < this.gravityWells.length; i++) {
        var well = this.gravityWells[i];
        if (effectiveGravityWellType(well) !== 'black') continue;
        blackWells.push({
          well: well,
          extent: Math.max(1, Number.isFinite(well.radius) ? well.radius : 1) * presetOrbitVisualExtentScale
        });
      }
      if (!blackWells.length) {
        this._clearPresetOrbitState();
        return false;
      }
      var visited = new Uint8Array(blackWells.length);
      var anchors = [];
      for (var start = 0; start < blackWells.length; start++) {
        if (visited[start]) continue;
        var memberIndices = [start];
        visited[start] = 1;
        for (var cursor = 0; cursor < memberIndices.length; cursor++) {
          var member = blackWells[memberIndices[cursor]];
          for (var candidate = 0; candidate < blackWells.length; candidate++) {
            if (visited[candidate]) continue;
            var other = blackWells[candidate];
            var overlapX = member.well.x - other.well.x;
            var overlapY = member.well.y - other.well.y;
            var overlapRadius = member.extent + other.extent;
            if (overlapX * overlapX + overlapY * overlapY <= overlapRadius * overlapRadius) {
              visited[candidate] = 1;
              memberIndices.push(candidate);
            }
          }
        }
        var totalMass = 0;
        var centerX = 0;
        var centerY = 0;
        for (var mi = 0; mi < memberIndices.length; mi++) {
          var black = blackWells[memberIndices[mi]].well;
          var blackRadius = Math.max(1, Number.isFinite(black.radius) ? black.radius : 1);
          var mass = Math.max(0.0001, Math.abs(Number.isFinite(black.strength) ? black.strength : 0) * blackRadius * blackRadius);
          totalMass += mass;
          centerX += black.x * mass;
          centerY += black.y * mass;
        }
        centerX /= totalMass;
        centerY /= totalMass;
        var visualRadius = 1;
        for (var vi = 0; vi < memberIndices.length; vi++) {
          var visualMember = blackWells[memberIndices[vi]];
          visualRadius = Math.max(visualRadius,
            Math.hypot(visualMember.well.x - centerX, visualMember.well.y - centerY) + visualMember.extent);
        }
        anchors.push({
          x: centerX,
          y: centerY,
          mass: totalMass,
          visualRadius: visualRadius,
          softenedRadius: Math.max(12, visualRadius * 0.12)
        });
      }
      this._presetOrbitActive = true;
      this._presetOrbitAnchors = anchors;
      this._presetOrbitSalt = presetOrbitStringHash(active.id);
      this._presetOrbitFrame = 0;
      this._presetOrbitRunning = false;
      if (!this._presetOrbitAssignments || this._presetOrbitAssignments.length < this.numParticles) {
        this._presetOrbitAssignments = new Int16Array(this.posX ? this.posX.length : this.numParticles);
      }
      this._presetOrbitAssignments.fill(-1);
      if (this._presetOrbitControlValid) this._presetOrbitControlValid.fill(0);
      return true;
    }),
    (b.prototype._setPresetRecommendedMotionActive = function(enabled) {
      if (!this.activeGravityWellPreset) {
        this._clearPresetOrbitState();
        return false;
      }
      this._gravityWellPresetUsesRecommendedMotion = enabled === true;
      return enabled === true ? this._rebuildPresetOrbitAnchors() : (this._clearPresetOrbitState(), false);
    }),
    (b.prototype.setGravityWellPresetOrbitAssist = function(enabled) {
      var next = enabled !== false;
      if (this.gravityWellPresetOrbitAssist === next) return next;
      this.gravityWellPresetOrbitAssist = next;
      this._presetOrbitRunning = false;
      if (this._presetOrbitControlValid) this._presetOrbitControlValid.fill(0);
      if (next && this.activeGravityWellPreset && this._gravityWellPresetUsesRecommendedMotion) {
        this._rebuildPresetOrbitAnchors();
      }
      this._emitGravityWellsChange();
      this._ensureAnimationLoop();
      return next;
    }),
    (b.prototype._presetOrbitTargetRadius = function(anchor, particleIndex, unitX, unitY, mobile) {
      var random = presetOrbitHash(particleIndex, this._presetOrbitSalt);
      var ratioMin = mobile ? presetOrbitTouchRatioMin : presetOrbitDesktopRatioMin;
      var ratioMax = mobile ? presetOrbitTouchRatioMax : presetOrbitDesktopRatioMax;
      var target = anchor.visualRadius * (ratioMin + (ratioMax - ratioMin) * random);
      var size = this.sizeA && Number.isFinite(this.sizeA[particleIndex]) ? this.sizeA[particleIndex] : 1;
      var clearanceX = unitX > 0.000001 ? (this.i.size.width - anchor.x) / unitX
        : unitX < -0.000001 ? -anchor.x / unitX : Infinity;
      var clearanceY = unitY > 0.000001 ? (this.i.size.height - anchor.y) / unitY
        : unitY < -0.000001 ? -anchor.y / unitY : Infinity;
      var clearance = Math.min(clearanceX, clearanceY) - Math.max(2, size + 1);
      return Math.max(0, Math.min(target, clearance));
    }),
    (b.prototype._selectPresetOrbitAnchor = function(particleIndex, x, y) {
      var anchors = this._presetOrbitAnchors;
      var assignments = this._presetOrbitAssignments;
      if (!anchors || !anchors.length || !assignments) return -1;
      var current = assignments[particleIndex];
      var currentScore = -1;
      if (current >= 0 && current < anchors.length) {
        var currentAnchor = anchors[current];
        var currentDx = x - currentAnchor.x;
        var currentDy = y - currentAnchor.y;
        currentScore = currentAnchor.mass /
          (currentDx * currentDx + currentDy * currentDy + currentAnchor.softenedRadius * currentAnchor.softenedRadius);
      }
      var best = current >= 0 && current < anchors.length ? current : 0;
      var bestScore = currentScore;
      for (var i = 0; i < anchors.length; i++) {
        var anchor = anchors[i];
        var dx = x - anchor.x;
        var dy = y - anchor.y;
        var score = anchor.mass / (dx * dx + dy * dy + anchor.softenedRadius * anchor.softenedRadius);
        if (score > bestScore) {
          best = i;
          bestScore = score;
        }
      }
      if (currentScore < 0 || bestScore > currentScore * presetOrbitAnchorSwitchRatio) {
        assignments[particleIndex] = best;
        return best;
      }
      return current;
    }),
    (b.prototype._placeParticlesInPresetOrbits = function() {
      if (!this._presetOrbitActive || !this._presetOrbitAnchors.length || !this.posX || !this.posY) return 0;
      var anchors = this._presetOrbitAnchors;
      var mobile = !!(this._mobileLayoutMedia && this._mobileLayoutMedia.matches);
      var direction = Number.isFinite(this.options.gravityWellSpin) && this.options.gravityWellSpin < 0 ? -1 : 1;
      var goldenAngle = 2.399963229728653;
      var count = this.numParticles | 0;
      for (var i = 0; i < count; i++) {
        var anchorIndex = i % anchors.length;
        var anchor = anchors[anchorIndex];
        var baseAngle = i * goldenAngle + presetOrbitHash(i, this._presetOrbitSalt ^ 2654435769) * Math.PI * 2;
        var bestAngle = baseAngle;
        var bestRadius = 0;
        var bestScore = -Infinity;
        for (var sample = 0; sample < 64; sample++) {
          var angle = baseAngle + sample * Math.PI / 32;
          var unitX = Math.cos(angle);
          var unitY = Math.sin(angle);
          var radius = this._presetOrbitTargetRadius(anchor, i, unitX, unitY, mobile);
          var px = anchor.x + unitX * radius;
          var py = anchor.y + unitY * radius;
          var score = radius - Math.abs(px - this.i.size.width * 0.5) * 0.0001 -
            Math.abs(py - this.i.size.height * 0.5) * 0.0001;
          for (var wi = 0; wi < this.gravityWells.length; wi++) {
            var well = this.gravityWells[wi];
            var wellExtent = Math.max(1, well.radius) * presetOrbitVisualExtentScale;
            var wellClearance = Math.hypot(px - well.x, py - well.y) / wellExtent;
            if (effectiveGravityWellType(well) === 'white') {
              score += Math.min(4, wellClearance);
            } else if (wellClearance <= 1.02) {
              score -= 10000 * (1.02 - wellClearance);
            }
          }
          for (var ai = 0; ai < anchors.length; ai++) {
            if (ai === anchorIndex) continue;
            score += Math.min(4, Math.hypot(px - anchors[ai].x, py - anchors[ai].y) /
              anchors[ai].visualRadius);
          }
          if (score > bestScore) {
            bestScore = score;
            bestAngle = angle;
            bestRadius = radius;
          }
        }
        var bestUnitX = Math.cos(bestAngle);
        var bestUnitY = Math.sin(bestAngle);
        if (bestRadius < 4) {
          var padding = Math.max(4, (this.sizeA[i] || 1) + 1);
          this.posX[i] = padding + presetOrbitHash(i, this._presetOrbitSalt ^ 374761393) *
            Math.max(0, this.i.size.width - padding * 2);
          this.posY[i] = padding + presetOrbitHash(i, this._presetOrbitSalt ^ 668265263) *
            Math.max(0, this.i.size.height - padding * 2);
          this._presetOrbitAssignments[i] = -1;
          continue;
        }
        this.posX[i] = anchor.x + bestUnitX * bestRadius;
        this.posY[i] = anchor.y + bestUnitY * bestRadius;
        this._presetOrbitAssignments[i] = anchorIndex;
        var velocityMagnitude = Math.hypot(this.velX[i], this.velY[i]);
        if (velocityMagnitude > 0) {
          this.velX[i] = -bestUnitY * direction * velocityMagnitude;
          this.velY[i] = bestUnitX * direction * velocityMagnitude;
        }
      }
      this._syncObjectsFromSoA();
      return count;
    }),
    (b.prototype._stopStartupGravitySequence = function() {
      if (this._startupGravityIntroTimer != null) clearTimeout(this._startupGravityIntroTimer);
      if (this._startupGravityWellTimer != null) clearTimeout(this._startupGravityWellTimer);
      this._startupGravityIntroTimer = null;
      this._startupGravityWellTimer = null;
      this._startupGravityWellId = null;
      this._startupGravityState = 'stopped';
    }),
    (b.prototype._scheduleStartupGravityWellCycle = function() {
      if (this._destroyed || this._startupGravityState !== 'cycling' || !this._startupGravityWellId) return false;
      if (this._startupGravityWellTimer != null) clearTimeout(this._startupGravityWellTimer);
      this._startupGravityWellTimer = setTimeout(function() {
        this._startupGravityWellTimer = null;
        if (this._cycleStartupGravityWell()) this._scheduleStartupGravityWellCycle();
      }.bind(this), startupGravityWellCycleMs);
      return true;
    }),
    (b.prototype._cycleStartupGravityWell = function() {
      if (this._destroyed || this._startupGravityState !== 'cycling') return false;
      var well = this.getGravityWell(this._startupGravityWellId);
      if (!well) {
        this._stopStartupGravitySequence();
        return false;
      }
      well.type = well.type === 'black' ? 'white' : 'black';
      var defaults = this._gravityWellDefaults(well.type);
      well.strength = Math.abs(Number.isFinite(well.strength) ? well.strength : defaults.strength);
      well.innerColor = defaults.innerColor;
      well.outerColor = defaults.outerColor;
      this._gravityWellInfluenceSnapshots.delete(well.id);
      if (this.gravityWellInfoExpanded) this._refreshGravityWellInfluenceSnapshots([well]);
      this._emitGravityWellsChange();
      this._ensureAnimationLoop();
      return true;
    }),
    (b.prototype.finishStartupGravitySequence = function() {
      if (this._destroyed || this._startupGravityState !== 'waiting') return null;
      if (this._startupGravityIntroTimer != null) clearTimeout(this._startupGravityIntroTimer);
      this._startupGravityIntroTimer = null;
      var defaults = this._gravityWellDefaults('black');
      var useMobileRadius = !!(this._mobileLayoutMedia && this._mobileLayoutMedia.matches);
      var well = {
        id: 'gravity-well-' + this._nextGravityWellId++,
        type: 'black',
        x: this.i.size.width * 0.5,
        y: this.i.size.height * 0.5,
        radius: this._clampGravityWellRadius(useMobileRadius ? mobileGravityWellRadius : defaults.radius),
        strength: defaults.strength,
        innerColor: defaults.innerColor,
        outerColor: defaults.outerColor
      };
      this.gravityWells.push(well);
      this.options.gravityWellsEnabled = true;
      this._startupGravityWellId = well.id;
      this._startupGravityState = 'cycling';
      this._invalidateGravityWellPresetInfluence(true);
      this._emitGravityWellsChange();
      this._ensureAnimationLoop();
      this._scheduleStartupGravityWellCycle();
      return well;
    }),
    (b.prototype._startStartupGravitySequence = function() {
      if (this._destroyed || this._startupGravityState !== 'idle') return false;
      this._startupGravityState = 'waiting';
      this._gatherParticlesAt(this.i.size.width * 0.5, this.i.size.height * 0.5, true);
      var hero = document.querySelector('.center-text');
      if (!hero) {
        this.finishStartupGravitySequence();
        return true;
      }
      hero.addEventListener('animationend', function(event) {
        if (event.target === hero && event.animationName === 'hero-overlay-fade') {
          this.finishStartupGravitySequence();
        }
      }.bind(this));
      this._startupGravityIntroTimer = setTimeout(function() {
        this._startupGravityIntroTimer = null;
        this.finishStartupGravitySequence();
      }.bind(this), startupHeroDurationMs);
      return true;
    }),
    (b.prototype._clampGravityWellRadius = function(radius) {
      var min = this.options.gravityWellMinRadius || 24;
      var max = this.options.gravityWellMaxRadius || 500;
      return Math.max(min, Math.min(max, Number.isFinite(radius) ? radius : this.options.gravityWellRadius || 150));
    }),
    (b.prototype._updateGravityWellRadiusLabel = function() {
      var target = this.gravityWellDraft;
      if (!target && this._gravityWellDrag) target = this.getGravityWell(this._gravityWellDrag.id);
      var hasPosition = target && Number.isFinite(target.x) && Number.isFinite(target.y) && Number.isFinite(target.radius);
      if (!hasPosition) {
        if (this._gravityWellRadiusLabel) this._gravityWellRadiusLabel.style.display = 'none';
        return;
      }
      if (!this._gravityWellRadiusLabel) {
        var label = document.createElement('div');
        label.className = 'gravity-well-radius-label';
        label.setAttribute('aria-hidden', 'true');
        this.i.appendChild(label);
        this._gravityWellRadiusLabel = label;
      }
      var width = this.i.size.width;
      var height = this.i.size.height;
      var offset = Math.max(30, Math.min(90, target.radius * 0.3));
      this._gravityWellRadiusLabel.textContent = Math.round(target.radius) + ' px';
      this._gravityWellRadiusLabel.style.left = Math.max(34, Math.min(width - 34, target.x)) + 'px';
      this._gravityWellRadiusLabel.style.top = Math.max(18, Math.min(height - 18, target.y - offset)) + 'px';
      this._gravityWellRadiusLabel.style.display = 'block';
    }),
    (b.prototype._showGravityWellStrengthLabel = function(well) {
      if (!well) return;
      if (!this._gravityWellStrengthLabel) {
        var label = document.createElement('div');
        label.className = 'gravity-well-strength-label';
        label.setAttribute('aria-hidden', 'true');
        this.i.appendChild(label);
        this._gravityWellStrengthLabel = label;
      }
      var effectiveType = effectiveGravityWellType(well);
      var behavior = effectiveType === 'white' ? 'Repulsion' : 'Absorption';
      var formattedMagnitude = formatGravityWellMagnitude(well);
      var width = this.i.size.width;
      var height = this.i.size.height;
      var offset = Math.max(30, Math.min(90, well.radius * 0.3));
      this._gravityWellStrengthLabel.textContent = behavior + ' ' + formattedMagnitude;
      this._gravityWellStrengthLabel.dataset.force = effectiveType;
      this._gravityWellStrengthLabel.style.left = Math.max(54, Math.min(width - 54, well.x)) + 'px';
      this._gravityWellStrengthLabel.style.top = Math.max(18, Math.min(height - 18, well.y - offset)) + 'px';
      this._gravityWellStrengthLabel.style.visibility = 'visible';
      this._gravityWellStrengthLabel.classList.add('is-visible');
      if (this._gravityWellStrengthLabelTimer != null) clearTimeout(this._gravityWellStrengthLabelTimer);
      this._gravityWellStrengthLabelTimer = setTimeout(function() {
        this._gravityWellStrengthLabelTimer = null;
        if (this._gravityWellStrengthLabel) this._gravityWellStrengthLabel.classList.remove('is-visible');
      }.bind(this), 900);
    }),
    (b.prototype._hideGravityWellStrengthLabel = function() {
      if (this._gravityWellStrengthLabelTimer != null) clearTimeout(this._gravityWellStrengthLabelTimer);
      this._gravityWellStrengthLabelTimer = null;
      if (this._gravityWellStrengthLabel) {
        this._gravityWellStrengthLabel.classList.remove('is-visible');
        this._gravityWellStrengthLabel.style.visibility = 'hidden';
      }
    }),
    (b.prototype._emitGravityWellsChange = function() {
      if (this._gravityWellPresetTransaction) return;
      this._updateGravityWellRadiusLabel();
      var detail = {
        wells: this.gravityWells.map(function(well) { return Object.assign({}, well); }),
        selectedId: this.selectedGravityWellId,
        draft: this.gravityWellDraft ? Object.assign({}, this.gravityWellDraft) : null,
        enabled: this.options.gravityWellsEnabled !== false
      };
      window.dispatchEvent(new CustomEvent('particle-gravity-wells-change', { detail: detail }));
    }),
    (b.prototype._shouldAnimate = function() {
      return !!(this.options && (
        this.options.velocity !== 0 ||
        this._middleSpawnActive ||
        this._cursorCaptureActive ||
        (this.options.gravityWellsEnabled !== false && (this.gravityWells.length > 0 || this.gravityWellDraft))
      ));
    }),
	    (b.prototype._ensureAnimationLoop = function() {
	      if (this._destroyed || this._rafActive || this._rafId != null || typeof this.update !== 'function') return;
	      if (document.hidden) {
	        this._resumeOnVisible = true;
	        return;
	      }
	      this._resetSimulationClock(performance.now());
	      this._rafActive = true;
	      this._rafId = requestAnimationFrame(this.update);
	    }),
	    (b.prototype._cancelCursorCaptureHold = function() {
	      if (this._cursorCaptureHoldTimer != null) clearTimeout(this._cursorCaptureHoldTimer);
	      this._cursorCaptureHoldTimer = null;
	      this._cursorCapturePending = null;
	      if (this.canvas) this.canvas.classList.remove('cursor-capture-pending');
	    }),
	    (b.prototype._scheduleCursorCaptureHold = function(x, y) {
	      this._cancelCursorCaptureHold();
	      this._cursorCapturePending = { x: x, y: y };
	      if (this.canvas) this.canvas.classList.add('cursor-capture-pending');
	      this._cursorCaptureHoldTimer = setTimeout(function() {
	        this._cursorCaptureHoldTimer = null;
	        var pending = this._cursorCapturePending;
	        if (!pending) return;
	        this._startCursorCapture(pending.x, pending.y);
	      }.bind(this), 120);
	    }),
	    (b.prototype._startCursorCapture = function(x, y) {
	      this._cancelCursorCaptureHold();
	      if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
	      this._cursorCaptureActive = true;
	      this._cursorCapturePoint = { x: x, y: y };
	      this._cursorCaptureAppliedPoint = { x: x, y: y };
	      this.attractionForce = null;
	      this.repulsionForce = { x: x, y: y };
	      var radius = Math.max(0, Number.isFinite(this.options.gatherRadius) ? this.options.gatherRadius : 100);
	      var count = this.numParticles | 0;
	      var captured = new Uint8Array(count);
	      var radiusSq = radius * radius;
	      for (var i = 0; i < count; i++) {
	        var dx = this.posX[i] - x;
	        var dy = this.posY[i] - y;
	        if (dx * dx + dy * dy <= radiusSq) captured[i] = 1;
	      }
	      this._cursorCapturedParticles = captured;
	      if (this.p) { this.p.x = x; this.p.y = y; }
	      if (this.canvas) {
	        this.canvas.classList.remove('cursor-capture-pending');
	        this.canvas.classList.add('cursor-capture-active');
	      }
	      this._ensureAnimationLoop();
	      return true;
	    }),
	    (b.prototype._stopCursorCapture = function() {
	      var wasActive = this._cursorCaptureActive;
	      this._cancelCursorCaptureHold();
	      this._cursorCaptureActive = false;
	      this._cursorCapturePoint = null;
	      this._cursorCaptureAppliedPoint = null;
	      this._cursorCapturedParticles = null;
	      this._lastPrimaryEmptyDown = null;
	      if (this.canvas) this.canvas.classList.remove('cursor-capture-active');
	      this.repulsionForce = null;
	      return wasActive;
	    }),
	    (b.prototype._clearInteractivePointerForces = function(preserveMobilePointers) {
	      this._stopCursorCapture();
	      this._gatherActive = false;
	      this.attractionForce = null;
	      this.repulsionForce = null;
	      if (!preserveMobilePointers) this._resetMobileGesture(true);
	    }),
	    (b.prototype._cancelMobileHold = function() {
	      var state = this._mobileGesture;
	      if (!state || state.holdTimer == null) return;
	      clearTimeout(state.holdTimer);
	      state.holdTimer = null;
	    }),
	    (b.prototype._resetMobileGesture = function(stopWellDrag, keepStrengthLabel) {
	      var interactionWellId = this._mobileGesture ? this._mobileGesture.wellId : null;
	      this._cancelMobileHold();
	      if (stopWellDrag && this._gravityWellDrag) this._stopGravityWellDrag();
	      if (!keepStrengthLabel) this._hideGravityWellStrengthLabel();
	      if (this._activePointers) this._activePointers.clear();
	      this.attractionForce = null;
	      this.repulsionForce = null;
	      this._mobileGesture = {
	        mode: 'idle',
	        primaryId: null,
	        secondaryId: null,
	        wellId: null,
	        firstDownTime: 0,
	        maxPointers: 0,
	        tapCandidate: false,
	        holdTimer: null,
	        adjustStartX: 0,
	        adjustStartY: 0,
	        adjustStartRadius: 0,
	        adjustStartStrength: 0,
	        strengthStartY: 0,
	        strengthStart: 0
	      };
	      if (interactionWellId && this._clearTransientGravityWellSelection(interactionWellId)) {
	        this._emitGravityWellsChange();
	      }
	    }),
	    (b.prototype._updateMobileForces = function() {
	      var state = this._mobileGesture;
	      var count = this._activePointers ? this._activePointers.size : 0;
	      if (!state || state.mode !== 'canvas-force' || count === 0) {
	        this.attractionForce = null;
	        this.repulsionForce = null;
	        return;
	      }
	      var sumX = 0;
	      var sumY = 0;
	      var first = null;
	      this._activePointers.forEach(function(pointer) {
	        if (!first) first = pointer;
	        sumX += pointer.x;
	        sumY += pointer.y;
	      });
	      if (count === 1) {
	        // The legacy channel names are opposite to their physical direction.
	        if (!this.repulsionForce) this.repulsionForce = { x: first.x, y: first.y };
	        this.repulsionForce.x = first.x;
	        this.repulsionForce.y = first.y;
	        this.attractionForce = null;
	        this.p.x = first.x;
	        this.p.y = first.y;
	        return;
	      }
	      var centroidX = sumX / count;
	      var centroidY = sumY / count;
	      if (!this.attractionForce) this.attractionForce = { x: centroidX, y: centroidY };
	      this.attractionForce.x = centroidX;
	      this.attractionForce.y = centroidY;
	      this.repulsionForce = null;
	      this.p.x = centroidX;
	      this.p.y = centroidY;
	    }),
	    (b.prototype._scheduleMobileWellStrength = function() {
	      var state = this._mobileGesture;
	      this._cancelMobileHold();
	      state.holdTimer = setTimeout(function() {
	        if (!this._mobileGesture || this._mobileGesture !== state || state.mode !== 'well-pending' ||
	            this._activePointers.size !== 1) return;
	        var pointer = this._activePointers.get(state.primaryId);
	        var well = this.getGravityWell(state.wellId);
	        if (!pointer || !well) return;
	        var dx = pointer.x - pointer.startX;
	        var dy = pointer.y - pointer.startY;
	        if (dx * dx + dy * dy > 100) return;
	        state.mode = 'well-strength';
	        state.holdTimer = null;
	        state.strengthStartY = pointer.y;
	        state.strengthStart = Number.isFinite(well.strength) ? well.strength : 0;
	        this._showGravityWellStrengthLabel(well);
	      }.bind(this), 700);
	    }),
	    (b.prototype._handleMobilePointerDown = function(evt) {
	      var pos = this._mapToLogicalCanvas(evt);
	      var now = performance.now();
	      var state = this._mobileGesture;
	      if (!state) {
	        this._resetMobileGesture(false);
	        state = this._mobileGesture;
	      }
	      this._activePointers.set(evt.pointerId, {
	        x: pos.x,
	        y: pos.y,
	        startX: pos.x,
	        startY: pos.y,
	        downTime: now
	      });
	      state.maxPointers = Math.max(state.maxPointers, this._activePointers.size);
	      this._gravityPointer = pos;
	      this._gravityPointerInsideCanvas = true;
	      if (this.gravityWellDraft) {
	        this._handleGravityWellPointerDown(pos.x, pos.y, evt.pointerId, evt.pointerType, false);
	        state = this._mobileGesture;
	        this._activePointers.set(evt.pointerId, {
	          x: pos.x,
	          y: pos.y,
	          startX: pos.x,
	          startY: pos.y,
	          downTime: now
	        });
	        state.mode = 'well-placement';
	        state.primaryId = evt.pointerId;
	        state.firstDownTime = now;
	        state.maxPointers = 1;
	        return true;
	      }

	      if (state.mode === 'idle') {
	        var hit = this._hitTestGravityWell(pos.x, pos.y);
	        if (hit) {
	          this._selectTransientGravityWellState(hit.id);
	          state.mode = 'well-pending';
	          state.primaryId = evt.pointerId;
	          state.wellId = hit.id;
	          state.firstDownTime = now;
	          this._emitGravityWellsChange();
	          this._scheduleMobileWellStrength();
	          return true;
	        }
	        state.mode = 'canvas-force';
	        state.primaryId = evt.pointerId;
	        state.firstDownTime = now;
	        state.tapCandidate = true;
	        this._updateMobileForces();
	        return true;
	      }

	      if (state.mode === 'well-pending' || state.mode === 'well-move' || state.mode === 'well-strength') {
	        if (this._activePointers.size === 2) {
	          this._cancelMobileHold();
	          var primary = this._activePointers.get(state.primaryId);
	          var well = this.getGravityWell(state.wellId);
	          if (!primary || !well) return true;
	          if (!this._gravityWellDrag) {
	            this._startGravityWellDrag(well, primary.startX, primary.startY, state.primaryId);
	          }
	          state.mode = 'well-adjust';
	          state.secondaryId = evt.pointerId;
	          state.adjustStartX = pos.x;
	          state.adjustStartY = pos.y;
	          state.adjustStartRadius = well.radius;
	          state.adjustStartStrength = Number.isFinite(well.strength) ? well.strength : 0;
	          return true;
	        }
	        if (state.mode !== 'well-strength') {
	          this._cancelMobileHold();
	          state.mode = 'well-move';
	        }
	        return true;
	      }

	      if (state.mode === 'canvas-force') {
	        if (this._activePointers.size === 3 && now - state.firstDownTime <= 180 && state.tapCandidate) {
	          state.mode = 'three-tap';
	          this.attractionForce = null;
	          this.repulsionForce = null;
	        } else {
	          if (this._activePointers.size > 3) state.tapCandidate = false;
	          this._updateMobileForces();
	        }
	        return true;
	      }

	      if (state.mode === 'three-tap') {
	        state.tapCandidate = false;
	        state.mode = 'canvas-force';
	        this._updateMobileForces();
	      }
	      return true;
	    }),
	    (b.prototype._handleMobilePointerMove = function(evt) {
	      if (!this._activePointers || !this._activePointers.has(evt.pointerId)) return false;
	      var pointer = this._activePointers.get(evt.pointerId);
	      var pos = this._mapToLogicalCanvas(evt);
	      pointer.x = pos.x;
	      pointer.y = pos.y;
	      this._gravityPointer = pos;
	      var state = this._mobileGesture;
	      var movedX = pointer.x - pointer.startX;
	      var movedY = pointer.y - pointer.startY;
	      var movedSq = movedX * movedX + movedY * movedY;

	      if (state.mode === 'canvas-force') {
	        if (movedSq > 144) state.tapCandidate = false;
	        this._updateMobileForces();
	        return true;
	      }
	      if (state.mode === 'three-tap') {
	        if (movedSq > 144) {
	          state.tapCandidate = false;
	          state.mode = 'canvas-force';
	          this._updateMobileForces();
	        }
	        return true;
	      }
	      if (state.mode === 'well-pending' && evt.pointerId === state.primaryId) {
	        if (movedSq <= 100) return true;
	        this._cancelMobileHold();
	        var pendingWell = this.getGravityWell(state.wellId);
	        if (!pendingWell) return true;
	        this._startGravityWellDrag(pendingWell, pointer.startX, pointer.startY, state.primaryId);
	        state.mode = 'well-move';
	        this._handleGravityWellPointerMove(pos.x, pos.y, evt.pointerType, false);
	        return true;
	      }
	      if (state.mode === 'well-placement' && evt.pointerId === state.primaryId) {
	        this._handleGravityWellPointerMove(pos.x, pos.y, evt.pointerType, false);
	        return true;
	      }
	      if (state.mode === 'well-move' && evt.pointerId === state.primaryId) {
	        var movingWell = this.getGravityWell(state.wellId);
	        if (movingWell && !this._gravityWellDrag) {
	          this._startGravityWellDrag(movingWell, pointer.startX, pointer.startY, state.primaryId);
	        }
	        this._handleGravityWellPointerMove(pos.x, pos.y, evt.pointerType, false);
	        return true;
	      }
	      if (state.mode === 'well-adjust') {
	        var primary = this._activePointers.get(state.primaryId);
	        var secondary = this._activePointers.get(state.secondaryId);
	        var well = this.getGravityWell(state.wellId);
	        if (!primary || !secondary || !well) return true;
	        if (evt.pointerId === state.primaryId) {
	          this._handleGravityWellPointerMove(primary.x, primary.y, evt.pointerType, false);
	        }
	        var radiusDelta = mobileWellAxisDelta(state.adjustStartY - secondary.y);
	        var strengthDelta = mobileWellAxisDelta(secondary.x - state.adjustStartX);
	        var strengthSign = state.adjustStartStrength < 0 ? -1 : 1;
	        var strengthMagnitude = Math.max(0, Math.min(100,
	          Math.abs(state.adjustStartStrength) +
	          Math.round(strengthDelta / mobileWellStrengthPixelsPerStep) * 0.5));
	        var nextRadius = this._clampGravityWellRadius(state.adjustStartRadius + radiusDelta);
	        var nextStrength = strengthSign * strengthMagnitude;
	        if (nextRadius !== well.radius || nextStrength !== well.strength) {
	          this.updateGravityWell(well.id, { radius: nextRadius, strength: nextStrength });
	          if (strengthDelta !== 0) this._showGravityWellStrengthLabel(well);
	        }
	        return true;
	      }
	      if (state.mode === 'well-strength' && evt.pointerId === state.primaryId) {
	        var strengthWell = this.getGravityWell(state.wellId);
	        if (!strengthWell) return true;
	        var sign = state.strengthStart < 0 ? -1 : 1;
	        var magnitude = Math.max(0, Math.min(100,
	          Math.abs(state.strengthStart) + Math.round((state.strengthStartY - pos.y) / 6) * 0.5));
	        this.updateGravityWell(strengthWell.id, { strength: sign * magnitude });
	        this._showGravityWellStrengthLabel(strengthWell);
	        return true;
	      }
	      return true;
	    }),
	    (b.prototype._handleMobilePointerUp = function(evt) {
	      if (!this._activePointers || !this._activePointers.has(evt.pointerId)) return false;
	      var state = this._mobileGesture;
	      var pointer = this._activePointers.get(evt.pointerId);
	      var pos = this._mapToLogicalCanvas(evt);
	      pointer.x = pos.x;
	      pointer.y = pos.y;

	      if (state.mode === 'three-tap') {
	        var movedX = pointer.x - pointer.startX;
	        var movedY = pointer.y - pointer.startY;
	        if (movedX * movedX + movedY * movedY > 144) state.tapCandidate = false;
	        this._activePointers.delete(evt.pointerId);
	        if (this._activePointers.size === 0) {
	          var validTap = state.tapCandidate && state.maxPointers === 3 &&
	            performance.now() - state.firstDownTime <= 350;
	          this._resetMobileGesture(false);
	          if (validTap) window.dispatchEvent(new CustomEvent('particle-mobile-randomize'));
	        }
	        return true;
	      }
	      if (state.mode === 'canvas-force') {
	        this._activePointers.delete(evt.pointerId);
	        if (this._activePointers.size === 0) this._resetMobileGesture(false);
	        else this._updateMobileForces();
	        return true;
	      }
	      if (state.mode === 'well-placement') {
	        this._handleGravityWellPointerUp(pos.x, pos.y, evt.pointerId, evt.pointerType, false);
	        this._resetMobileGesture(true);
	        return true;
	      }
	      if (state.mode === 'well-adjust' && evt.pointerId === state.secondaryId) {
	        this._activePointers.delete(evt.pointerId);
	        state.secondaryId = null;
	        state.mode = 'well-move';
	        return true;
	      }
	      if (state.mode === 'well-move' && evt.pointerId === state.primaryId && this._gravityWellDrag) {
	        this._handleGravityWellPointerMove(pos.x, pos.y, evt.pointerType, false);
	      }
	      var keepStrengthLabel = state.mode === 'well-strength';
	      if (keepStrengthLabel) {
	        var strengthWell = this.getGravityWell(state.wellId);
	        if (strengthWell) this._showGravityWellStrengthLabel(strengthWell);
	      }
	      this._resetMobileGesture(true, keepStrengthLabel);
	      return true;
	    }),
	    (b.prototype._handleMobilePointerCancel = function(evt) {
	      if (!this._activePointers || !this._activePointers.has(evt.pointerId)) return false;
	      if (this._mobileGesture && this._mobileGesture.mode === 'well-placement') {
	        this.cancelGravityWellPlacement();
	        return true;
	      }
	      this._resetMobileGesture(true);
	      return true;
	    }),
	    (b.prototype._clearObjectSelectionState = function() {
	      this._stopObjectSelectionDrag();
	      var hadSelection = !!(this.selectedGravityWellId ||
	        (this.selectedGravityWellIds && this.selectedGravityWellIds.size) ||
	        (this.selectedParticleIndices && this.selectedParticleIndices.size));
	      this.selectedGravityWellId = null;
	      if (this.selectedGravityWellIds) this.selectedGravityWellIds.clear();
	      if (this.selectedParticleIndices) this.selectedParticleIndices.clear();
	      this._selectionSummaryVisible = false;
	      this._clearSelectionOverlay();
	      return hadSelection;
	    }),
	    (b.prototype.clearObjectSelection = function() {
	      var changed = this._clearObjectSelectionState();
	      if (changed) this._emitGravityWellsChange();
	      return changed;
	    }),
	    (b.prototype._selectSingleGravityWellState = function(id) {
	      var selectedId = this.getGravityWell(id) ? id : null;
	      this.selectedGravityWellId = selectedId;
	      if (this.selectedGravityWellIds) {
	        this.selectedGravityWellIds.clear();
	        if (selectedId) this.selectedGravityWellIds.add(selectedId);
	      }
	      if (this.selectedParticleIndices) this.selectedParticleIndices.clear();
	      this._selectionSummaryVisible = false;
	      this._clearSelectionOverlay();
	      return selectedId;
	    }),
	    (b.prototype._selectTransientGravityWellState = function(id) {
	      var selectedId = this.getGravityWell(id) ? id : null;
	      this.selectedGravityWellId = selectedId;
	      if (this.selectedGravityWellIds) this.selectedGravityWellIds.clear();
	      if (this.selectedParticleIndices) this.selectedParticleIndices.clear();
	      this._selectionSummaryVisible = false;
	      this._clearSelectionOverlay();
	      return selectedId;
	    }),
	    (b.prototype._clearTransientGravityWellSelection = function(id) {
	      if (!id || this.selectedGravityWellId !== id ||
	          (this.selectedGravityWellIds && this.selectedGravityWellIds.has(id))) return false;
	      this.selectedGravityWellId = null;
	      this._clearSelectionOverlay();
	      return true;
	    }),
	    (b.prototype._ensureSelectionMarquee = function() {
	      if (this._selectionMarqueeElement) return this._selectionMarqueeElement;
	      var marquee = document.createElement('div');
	      marquee.className = 'particle-selection-marquee';
	      marquee.setAttribute('aria-hidden', 'true');
	      marquee.style.display = 'none';
	      this.i.appendChild(marquee);
	      this._selectionMarqueeElement = marquee;
	      return marquee;
	    }),
	    (b.prototype._selectionRectangle = function(state) {
	      var width = this.i && this.i.size ? this.i.size.width : 0;
	      var height = this.i && this.i.size ? this.i.size.height : 0;
	      var startX = Math.max(0, Math.min(width, state.startX));
	      var startY = Math.max(0, Math.min(height, state.startY));
	      var currentX = Math.max(0, Math.min(width, state.currentX));
	      var currentY = Math.max(0, Math.min(height, state.currentY));
	      return {
	        left: Math.min(startX, currentX),
	        top: Math.min(startY, currentY),
	        right: Math.max(startX, currentX),
	        bottom: Math.max(startY, currentY),
	        width: Math.abs(currentX - startX),
	        height: Math.abs(currentY - startY)
	      };
	    }),
	    (b.prototype._paintSelectionMarquee = function() {
	      var state = this._selectionMarqueeState;
	      if (!state) return;
	      var rect = this._selectionRectangle(state);
	      var marquee = this._ensureSelectionMarquee();
	      marquee.style.left = rect.left + 'px';
	      marquee.style.top = rect.top + 'px';
	      marquee.style.width = rect.width + 'px';
	      marquee.style.height = rect.height + 'px';
	      marquee.style.display = rect.width >= 2 || rect.height >= 2 ? 'block' : 'none';
	    }),
	    (b.prototype._beginObjectSelection = function(x, y) {
	      if (!Number.isFinite(x) || !Number.isFinite(y) || this.gravityWellDraft) return false;
	      this._clearInteractivePointerForces();
	      this._stopGravityWellDrag();
	      this._clearObjectSelectionState();
	      this._selectionMarqueeState = { startX: x, startY: y, currentX: x, currentY: y };
	      if (this.canvas) this.canvas.classList.add('object-selection-active');
	      this._paintSelectionMarquee();
	      this._emitGravityWellsChange();
	      return true;
	    }),
	    (b.prototype._updateObjectSelection = function(x, y) {
	      var state = this._selectionMarqueeState;
	      if (!state || !Number.isFinite(x) || !Number.isFinite(y)) return false;
	      state.currentX = x;
	      state.currentY = y;
	      if (this.p) { this.p.x = x; this.p.y = y; }
	      this._gravityPointer = { x: x, y: y };
	      this._paintSelectionMarquee();
	      return true;
	    }),
	    (b.prototype._finishObjectSelection = function(x, y) {
	      if (!this._selectionMarqueeState) return null;
	      this._updateObjectSelection(x, y);
	      var rect = this._selectionRectangle(this._selectionMarqueeState);
	      var particles = new Set();
	      var wells = new Set();
	      for (var i = 0; i < (this.numParticles | 0); i++) {
	        var particleX = this.posX ? this.posX[i] : this.o[i].x;
	        var particleY = this.posY ? this.posY[i] : this.o[i].y;
	        if (particleX >= rect.left && particleX <= rect.right &&
	            particleY >= rect.top && particleY <= rect.bottom) particles.add(i);
	      }
	      if (this.options.gravityWellsEnabled !== false) {
	        for (var j = 0; j < this.gravityWells.length; j++) {
	          var well = this.gravityWells[j];
	          if (well.x >= rect.left && well.x <= rect.right &&
	              well.y >= rect.top && well.y <= rect.bottom) wells.add(well.id);
	        }
	      }
	      this.selectedParticleIndices = particles;
	      this.selectedGravityWellIds = wells;
	      this.selectedGravityWellId = wells.size ? wells.values().next().value : null;
	      this._selectionSummaryVisible = particles.size + wells.size > 0;
	      this._selectionMarqueeState = null;
	      if (this._selectionMarqueeElement) this._selectionMarqueeElement.style.display = 'none';
	      if (this.canvas) this.canvas.classList.remove('object-selection-active');
	      this._emitGravityWellsChange();
	      this._ensureAnimationLoop();
	      var result = { particles: particles.size, wells: wells.size };
	      window.dispatchEvent(new CustomEvent('particle-object-selection', { detail: result }));
	      return result;
	    }),
	    (b.prototype._cancelObjectSelection = function() {
	      if (!this._selectionMarqueeState) return false;
	      this._selectionMarqueeState = null;
	      if (this._selectionMarqueeElement) this._selectionMarqueeElement.style.display = 'none';
	      if (this.canvas) this.canvas.classList.remove('object-selection-active');
	      return true;
	    }),
	    (b.prototype.selectAllObjects = function() {
	      if (this.gravityWellDraft) this.cancelGravityWellPlacement();
	      this._stopObjectSelectionDrag();
	      var particles = new Set();
	      var wells = new Set();
	      for (var i = 0; i < (this.numParticles | 0); i++) particles.add(i);
	      if (this.options.gravityWellsEnabled !== false) {
	        for (var j = 0; j < this.gravityWells.length; j++) wells.add(this.gravityWells[j].id);
	      }
	      this.selectedParticleIndices = particles;
	      this.selectedGravityWellIds = wells;
	      this.selectedGravityWellId = wells.size ? wells.values().next().value : null;
	      this._emitGravityWellsChange();
	      this._ensureAnimationLoop();
	      return { particles: particles.size, wells: wells.size };
	    }),
	    (b.prototype._captureObjectSelectionReferences = function() {
	      var particles = [];
	      if (this.selectedParticleIndices) {
	        this.selectedParticleIndices.forEach(function(index) {
	          if (index >= 0 && index < this.numParticles) particles.push(this.o[index]);
	        }, this);
	      }
	      var wellIds = new Set(this.selectedGravityWellIds || []);
	      if (this.selectedGravityWellId) wellIds.add(this.selectedGravityWellId);
	      return {
	        particles: particles,
	        wellIds: Array.from(wellIds).filter(function(id) { return !!this.getGravityWell(id); }, this),
	        primaryWellId: this.selectedGravityWellId
	      };
	    }),
	    (b.prototype._restoreObjectSelectionReferences = function(selection) {
	      selection = selection || { particles: [], wellIds: [], primaryWellId: null };
	      var particleIndices = new Map();
	      for (var i = 0; i < this.numParticles; i++) particleIndices.set(this.o[i], i);
	      var selectedParticles = new Set();
	      (selection.particles || []).forEach(function(particle) {
	        var index = particleIndices.get(particle);
	        if (Number.isInteger(index)) selectedParticles.add(index);
	      });
	      var selectedWells = new Set();
	      (selection.wellIds || []).forEach(function(id) {
	        if (this.getGravityWell(id)) selectedWells.add(id);
	      }, this);
	      this.selectedParticleIndices = selectedParticles;
	      this.selectedGravityWellIds = selectedWells;
	      this.selectedGravityWellId = selection.primaryWellId && selectedWells.has(selection.primaryWellId)
	        ? selection.primaryWellId
	        : (selectedWells.size ? selectedWells.values().next().value : null);
	      this._selectionSummaryVisible = false;
      if (!selectedParticles.size && !selectedWells.size) this._clearSelectionOverlay();
	    }),
	    (b.prototype._pushObjectSelectionUndo = function(entry) {
	      if (!this._selectionUndoStack) this._selectionUndoStack = [];
	      this._selectionUndoStack.push(entry);
	      if (this._selectionUndoStack.length > 50) this._selectionUndoStack.shift();
	    }),
	    (b.prototype.deleteObjectSelection = function() {
	      var selectedParticles = this.selectedParticleIndices || new Set();
	      var selectedWells = new Set(this.selectedGravityWellIds || []);
	      if (this.selectedGravityWellId) selectedWells.add(this.selectedGravityWellId);
	      var particleCount = 0;
	      selectedParticles.forEach(function(index) {
	        if (index >= 0 && index < this.numParticles) particleCount++;
	      }, this);
	      var wellCount = 0;
	      selectedWells.forEach(function(id) {
	        if (this.getGravityWell(id)) wellCount++;
	      }, this);
	      if (!particleCount && !wellCount) return null;
	      var undoEntry = {
	        type: 'delete',
	        particles: [],
	        wells: [],
	        selection: this._captureObjectSelectionReferences()
	      };
          if (wellCount) {
            undoEntry.preset = this._captureGravityWellPresetOwnership();
            this._detachGravityWellPreset();
          }

	      if (particleCount) {
	        this._syncObjectsFromSoA();
	        selectedParticles.forEach(function(index) {
	          if (index < 0 || index >= this.numParticles) return;
	          var particle = this.o[index];
	          undoEntry.particles.push({
	            index: index,
	            particle: particle,
	            state: {
	              x: particle.x,
	              y: particle.y,
	              velocityX: particle.velocity.x,
	              velocityY: particle.velocity.y,
	              size: particle.size,
	              hue: particle.hue,
	              particleColor: particle.particleColor
	            }
	          });
	        }, this);
	        this.o = this.o.slice(0, this.numParticles).filter(function(particle, index) {
	          return !selectedParticles.has(index);
	        });
	        for (var i = 0; i < this.o.length; i++) this.o[i].index = i;
	        this._initSoAFromObjects(this.o.length);
	        if (this.p) this.p.index = this.numParticles;
	        this.initGrid();
	        if (this.performanceMonitor && this.performanceMonitor.setParticleCount) {
	          this.performanceMonitor.setParticleCount(this.numParticles);
	        }
	        window.dispatchEvent(new CustomEvent('particle-count-change', {
	          detail: { count: this.numParticles }
	        }));
	      }
	      if (wellCount) {
	        if (this._startupGravityWellId && selectedWells.has(this._startupGravityWellId)) {
	          this._stopStartupGravitySequence();
	        }
	        for (var wellIndex = 0; wellIndex < this.gravityWells.length; wellIndex++) {
	          var selectedWell = this.gravityWells[wellIndex];
	          if (selectedWells.has(selectedWell.id)) {
	            undoEntry.wells.push({ index: wellIndex, well: selectedWell, state: Object.assign({}, selectedWell) });
	          }
	        }
	        for (var j = this.gravityWells.length - 1; j >= 0; j--) {
	          if (selectedWells.has(this.gravityWells[j].id)) this.gravityWells.splice(j, 1);
	        }
	      }
	      this._pushObjectSelectionUndo(undoEntry);
	      this._clearObjectSelectionState();
	      this._emitGravityWellsChange();
	      this._ensureAnimationLoop();
	      return { particles: particleCount, wells: wellCount };
	    }),
	    (b.prototype.undoObjectSelection = function() {
          this._finishGravityWellPresetAdjustment();
	      var stack = this._selectionUndoStack;
	      if (!stack || !stack.length) return null;
	      var entry = stack.pop();
          if (entry.type === 'gravity-preset') {
            this._gravityWellPresetTransaction = true;
            try {
              this._cancelGravityWellPresetInteraction();
              this.gravityWells = entry.wells.map(function(well) { return Object.assign({}, well); });
              this.activeGravityWellPreset = entry.preset.active ? Object.assign({}, entry.preset.active) : null;
              this.lastGravityWellPresetId = entry.preset.lastId;
              this._gravityWellPresetUsesRecommendedMotion = entry.preset.usesRecommendedMotion === true;
              this.options.gravityWellsEnabled = entry.enabled;
              if (entry.motion) {
                Object.assign(this.options, entry.motion);
                this.gravityWellAccelerationCapped = entry.motion.gravityWellAccelerationCapped;
                this.gravityWellAccelerationLimit = entry.motion.gravityWellAccelerationLimit;
              }
              if (entry.viewport.width !== this.i.size.width || entry.viewport.height !== this.i.size.height) {
                this._reflowGravityWellPreset(false);
              } else if (this.activeGravityWellPreset) {
                this._rebuildPresetOrbitAnchors();
              } else {
                this._clearPresetOrbitState();
              }
              if (entry.startupWellId && this.getGravityWell(entry.startupWellId)) {
                this._startupGravityWellId = entry.startupWellId;
                this._startupGravityState = 'cycling';
                this._scheduleStartupGravityWellCycle();
              }
              this._restoreObjectSelectionReferences(entry.selection);
              this._invalidateGravityWellPresetInfluence(true);
            } finally { this._gravityWellPresetTransaction = false; }
            this._emitGravityWellsChange();
            this._ensureAnimationLoop();
            return { particles: 0, wells: this.gravityWells.length, action: 'preset' };
          }
	      var particleCount = 0;
	      var wellCount = 0;
	      var particleChanged = false;

	      if (entry.type === 'paste') {
	        if (entry.particles.length) {
	          this._syncObjectsFromSoA();
	          var pastedParticles = new Set(entry.particles);
	          var beforeParticleCount = this.numParticles;
	          this.o = this.o.slice(0, this.numParticles).filter(function(particle) {
	            return !pastedParticles.has(particle);
	          });
	          particleCount = beforeParticleCount - this.o.length;
	          particleChanged = particleCount > 0;
	        }
	        if (entry.wellIds.length) {
	          var pastedWellIds = new Set(entry.wellIds);
	          for (var pastedWellIndex = this.gravityWells.length - 1; pastedWellIndex >= 0; pastedWellIndex--) {
	            if (!pastedWellIds.has(this.gravityWells[pastedWellIndex].id)) continue;
	            this.gravityWells.splice(pastedWellIndex, 1);
	            wellCount++;
	          }
	        }
	      } else if (entry.type === 'delete') {
	        if (entry.particles.length) {
	          this._syncObjectsFromSoA();
	          var currentParticles = new Set(this.o.slice(0, this.numParticles));
	          entry.particles.slice().sort(function(a, b) { return a.index - b.index; }).forEach(function(deleted) {
	            if (currentParticles.has(deleted.particle)) return;
	            var particle = deleted.particle;
	            var state = deleted.state;
	            particle.x = state.x;
	            particle.y = state.y;
	            particle.velocity.x = state.velocityX;
	            particle.velocity.y = state.velocityY;
	            particle.size = state.size;
	            particle.hue = state.hue;
	            particle.particleColor = state.particleColor;
	            this.o.splice(Math.max(0, Math.min(this.o.length, deleted.index)), 0, particle);
	            currentParticles.add(particle);
	            particleCount++;
	          }, this);
	          particleChanged = particleCount > 0;
	        }
	        if (entry.wells.length) {
	          entry.wells.slice().sort(function(a, b) { return a.index - b.index; }).forEach(function(deleted) {
	            if (this.getGravityWell(deleted.state.id)) return;
	            Object.assign(deleted.well, deleted.state);
	            this.gravityWells.splice(Math.max(0, Math.min(this.gravityWells.length, deleted.index)), 0, deleted.well);
	            wellCount++;
	          }, this);
	        }
	      }

	      if (particleChanged) {
	        for (var i = 0; i < this.o.length; i++) this.o[i].index = i;
	        this._initSoAFromObjects(this.o.length);
	        if (this.p) this.p.index = this.numParticles;
	        this.initGrid();
	        if (this.performanceMonitor && this.performanceMonitor.setParticleCount) {
	          this.performanceMonitor.setParticleCount(this.numParticles);
	        }
	        window.dispatchEvent(new CustomEvent('particle-count-change', {
	          detail: { count: this.numParticles }
	        }));
	      }
	      this._restoreObjectSelectionReferences(entry.selection);
          if (entry.preset) this._restoreGravityWellPresetOwnership(entry.preset);
	      this._emitGravityWellsChange();
	      this._ensureAnimationLoop();
	      return { particles: particleCount, wells: wellCount, action: entry.type };
	    }),
	    (b.prototype._hitTestSelectedObject = function(x, y) {
	      if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
	      var selectedWells = this.selectedGravityWellIds || new Set();
	      for (var i = this.gravityWells.length - 1; i >= 0; i--) {
	        var well = this.gravityWells[i];
	        if (!selectedWells.has(well.id)) continue;
	        var wellRadius = Math.max(1, well.radius);
	        var normalizedX = (x - well.x) / (wellRadius * 1.5);
	        var normalizedY = (y - well.y) / (wellRadius * 0.48);
	        if (normalizedX * normalizedX + normalizedY * normalizedY <= 1) return true;
	      }
	      var hit = false;
	      if (this.selectedParticleIndices) {
	        this.selectedParticleIndices.forEach(function(index) {
	          if (hit || index < 0 || index >= this.numParticles) return;
	          var particle = this.o[index];
	          var particleX = this.posX ? this.posX[index] : particle.x;
	          var particleY = this.posY ? this.posY[index] : particle.y;
	          var radius = Math.max(8, (particle.size || this.options.particleSize || 2) + 5);
	          var dx = x - particleX;
	          var dy = y - particleY;
	          if (dx * dx + dy * dy <= radius * radius) hit = true;
	        }, this);
	      }
	      return hit;
	    }),
	    (b.prototype._beginObjectSelectionDrag = function(x, y) {
	      var selectionCount = (this.selectedParticleIndices ? this.selectedParticleIndices.size : 0) +
	        (this.selectedGravityWellIds ? this.selectedGravityWellIds.size : 0);
	      if (selectionCount < 2) return false;
	      if (!this._hitTestSelectedObject(x, y)) return false;
	      var particles = [];
	      var wells = [];
	      var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
	      this.selectedParticleIndices.forEach(function(index) {
	        if (index < 0 || index >= this.numParticles) return;
	        var particleX = this.posX ? this.posX[index] : this.o[index].x;
	        var particleY = this.posY ? this.posY[index] : this.o[index].y;
	        particles.push({ index: index, x: particleX, y: particleY });
	        minX = Math.min(minX, particleX); maxX = Math.max(maxX, particleX);
	        minY = Math.min(minY, particleY); maxY = Math.max(maxY, particleY);
	      }, this);
	      this.selectedGravityWellIds.forEach(function(id) {
	        var well = this.getGravityWell(id);
	        if (!well) return;
	        wells.push({ id: id, x: well.x, y: well.y });
	        minX = Math.min(minX, well.x); maxX = Math.max(maxX, well.x);
	        minY = Math.min(minY, well.y); maxY = Math.max(maxY, well.y);
	      }, this);
	      if (!particles.length && !wells.length) return false;
	      this._clearInteractivePointerForces();
	      this._stopGravityWellDrag();
	      this._clearGravityWellSnapState();
	      var primaryWellId = this.selectedGravityWellId && wells.some(function(well) {
	        return well.id === this.selectedGravityWellId;
	      }, this)
	        ? this.selectedGravityWellId
	        : (wells.length ? wells[0].id : null);
	      this._objectSelectionDrag = {
	        startX: x,
	        startY: y,
	        minX: minX,
	        maxX: maxX,
	        minY: minY,
	        maxY: maxY,
	        particles: particles,
	        wells: wells,
	        primaryWellId: primaryWellId
	      };
	      this._lastPrimaryEmptyDown = null;
	      if (this.canvas) this.canvas.classList.add('object-selection-dragging');
	      return true;
	    }),
	    (b.prototype._updateObjectSelectionDrag = function(x, y, bypassSnap, inputKind) {
	      var drag = this._objectSelectionDrag;
	      if (!drag || !Number.isFinite(x) || !Number.isFinite(y)) return false;
	      var deltaX = Math.max(-drag.minX, Math.min(this.i.size.width - drag.maxX, x - drag.startX));
	      var deltaY = Math.max(-drag.minY, Math.min(this.i.size.height - drag.maxY, y - drag.startY));
	      if (drag.primaryWellId) {
	        var primarySnapshot = drag.wells.find(function(well) { return well.id === drag.primaryWellId; });
	        if (primarySnapshot) {
	          var excludedIds = new Set(drag.wells.map(function(well) { return well.id; }));
	          var snapped = this._resolveGravityWellSnappedPosition(
	            primarySnapshot.x + deltaX,
	            primarySnapshot.y + deltaY,
	            excludedIds,
	            inputKind || 'mouse',
	            bypassSnap
	          );
	          deltaX = Math.max(-drag.minX, Math.min(this.i.size.width - drag.maxX, snapped.x - primarySnapshot.x));
	          deltaY = Math.max(-drag.minY, Math.min(this.i.size.height - drag.maxY, snapped.y - primarySnapshot.y));
	        }
	      }
	      for (var i = 0; i < drag.particles.length; i++) {
	        var particle = drag.particles[i];
	        var nextX = particle.x + deltaX;
	        var nextY = particle.y + deltaY;
	        this.posX[particle.index] = nextX;
	        this.posY[particle.index] = nextY;
	        this.o[particle.index].x = nextX;
	        this.o[particle.index].y = nextY;
	      }
	      for (var j = 0; j < drag.wells.length; j++) {
	        var wellSnapshot = drag.wells[j];
	        var well = this.getGravityWell(wellSnapshot.id);
	        if (!well) continue;
            if (well.x !== wellSnapshot.x + deltaX || well.y !== wellSnapshot.y + deltaY) this._detachGravityWellPreset();
	        well.x = wellSnapshot.x + deltaX;
	        well.y = wellSnapshot.y + deltaY;
	      }
	      if (this.p) { this.p.x = x; this.p.y = y; }
	      this._gravityPointer = { x: x, y: y };
	      this._emitGravityWellsChange();
	      this._ensureAnimationLoop();
	      return true;
	    }),
	    (b.prototype._stopObjectSelectionDrag = function() {
	      if (!this._objectSelectionDrag) return false;
	      this._objectSelectionDrag = null;
	      this._clearGravityWellSnapState();
	      if (this.canvas) this.canvas.classList.remove('object-selection-dragging');
	      return true;
	    }),
	    (b.prototype.copyObjectSelection = function() {
	      var particleSources = [];
	      var particleSnapshots = [];
	      var wellSourceIds = [];
	      var wellSnapshots = [];
	      if (this.selectedParticleIndices) {
	        this.selectedParticleIndices.forEach(function(index) {
	          if (index < 0 || index >= this.numParticles) return;
	          var particle = this.o[index];
	          var x = this.posX ? this.posX[index] : particle.x;
	          var y = this.posY ? this.posY[index] : particle.y;
	          particleSources.push(particle);
	          particleSnapshots.push({
	            x: x,
	            y: y,
	            velocityX: this.velX ? this.velX[index] : particle.velocity.x,
	            velocityY: this.velY ? this.velY[index] : particle.velocity.y,
	            size: this.sizeA ? this.sizeA[index] : particle.size,
	            hue: particle.hue,
	            particleColor: particle.particleColor
	          });
	        }, this);
	      }
	      var selectedWellIds = new Set(this.selectedGravityWellIds || []);
	      if (this.selectedGravityWellId) selectedWellIds.add(this.selectedGravityWellId);
	      selectedWellIds.forEach(function(id) {
	        var well = this.getGravityWell(id);
	        if (!well) return;
	        wellSourceIds.push(id);
	        wellSnapshots.push(Object.assign({}, well));
	      }, this);
	      if (!particleSnapshots.length && !wellSnapshots.length) return null;
	      this._selectionClipboard = {
	        particleSources: particleSources,
	        wellSourceIds: wellSourceIds,
	        particles: particleSnapshots,
	        wells: wellSnapshots
	      };
	      return { particles: particleSnapshots.length, wells: wellSnapshots.length };
	    }),
	    (b.prototype.pasteObjectSelection = function() {
	      var clipboard = this._selectionClipboard;
	      if (!clipboard || (!clipboard.particles.length && !clipboard.wells.length)) return null;
          var previousPreset = clipboard.wells.length ? this._captureGravityWellPresetOwnership() : null;
          if (clipboard.wells.length) this._detachGravityWellPreset();
	      var previousSelection = this._captureObjectSelectionReferences();
	      var particleSnapshots = clipboard.particles;
	      var wellSnapshots = clipboard.wells;
	      var particleSources = clipboard.particleSources;
	      var wellSourceIds = clipboard.wellSourceIds;
	      var liveParticleIndices = [];
	      var liveWells = [];
	      var useLiveSources = Array.isArray(particleSources) && Array.isArray(wellSourceIds) &&
	        particleSources.length === particleSnapshots.length && wellSourceIds.length === wellSnapshots.length;
	      if (useLiveSources && particleSources.length) {
	        var particleIndices = new Map();
	        for (var sourceIndex = 0; sourceIndex < this.numParticles; sourceIndex++) {
	          particleIndices.set(this.o[sourceIndex], sourceIndex);
	        }
	        for (var sourceParticleIndex = 0; sourceParticleIndex < particleSources.length; sourceParticleIndex++) {
	          var liveIndex = particleIndices.get(particleSources[sourceParticleIndex]);
	          if (!Number.isInteger(liveIndex)) {
	            useLiveSources = false;
	            break;
	          }
	          liveParticleIndices.push(liveIndex);
	        }
	      }
	      if (useLiveSources) {
	        for (var sourceWellIndex = 0; sourceWellIndex < wellSourceIds.length; sourceWellIndex++) {
	          var liveWell = this.getGravityWell(wellSourceIds[sourceWellIndex]);
	          if (!liveWell) {
	            useLiveSources = false;
	            break;
	          }
	          liveWells.push(liveWell);
	        }
	      }
	      if (useLiveSources) {
	        particleSnapshots = liveParticleIndices.map(function(index) {
	          var particle = this.o[index];
	          return {
	            x: this.posX ? this.posX[index] : particle.x,
	            y: this.posY ? this.posY[index] : particle.y,
	            velocityX: this.velX ? this.velX[index] : particle.velocity.x,
	            velocityY: this.velY ? this.velY[index] : particle.velocity.y,
	            size: this.sizeA ? this.sizeA[index] : particle.size,
	            hue: particle.hue,
	            particleColor: particle.particleColor
	          };
	        }, this);
	        wellSnapshots = liveWells.map(function(well) { return Object.assign({}, well); });
	      }
	      var points = particleSnapshots.concat(wellSnapshots);
	      var minX = points[0].x, maxX = points[0].x;
	      var minY = points[0].y, maxY = points[0].y;
	      for (var pointIndex = 1; pointIndex < points.length; pointIndex++) {
	        minX = Math.min(minX, points[pointIndex].x);
	        maxX = Math.max(maxX, points[pointIndex].x);
	        minY = Math.min(minY, points[pointIndex].y);
	        maxY = Math.max(maxY, points[pointIndex].y);
	      }
	      var pointer = this._gravityPointer ||
	        (this.p && Number.isFinite(this.p.x) && Number.isFinite(this.p.y) ? this.p : null);
	      if (!pointer) pointer = { x: this.i.size.width / 2, y: this.i.size.height / 2 };
	      var shiftX = pointer.x - (minX + maxX) / 2;
	      var shiftY = pointer.y - (minY + maxY) / 2;
	      var start = this.numParticles | 0;
	      var particleCount = particleSnapshots.length;
	      var target = start + particleCount;
	      this._ensureParticleCapacity(target);
	      var copies = new Array(particleCount);
	      for (var i = 0; i < particleCount; i++) {
	        var snapshot = particleSnapshots[i];
	        var particle = new c(this);
	        var index = start + i;
	        particle.index = index;
	        particle.x = snapshot.x + shiftX;
	        particle.y = snapshot.y + shiftY;
	        particle.velocity.x = snapshot.velocityX;
	        particle.velocity.y = snapshot.velocityY;
	        particle.size = snapshot.size;
	        particle.hue = snapshot.hue;
	        particle.particleColor = snapshot.particleColor;
	        copies[i] = particle;
	        this.posX[index] = particle.x;
	        this.posY[index] = particle.y;
	        this.velX[index] = particle.velocity.x;
	        this.velY[index] = particle.velocity.y;
	        this.sizeA[index] = particle.size;
	      }
	      if (copies.length) {
	        if (this.p && this.o[start] === this.p) Array.prototype.splice.apply(this.o, [start, 0].concat(copies));
	        else Array.prototype.push.apply(this.o, copies);
	        this.numParticles = target;
	        if (this.p) this.p.index = target;
	      }
	      var pastedWellIds = new Set();
	      for (var j = 0; j < wellSnapshots.length; j++) {
	        var wellSnapshot = wellSnapshots[j];
	        var pastedWell = Object.assign({}, wellSnapshot, {
	          id: 'gravity-well-' + this._nextGravityWellId++,
	          x: wellSnapshot.x + shiftX,
	          y: wellSnapshot.y + shiftY
	        });
	        this.gravityWells.push(pastedWell);
	        pastedWellIds.add(pastedWell.id);
	      }
	      this.selectedParticleIndices = new Set();
	      for (var k = 0; k < particleCount; k++) this.selectedParticleIndices.add(start + k);
	      this.selectedGravityWellIds = pastedWellIds;
	      this.selectedGravityWellId = pastedWellIds.size ? pastedWellIds.values().next().value : null;
	      this._pushObjectSelectionUndo({
	        type: 'paste',
	        particles: copies.slice(),
	        wellIds: Array.from(pastedWellIds),
	        selection: previousSelection,
            preset: previousPreset
	      });
	      if (this.performanceMonitor && this.performanceMonitor.setParticleCount) {
	        this.performanceMonitor.setParticleCount(this.numParticles);
	      }
	      if (copies.length) {
	        window.dispatchEvent(new CustomEvent('particle-count-change', { detail: { count: this.numParticles } }));
	      }
	      this._emitGravityWellsChange();
	      this._ensureAnimationLoop();
	      return { particles: particleCount, wells: pastedWellIds.size };
	    }),
	    (b.prototype._ensureSelectionOverlay = function() {
	      if (!this._selectionOverlay) {
	        var overlay = document.createElement('canvas');
	        overlay.className = 'particle-selection-overlay';
	        overlay.style.position = 'absolute';
	        overlay.style.top = '0';
	        overlay.style.left = '0';
	        overlay.style.zIndex = '23';
	        overlay.style.pointerEvents = 'none';
	        this.i.appendChild(overlay);
	        this._selectionOverlay = overlay;
	        this._selectionOverlayContext = overlay.getContext('2d');
	      }
	      var dpr = window.devicePixelRatio || 1;
	      var width = this.i.size.width;
	      var height = this.i.size.height;
	      var backingWidth = Math.max(1, Math.floor(width * dpr));
	      var backingHeight = Math.max(1, Math.floor(height * dpr));
	      if (this._selectionOverlay.width !== backingWidth || this._selectionOverlay.height !== backingHeight) {
	        this._selectionOverlay.width = backingWidth;
	        this._selectionOverlay.height = backingHeight;
	        this._selectionOverlay.style.width = width + 'px';
	        this._selectionOverlay.style.height = height + 'px';
	      }
	      this._selectionOverlay.style.display = 'block';
	      this._selectionOverlayContext.setTransform(dpr, 0, 0, dpr, 0, 0);
	      this._selectionOverlayContext.clearRect(0, 0, width, height);
	      return this._selectionOverlayContext;
	    }),
	    (b.prototype._clearSelectionOverlay = function() {
	      this._selectionMarkerDiagnostics = [];
	      this._selectionSummaryLayout = null;
	      if (!this._selectionOverlay || !this._selectionOverlayContext || !this.i) return;
	      var dpr = window.devicePixelRatio || 1;
	      this._selectionOverlayContext.setTransform(dpr, 0, 0, dpr, 0, 0);
	      this._selectionOverlayContext.clearRect(0, 0, this.i.size.width, this.i.size.height);
	      this._selectionOverlay.style.display = 'none';
	    }),
	    (b.prototype._drawSelectedParticles = function() {
	      var selectedParticles = this.selectedParticleIndices || new Set();
	      var selectedWells = [];
	      if (this.selectedGravityWellIds) {
	        this.selectedGravityWellIds.forEach(function(id) {
	          var well = this.getGravityWell(id);
	          if (well) selectedWells.push(well);
	        }, this);
	      }
	      this._selectionMarkerDiagnostics = selectedWells.map(function(well) {
	        return {
	          id: well.id,
	          x: well.x,
	          y: well.y,
	          radiusX: Math.max(1, well.radius) * 1.5,
	          radiusY: Math.max(1, well.radius) * 0.48,
	          primary: well.id === this.selectedGravityWellId
	        };
	      }, this);
	      if (!selectedParticles.size && !selectedWells.length) {
	        this._clearSelectionOverlay();
	        return;
	      }
	      var context = this._ensureSelectionOverlay();
	      context.save();
	      context.globalCompositeOperation = 'source-over';
	      context.globalAlpha = 1;
	      context.strokeStyle = 'rgba(92, 184, 255, 0.96)';
	      context.lineWidth = 1;
	      context.beginPath();
	      selectedParticles.forEach(function(index) {
	        if (index < 0 || index >= this.numParticles) return;
	        var particle = this.o[index];
	        var radius = Math.max(4, (particle.size || this.options.particleSize || 2) + 3);
	        context.moveTo(particle.x + radius, particle.y);
	        context.arc(particle.x, particle.y, radius, 0, Math.PI * 2);
	      }, this);
	      context.stroke();

	      var bounds = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
	      selectedParticles.forEach(function(index) {
	        if (index < 0 || index >= this.numParticles) return;
	        var particle = this.o[index];
	        var particleX = particle.x;
	        var particleY = particle.y;
	        var radius = Math.max(4, (particle.size || this.options.particleSize || 2) + 3);
	        bounds.left = Math.min(bounds.left, particleX - radius);
	        bounds.right = Math.max(bounds.right, particleX + radius);
	        bounds.top = Math.min(bounds.top, particleY - radius);
	        bounds.bottom = Math.max(bounds.bottom, particleY + radius);
	      }, this);

	      for (var i = 0; i < selectedWells.length; i++) {
	        var well = selectedWells[i];
	        var radiusX = Math.max(1, well.radius) * 1.5;
	        var radiusY = Math.max(1, well.radius) * 0.48;
	        context.beginPath();
	        context.ellipse(well.x, well.y, radiusX, radiusY, 0, 0, Math.PI * 2);
	        context.strokeStyle = 'rgba(0,0,0,0.88)';
	        context.lineWidth = 5;
	        context.stroke();
	        context.beginPath();
	        context.ellipse(well.x, well.y, radiusX, radiusY, 0, 0, Math.PI * 2);
	        context.strokeStyle = 'rgba(92, 220, 255, 0.98)';
	        context.lineWidth = 2;
	        context.stroke();

	        var tickLength = 8;
	        context.beginPath();
	        context.moveTo(well.x - radiusX - tickLength, well.y);
	        context.lineTo(well.x - radiusX + tickLength * 0.35, well.y);
	        context.moveTo(well.x + radiusX - tickLength * 0.35, well.y);
	        context.lineTo(well.x + radiusX + tickLength, well.y);
	        context.moveTo(well.x, well.y - radiusY - tickLength);
	        context.lineTo(well.x, well.y - radiusY + tickLength * 0.35);
	        context.moveTo(well.x, well.y + radiusY - tickLength * 0.35);
	        context.lineTo(well.x, well.y + radiusY + tickLength);
	        context.strokeStyle = 'rgba(0,0,0,0.88)';
	        context.lineWidth = 5;
	        context.stroke();
	        context.strokeStyle = 'rgba(92, 220, 255, 0.98)';
	        context.lineWidth = 2;
	        context.stroke();
	        bounds.left = Math.min(bounds.left, well.x - radiusX - tickLength);
	        bounds.right = Math.max(bounds.right, well.x + radiusX + tickLength);
	        bounds.top = Math.min(bounds.top, well.y - radiusY - tickLength);
	        bounds.bottom = Math.max(bounds.bottom, well.y + radiusY + tickLength);
	      }
	      if (this._selectionSummaryVisible && Number.isFinite(bounds.left)) {
	        var particleCount = selectedParticles.size;
	        var wellCount = selectedWells.length;
	        var summary = particleCount + ' ' + (particleCount === 1 ? 'particle' : 'particles') +
	          ' \u00b7 ' + wellCount + ' ' + (wellCount === 1 ? 'well' : 'wells');
	        context.font = '600 12px "Fira Code", monospace';
	        var summaryWidth = Math.ceil(context.measureText(summary).width) + 18;
	        var summaryHeight = 28;
	        var summaryX = Math.max(summaryWidth / 2 + 6, Math.min(this.i.size.width - summaryWidth / 2 - 6, (bounds.left + bounds.right) / 2));
	        var aboveY = bounds.top - 12 - summaryHeight / 2;
	        var summaryY = aboveY - summaryHeight / 2 >= 4
	          ? aboveY
	          : Math.min(this.i.size.height - summaryHeight / 2 - 4, bounds.bottom + 12 + summaryHeight / 2);
	        context.fillStyle = 'rgba(7,10,18,0.9)';
	        context.strokeStyle = 'rgba(92,220,255,0.88)';
	        context.lineWidth = 1;
	        context.beginPath();
	        context.roundRect(summaryX - summaryWidth / 2, summaryY - summaryHeight / 2, summaryWidth, summaryHeight, 6);
	        context.fill();
	        context.stroke();
	        context.fillStyle = '#dff7ff';
	        context.textAlign = 'center';
	        context.textBaseline = 'middle';
	        context.fillText(summary, summaryX, summaryY + 0.5);
	        this._selectionSummaryLayout = {
	          text: summary,
	          bounds: bounds,
	          rect: { x: summaryX - summaryWidth / 2, y: summaryY - summaryHeight / 2, width: summaryWidth, height: summaryHeight }
	        };
	      }
	      context.restore();
	    }),
    (b.prototype._getGravityWellPresetViewport = function(refresh) {
      if (!refresh && this._gravityWellPresetViewport) return this._gravityWellPresetViewport;
      var probe = document.createElement('div');
      probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
      document.body.appendChild(probe);
      var style = getComputedStyle(probe);
      var insets = {
        top: (parseFloat(style.paddingTop) || 0) + 16,
        right: (parseFloat(style.paddingRight) || 0) + 16,
        bottom: (parseFloat(style.paddingBottom) || 0) + 16,
        left: (parseFloat(style.paddingLeft) || 0) + 16
      };
      probe.remove();
      var mobile = !!(this._mobileLayoutMedia && this._mobileLayoutMedia.matches);
      var bank = mobile && document.querySelector('.mobile-particle-controls');
      if (bank && bank.getClientRects().length) {
        insets.top = Math.max(insets.top, bank.getBoundingClientRect().bottom - this.canvas.getBoundingClientRect().top + 12);
      }
      this._gravityWellPresetViewport = {
        width: this.i.size.width, height: this.i.size.height, insets: insets, mobile: mobile,
        minRadius: this.options.gravityWellMinRadius || 24,
        maxRadius: this.options.gravityWellMaxRadius || 500
      };
      return this._gravityWellPresetViewport;
    }),
    (b.prototype._captureGravityWellPresetOwnership = function() {
      return {
        active: this.activeGravityWellPreset ? Object.assign({}, this.activeGravityWellPreset) : null,
        lastId: this.lastGravityWellPresetId,
        viewport: this.activeGravityWellPreset ? this._getGravityWellPresetViewport() : null,
        usesRecommendedMotion: this._gravityWellPresetUsesRecommendedMotion === true
      };
    }),
    (b.prototype._captureGravityWellPresetUndo = function(includeMotion) {
      var entry = {
        type: 'gravity-preset',
        wells: this.gravityWells.map(function(well) { return Object.assign({}, well); }),
        startupWellId: this._startupGravityWellId,
        selection: this._captureObjectSelectionReferences(),
        preset: this._captureGravityWellPresetOwnership(),
        enabled: this.options.gravityWellsEnabled,
        viewport: { width: this.i.size.width, height: this.i.size.height }
      };
      if (includeMotion) {
        entry.motion = {};
        ['velocity', 'gravityWellSpin', 'gravityWellForceMultiplier', 'gravityWellAccelerationCapped',
          'gravityWellAccelerationLimit', 'curvedDrift'].forEach(function(key) {
          entry.motion[key] = key === 'gravityWellAccelerationCapped' || key === 'gravityWellAccelerationLimit'
            ? this[key] : this.options[key];
        }, this);
      }
      return entry;
    }),
    (b.prototype._restoreGravityWellPresetOwnership = function(state) {
      this.activeGravityWellPreset = null;
      this._gravityWellPresetUsesRecommendedMotion = false;
      this._clearPresetOrbitState();
      this.lastGravityWellPresetId = state.lastId;
      if (!state.active || !window.GravityWellPresets) return;
      var resolved = window.GravityWellPresets.resolve(state.active.id,
        Object.assign({}, state.viewport || this._getGravityWellPresetViewport(), state.active));
      // Intervening manual edits must not silently regain preset ownership.
      if (resolved.wells.length === this.gravityWells.length && resolved.wells.every(function(expected, index) {
        var actual = this.gravityWells[index];
        return actual.type === expected.type && ['x', 'y', 'radius', 'strength'].every(function(key) {
          return Math.abs(actual[key] - expected[key]) < 0.000001;
        });
      }, this)) {
        this.activeGravityWellPreset = Object.assign({}, state.active);
        this._gravityWellPresetUsesRecommendedMotion = state.usesRecommendedMotion === true;
        this._reflowGravityWellPreset(true);
      }
    }),
    (b.prototype._finishGravityWellPresetAdjustment = function() {
      var entry = this._gravityWellPresetAdjustment;
      this._gravityWellPresetAdjustment = null;
      if (entry && JSON.stringify(entry.preset.active) !== JSON.stringify(this.activeGravityWellPreset)) {
        this._pushObjectSelectionUndo(entry);
      }
    }),
    (b.prototype._detachGravityWellPreset = function() {
      this._finishGravityWellPresetAdjustment();
      this.activeGravityWellPreset = null;
      this._gravityWellPresetUsesRecommendedMotion = false;
      this._clearPresetOrbitState();
    }),
    (b.prototype.resetGravityWellPreset = function() {
      this.activeGravityWellPreset = null;
      this.lastGravityWellPresetId = null;
      this._gravityWellPresetAdjustment = null;
      this._gravityWellPresetViewport = null;
      this._gravityWellPresetUsesRecommendedMotion = false;
      this._clearPresetOrbitState();
    }),
    (b.prototype._cancelGravityWellPresetInteraction = function() {
      this._clearInteractivePointerForces();
      this._stopGravityWellDrag();
      this._stopObjectSelectionDrag();
      this._cancelObjectSelection();
      this.gravityWellDraft = null;
      this._gravityPointerId = null;
      this._clearGravityWellSnapState();
      this._hideGravityWellStrengthLabel();
      this._clearGravityWellOverlay();
    }),
    (b.prototype._invalidateGravityWellPresetInfluence = function(snapshot) {
      this._gravityWellInfluenceSnapshots.clear();
      if (snapshot && this.gravityWellInfoExpanded) this._refreshGravityWellInfluenceSnapshots(this.gravityWells);
    }),
    (b.prototype.applyGravityWellPreset = function(id, settings) {
      var catalogue = window.GravityWellPresets;
      var preset = catalogue && catalogue.get(id);
      if (this._destroyed || !preset) return null;
      var active = { id: id, spacing: 100, rotation: 0, strength: 100 };
      var resolved = catalogue.resolve(id, Object.assign({}, this._getGravityWellPresetViewport(true), active));
      var useMotion = !settings || settings.useRecommendedMotion !== false;
      this._finishGravityWellPresetAdjustment();
      var entry = this._captureGravityWellPresetUndo(useMotion);
      this._stopStartupGravitySequence();
      this._gravityWellPresetTransaction = true;
      try {
        this._cancelGravityWellPresetInteraction();
        this.gravityWells = resolved.wells.map(function(well) {
          var defaults = this._gravityWellDefaults(well.type);
          return Object.assign({}, well, {
            id: 'gravity-well-' + this._nextGravityWellId++,
            innerColor: defaults.innerColor, outerColor: defaults.outerColor
          });
        }, this);
        this._clearObjectSelectionState();
        this.options.gravityWellsEnabled = true;
        this.activeGravityWellPreset = active;
        this.lastGravityWellPresetId = id;
        this._gravityWellPresetUsesRecommendedMotion = useMotion;
        if (useMotion) {
          Object.assign(this.options, preset.motion);
          this.gravityWellAccelerationCapped = preset.motion.gravityWellAccelerationCapped;
          this.gravityWellAccelerationLimit = preset.motion.gravityWellAccelerationLimit;
        }
        this._rebuildPresetOrbitAnchors();
        if (preset.initialParticlePlacement === 'spread') {
          this._spreadParticlesAcrossPresetViewport(this._getGravityWellPresetViewport());
        } else if (preset.initialParticlePlacement === 'orbit' && useMotion && this._presetOrbitActive) {
          this._placeParticlesInPresetOrbits();
        } else {
          this._gatherParticlesAt(this.i.size.width * 0.5, this.i.size.height * 0.5, true);
        }
        this._invalidateGravityWellPresetInfluence(true);
        this._pushObjectSelectionUndo(entry);
      } finally { this._gravityWellPresetTransaction = false; }
      this._emitGravityWellsChange();
      this._ensureAnimationLoop();
      return this.activeGravityWellPreset;
    }),
    (b.prototype._reflowGravityWellPreset = function(snapshot) {
      var active = this.activeGravityWellPreset;
      if (!active || !window.GravityWellPresets) return false;
      var resolved = window.GravityWellPresets.resolve(active.id,
        Object.assign({}, this._getGravityWellPresetViewport(), active));
      if (resolved.wells.length !== this.gravityWells.length) {
        this._detachGravityWellPreset();
        return false;
      }
      resolved.wells.forEach(function(well, index) { Object.assign(this.gravityWells[index], well); }, this);
      this._rebuildPresetOrbitAnchors();
      this._invalidateGravityWellPresetInfluence(snapshot);
      return true;
    }),
    (b.prototype.updateGravityWellPreset = function(patch, gesture) {
      var active = this.activeGravityWellPreset;
      if (this._destroyed || !active || !patch) return null;
      var next = Object.assign({}, active);
      [['spacing', 60, 140], ['rotation', 0, 360], ['strength', 25, 200]].forEach(function(range) {
        if (Number.isFinite(patch[range[0]])) next[range[0]] = Math.max(range[1], Math.min(range[2], patch[range[0]]));
      });
      var changed = next.spacing !== active.spacing || next.rotation !== active.rotation || next.strength !== active.strength;
      if (changed) {
        if (!this._gravityWellPresetAdjustment) this._gravityWellPresetAdjustment = this._captureGravityWellPresetUndo(false);
        this.activeGravityWellPreset = next;
        this._reflowGravityWellPreset(false);
      }
      if (!gesture || gesture.last !== false) {
        this._finishGravityWellPresetAdjustment();
        if (this.gravityWellInfoExpanded) this._refreshGravityWellInfluenceSnapshots(this.gravityWells);
      }
      if (changed) {
        this._emitGravityWellsChange();
        this._ensureAnimationLoop();
      }
      return this.activeGravityWellPreset;
    }),
	    (b.prototype.getGravityWell = function(id) {
      for (var i = 0; i < this.gravityWells.length; i++) {
        if (this.gravityWells[i].id === id) return this.gravityWells[i];
      }
      return null;
    }),
    (b.prototype.getSelectedGravityWell = function() {
      return this.getGravityWell(this.selectedGravityWellId);
    }),
    (b.prototype.addGravityWell = function(type, x, y, radius) {
      this._detachGravityWellPreset();
      type = type === 'white' ? 'white' : 'black';
      var defaults = this._gravityWellDefaults(type);
      var well = {
        id: 'gravity-well-' + this._nextGravityWellId++,
        type: type,
        x: Math.max(0, Math.min(this.i.size.width, Number.isFinite(x) ? x : this.i.size.width / 2)),
        y: Math.max(0, Math.min(this.i.size.height, Number.isFinite(y) ? y : this.i.size.height / 2)),
        radius: this._clampGravityWellRadius(radius),
        strength: defaults.strength,
        innerColor: defaults.innerColor,
        outerColor: defaults.outerColor
      };
      this.gravityWells.push(well);
      this._selectSingleGravityWellState(well.id);
      if (this.gravityWellDraft) this._clearGravityWellSnapState();
      this.gravityWellDraft = null;
      this._emitGravityWellsChange();
      this._ensureAnimationLoop();
      return well;
    }),
    (b.prototype.selectGravityWell = function(id) {
      this._selectSingleGravityWellState(id);
      this._emitGravityWellsChange();
      return this.getSelectedGravityWell();
    }),
    (b.prototype.toggleGravityWellSelection = function(id) {
      var well = this.getGravityWell(id);
      if (!well) return false;
      if (!this.selectedGravityWellIds) this.selectedGravityWellIds = new Set();
      if (this.selectedGravityWellIds.has(id)) {
        this.selectedGravityWellIds.delete(id);
        if (this.selectedGravityWellId === id) {
          this.selectedGravityWellId = this.selectedGravityWellIds.size
            ? this.selectedGravityWellIds.values().next().value
            : null;
        }
      } else {
        this.selectedGravityWellIds.add(id);
        this.selectedGravityWellId = id;
      }
      this._emitGravityWellsChange();
      this._ensureAnimationLoop();
      return this.selectedGravityWellIds.has(id);
    }),
	    (b.prototype.toggleGravityWellInfo = function() {
	      this.gravityWellInfoExpanded = !this.gravityWellInfoExpanded;
	      if (this.gravityWellInfoExpanded) this._refreshGravityWellInfluenceSnapshots(this.gravityWells);
	      this._ensureAnimationLoop();
	      return this.gravityWellInfoExpanded;
	    }),
	    (b.prototype._refreshGravityWellInfluenceSnapshots = function(wells) {
	      if (!wells || !wells.length) return;
	      this._gravityWellInfluenceRefreshCount++;
	      for (var wellIndex = 0; wellIndex < wells.length; wellIndex++) {
	        var well = wells[wellIndex];
	        if (!well || !Number.isFinite(well.x) || !Number.isFinite(well.y)) continue;
	        var key = well.id || 'gravity-well-draft';
	        var strength = Number.isFinite(well.strength) ? well.strength : 0;
	        var count = 0;
	        if (strength !== 0) {
	          var range = Math.max(0, Number.isFinite(well.radius) ? well.radius : 0) * 2;
	          var rangeSquared = range * range;
	          for (var particleIndex = 0; particleIndex < this.numParticles; particleIndex++) {
	            var particleX = this.posX ? this.posX[particleIndex] : this.o[particleIndex].x;
	            var particleY = this.posY ? this.posY[particleIndex] : this.o[particleIndex].y;
	            var dx = particleX - well.x;
	            var dy = particleY - well.y;
	            if (dx * dx + dy * dy <= rangeSquared) count++;
	          }
	        }
	        this._gravityWellInfluenceSnapshots.set(key, count);
	      }
	    }),
    (b.prototype.updateGravityWell = function(id, patch) {
      var well = this.getGravityWell(id);
      if (!well || !patch) return null;
      var geometryChanged = ['x', 'y', 'radius'].some(function(key) {
        return Number.isFinite(patch[key]) && patch[key] !== well[key];
      });
      var strengthChanged = Number.isFinite(patch.strength) && patch.strength !== well.strength;
      var effectiveTypeChanged = strengthChanged && effectiveGravityWellType(well) !== effectiveGravityWellType({
        type: well.type,
        strength: patch.strength
      });
      if (geometryChanged || effectiveTypeChanged) this._detachGravityWellPreset();
      if (Number.isFinite(patch.x)) well.x = Math.max(0, Math.min(this.i.size.width, patch.x));
      if (Number.isFinite(patch.y)) well.y = Math.max(0, Math.min(this.i.size.height, patch.y));
      if (Number.isFinite(patch.radius)) well.radius = this._clampGravityWellRadius(patch.radius);
      if (Number.isFinite(patch.strength)) well.strength = patch.strength;
      if (typeof patch.innerColor === 'string') well.innerColor = patch.innerColor;
      if (typeof patch.outerColor === 'string') well.outerColor = patch.outerColor;
      if (strengthChanged && this.activeGravityWellPreset && this._gravityWellPresetUsesRecommendedMotion) {
        this._rebuildPresetOrbitAnchors();
      }
      this._emitGravityWellsChange();
      this._ensureAnimationLoop();
      return well;
    }),
    (b.prototype.updateSelectedGravityWell = function(patch) {
      return this.updateGravityWell(this.selectedGravityWellId, patch);
    }),
    (b.prototype.reverseGravityWell = function(id) {
      var well = this.getGravityWell(id);
      if (!well) return null;
      var strength = Number.isFinite(well.strength) ? well.strength : this.options.gravityWellStrength || 12;
      if (strength === 0) strength = this.options.gravityWellStrength || 12;
      return this.updateGravityWell(well.id, { strength: -strength });
    }),
    (b.prototype.removeGravityWell = function(id) {
      var index = -1;
      for (var i = 0; i < this.gravityWells.length; i++) {
        if (this.gravityWells[i].id === id) { index = i; break; }
      }
      if (index < 0) return false;
      if (id === this._startupGravityWellId) this._stopStartupGravitySequence();
      this._detachGravityWellPreset();
      if (this._mobileGesture && this._mobileGesture.wellId === id) this._resetMobileGesture(true);
      if (this._gravityWellDrag && this._gravityWellDrag.id === id) this._stopGravityWellDrag();
      this.gravityWells.splice(index, 1);
      if (this.selectedGravityWellIds) this.selectedGravityWellIds.delete(id);
      if (this.selectedGravityWellId === id) {
        this.selectedGravityWellId = this.selectedGravityWellIds && this.selectedGravityWellIds.size
          ? this.selectedGravityWellIds.values().next().value
          : null;
      }
      if (this.gravityWellDraft && this.gravityWellDraft.editId === id) this.gravityWellDraft = null;
      this._clearGravityWellSnapState();
      this._emitGravityWellsChange();
      return true;
    }),
    (b.prototype.removeSelectedGravityWell = function() {
      return this.removeGravityWell(this.selectedGravityWellId);
    }),
    (b.prototype.removeGravityWellUnderPointer = function() {
      if (!this._gravityPointerInsideCanvas || !this._gravityPointer) return false;
      var hit = this._hitTestGravityWellVisual(this._gravityPointer.x, this._gravityPointer.y);
      if (!hit) return false;
      var well = this.getGravityWell(hit.id);
      var index = this.gravityWells.indexOf(well);
      var selection = this._captureObjectSelectionReferences();
      var preset = this._captureGravityWellPresetOwnership();
      if (!well || !this.removeGravityWell(well.id)) return false;
      this._pushObjectSelectionUndo({
        type: 'delete',
        particles: [],
        wells: [{ index: index, well: well, state: Object.assign({}, well) }],
        selection: selection,
        preset: preset
      });
      return true;
    }),
    (b.prototype.randomizeGravityWellColorsUnderPointer = function() {
      if (!this._gravityPointerInsideCanvas || !this._gravityPointer) return false;
      var hit = this._hitTestGravityWellVisual(this._gravityPointer.x, this._gravityPointer.y);
      if (!hit) return false;
      var innerHue = Math.floor(Math.random() * 360);
      var outerHue = (innerHue + 60 + Math.floor(Math.random() * 61)) % 360;
      this.updateGravityWell(hit.id, {
        innerColor: hslToHex(innerHue, 100, 75),
        outerColor: hslToHex(outerHue, 90, 58)
      });
      return true;
    }),
    (b.prototype.toggleGravityWellAccelerationCap = function() {
      this.gravityWellAccelerationCapped = !this.gravityWellAccelerationCapped;
      this.options.gravityWellAccelerationCapped = this.gravityWellAccelerationCapped;
      this._emitGravityWellsChange();
      return this.gravityWellAccelerationCapped;
    }),
    (b.prototype.clearGravityWells = function() {
      this._stopStartupGravitySequence();
      this._detachGravityWellPreset();
      this._invalidateGravityWellPresetInfluence(false);
      if (this._mobileGesture && this._mobileGesture.mode !== 'idle') this._resetMobileGesture(true);
      this._stopGravityWellDrag();
      this.gravityWells.length = 0;
      this.selectedGravityWellId = null;
      if (this.selectedGravityWellIds) this.selectedGravityWellIds.clear();
      this.gravityWellDraft = null;
      this._gravityPointerId = null;
      this._clearGravityWellSnapState();
      this._clearGravityWellOverlay();
      this._emitGravityWellsChange();
    }),
    (b.prototype.setGravityWellsEnabled = function(enabled) {
      this.options.gravityWellsEnabled = !!enabled;
      if (!enabled) this._clearGravityWellSnapState();
      this._emitGravityWellsChange();
      if (enabled) this._ensureAnimationLoop();
      else this._clearGravityWellOverlay();
    }),
	    (b.prototype.beginGravityWellPlacement = function(type, keyboardPlacement, radiusOverride) {
	      this._stopStartupGravitySequence();
	      type = type === 'white' ? 'white' : 'black';
	      var defaults = this._gravityWellDefaults(type);
	      var pointer = this._gravityPointer || { x: this.i.size.width / 2, y: this.i.size.height / 2 };
	      this._clearInteractivePointerForces();
	      this._hideGravityWellStrengthLabel();
	      this.options.gravityWellsEnabled = true;
	      this._clearObjectSelectionState();
      this._clearGravityWellSnapState();
      this.gravityWellDraft = {
        type: type,
        x: keyboardPlacement ? pointer.x : null,
        y: keyboardPlacement ? pointer.y : null,
        radius: Number.isFinite(radiusOverride) ? this._clampGravityWellRadius(radiusOverride) : defaults.radius,
        strength: defaults.strength,
        innerColor: defaults.innerColor,
        outerColor: defaults.outerColor,
        phase: keyboardPlacement ? 'positioning' : 'awaiting',
        dragging: false,
        sizedByPointer: false,
        editId: null
      };
      if (keyboardPlacement) {
        var positioned = this._resolveGravityWellSnappedPosition(
          this.gravityWellDraft.x,
          this.gravityWellDraft.y,
          null,
          'mouse',
          false
        );
        this.gravityWellDraft.x = positioned.x;
        this.gravityWellDraft.y = positioned.y;
	        this._refreshGravityWellInfluenceSnapshots([this.gravityWellDraft]);
      }
      this._emitGravityWellsChange();
	      this._ensureAnimationLoop();
	      return this.gravityWellDraft;
	    }),
	    (b.prototype.beginGravityWellPaletteDrag = function(type, x, y, inputKind) {
	      var mobileRadius = inputKind === 'touch' || inputKind === 'pen'
	        ? mobileGravityWellRadius
	        : undefined;
	      var draft = this.beginGravityWellPlacement(type, true, mobileRadius);
	      draft.phase = 'positioning';
	      this.updateGravityWellPaletteDrag(x, y, inputKind);
	      return draft;
	    }),
	    (b.prototype.updateGravityWellPaletteDrag = function(x, y, inputKind) {
	      var draft = this.gravityWellDraft;
	      if (!draft || draft.phase !== 'positioning') return false;
	      var positioned = this._resolveGravityWellSnappedPosition(
	        x, y, draft.editId, inputKind === 'mouse' ? 'mouse' : (inputKind || 'touch'), false
	      );
	      draft.x = positioned.x;
	      draft.y = positioned.y;
	      this._refreshGravityWellInfluenceSnapshots([draft]);
	      this._emitGravityWellsChange();
	      return true;
	    }),
	    (b.prototype.commitGravityWellPaletteDrag = function(x, y, inputKind) {
	      if (!this.updateGravityWellPaletteDrag(x, y, inputKind)) return null;
	      return this._commitGravityWellPlacement();
	    }),
    (b.prototype.beginSelectedGravityWellPlacement = function() {
      var selected = this.getSelectedGravityWell();
      if (!selected) return null;
      this._hideGravityWellStrengthLabel();
      this._clearGravityWellSnapState();
      this.gravityWellDraft = Object.assign({}, selected, {
        phase: 'awaiting',
        dragging: false,
        sizedByPointer: false,
        editId: selected.id
      });
      delete this.gravityWellDraft.id;
      this._emitGravityWellsChange();
      this._ensureAnimationLoop();
      return this.gravityWellDraft;
    }),
    (b.prototype.cancelGravityWellPlacement = function() {
	      if (this._mobileGesture && this._mobileGesture.mode !== 'idle') this._resetMobileGesture(true);
      if (this._cancelObjectSelection()) return true;
      if (this._gravityWellDrag) {
        this._stopGravityWellDrag();
        this._clearObjectSelectionState();
        this._emitGravityWellsChange();
        return true;
      }
      if (this.gravityWellDraft) {
	        this._gravityWellInfluenceSnapshots.delete(this.gravityWellDraft.editId || 'gravity-well-draft');
        this.gravityWellDraft = null;
        this._gravityPointerId = null;
        this._clearGravityWellSnapState();
        this._emitGravityWellsChange();
        return true;
      }
      if (this._clearObjectSelectionState()) {
        this._emitGravityWellsChange();
        return true;
      }
      return false;
    }),
    (b.prototype._commitGravityWellPlacement = function() {
      var draft = this.gravityWellDraft;
      if (!draft || !Number.isFinite(draft.x) || !Number.isFinite(draft.y)) return null;
	  this._gravityWellInfluenceSnapshots.delete(draft.editId || 'gravity-well-draft');
      this.gravityWellDraft = null;
      this._gravityPointerId = null;
      this._clearGravityWellSnapState();
      if (draft.editId) {
        this.selectedGravityWellId = draft.editId;
        return this.updateGravityWell(draft.editId, draft);
      }
      var well = this.addGravityWell(draft.type, draft.x, draft.y, draft.radius);
      well.strength = draft.strength;
      well.innerColor = draft.innerColor;
      well.outerColor = draft.outerColor;
      this._clearObjectSelectionState();
	  this._clearGravityWellOverlay();
      this._emitGravityWellsChange();
      return well;
    }),
    (b.prototype._hitTestGravityWell = function(x, y) {
      if (this.options.gravityWellsEnabled === false) return null;
      for (var i = this.gravityWells.length - 1; i >= 0; i--) {
        var well = this.gravityWells[i];
        var dx = x - well.x;
        var dy = y - well.y;
        var coreRadius = Math.max(10, well.radius * 0.18);
        if (dx * dx + dy * dy <= coreRadius * coreRadius) return well;
      }
      return null;
    }),
    (b.prototype._hitTestGravityWellVisual = function(x, y) {
      if (this.options.gravityWellsEnabled === false) return null;
      for (var i = this.gravityWells.length - 1; i >= 0; i--) {
        var well = this.gravityWells[i];
        var radius = Math.max(1, well.radius);
        var normalizedX = (x - well.x) / (radius * 1.5);
        var normalizedY = (y - well.y) / (radius * 0.48);
        if (normalizedX * normalizedX + normalizedY * normalizedY <= 1) return well;
      }
      return null;
    }),
    (b.prototype._clearGravityWellSnapState = function() {
      this._gravityWellSnapState = null;
      this._gravityWellGuideState = null;
      this._gravityWellOverlayLayout = null;
      this._gravityWellMeasurements = [];
    }),
    (b.prototype._resolveGravityWellSnappedPosition = function(rawX, rawY, excludedId, inputKind, bypassSnap) {
      var width = this.i.size.width;
      var height = this.i.size.height;
      var x = Math.max(0, Math.min(width, rawX));
      var y = Math.max(0, Math.min(height, rawY));
      var excludedIds = excludedId instanceof Set
        ? excludedId
        : new Set(Array.isArray(excludedId) ? excludedId : (excludedId ? [excludedId] : []));
      if (this.options.gravityWellsEnabled === false) {
        this._clearGravityWellSnapState();
        return { x: x, y: y };
      }
      var isTouch = inputKind === 'touch' || inputKind === 'pen';
      var kind = isTouch ? inputKind : 'mouse';
      var entryDistance = isTouch ? gravityWellTouchSnapDistance : gravityWellMouseSnapDistance;
      var releaseDistance = entryDistance + gravityWellSnapReleasePadding;
      var sourceKey = this._gravityWellDrag
        ? 'well:' + this._gravityWellDrag.id
        : (this._objectSelectionDrag && this._objectSelectionDrag.primaryWellId
          ? 'group:' + this._objectSelectionDrag.primaryWellId
        : (this.gravityWellDraft
          ? 'draft:' + (this.gravityWellDraft.editId || 'new')
          : 'direct:' + (excludedId || 'new')));
      var state = this._gravityWellSnapState;
      if (!state || state.sourceKey !== sourceKey || state.inputKind !== kind) {
        state = {
          sourceKey: sourceKey,
          inputKind: kind,
          snapXTargetId: null,
          snapYTargetId: null,
          snapXTarget: null,
          snapYTarget: null,
          previewXTarget: null,
          previewYTarget: null
        };
      }
      state.rawX = rawX;
      state.rawY = rawY;
      state.excludedId = typeof excludedId === 'string' ? excludedId : null;
      state.excludedIds = Array.from(excludedIds);
      state.inputKind = kind;
      state.bypassSnap = !!bypassSnap;

      if (kind === 'mouse' && bypassSnap) {
        state.snapXTargetId = null;
        state.snapYTargetId = null;
        state.snapXTarget = null;
        state.snapYTarget = null;
        state.previewXTarget = null;
        state.previewYTarget = null;
        this._gravityWellSnapState = state;
        return { x: x, y: y };
      }

      var buildAxisCandidates = function(axis, coordinate, otherCoordinate) {
        var candidates = [];
        var axisSize = axis === 'x' ? width : height;
        var otherAxis = axis === 'x' ? 'y' : 'x';
        var order = 0;
        for (var i = 0; i < this.gravityWells.length; i++) {
          var well = this.gravityWells[i];
          if (excludedIds.has(well.id)) continue;
          candidates.push({
            id: well.id,
            kind: 'well',
            axis: axis,
            value: well[axis],
            otherValue: well[otherAxis],
            targetId: well.id,
            sourceIds: [well.id],
            order: order++
          });
        }

        for (var fractionIndex = 0; fractionIndex < gravityWellCanvasFractions.length; fractionIndex++) {
          var fraction = gravityWellCanvasFractions[fractionIndex];
          candidates.push({
            id: 'canvas:' + axis + ':' + fraction.label,
            kind: 'canvas',
            axis: axis,
            value: axisSize * fraction.value,
            fraction: fraction.value,
            fractionLabel: fraction.label,
            tier: fraction.tier,
            sourceIds: [],
            order: order++
          });
        }

        var otherWells = [];
        for (var wellIndex = 0; wellIndex < this.gravityWells.length; wellIndex++) {
          if (!excludedIds.has(this.gravityWells[wellIndex].id)) otherWells.push(this.gravityWells[wellIndex]);
        }
        var alignedSources = otherWells.filter(function(well) {
          return Math.abs(well[otherAxis] - otherCoordinate) <= gravityWellEqualGapAlignmentTolerance;
        });
        var minimumOther = Infinity;
        var maximumOther = -Infinity;
        for (var alignedIndex = 0; alignedIndex < alignedSources.length; alignedIndex++) {
          minimumOther = Math.min(minimumOther, alignedSources[alignedIndex][otherAxis]);
          maximumOther = Math.max(maximumOther, alignedSources[alignedIndex][otherAxis]);
        }
        if (alignedSources.length >= 2 &&
            maximumOther - minimumOther <= gravityWellEqualGapAlignmentTolerance) {
          alignedSources.sort(function(first, second) {
            var axisDelta = first[axis] - second[axis];
            if (Math.abs(axisDelta) > gravityWellAlignmentEpsilon) return axisDelta;
            var firstId = String(first.id);
            var secondId = String(second.id);
            return firstId < secondId ? -1 : (firstId > secondId ? 1 : 0);
          });
          var row = alignedSources.reduce(function(total, well) {
            return total + well[otherAxis];
          }, 0) / alignedSources.length;
          var sourceValues = alignedSources.map(function(well) { return well[axis]; });
          var sourceIds = alignedSources.map(function(well) { return well.id; });
          var gapValues = [];

          if (alignedSources.length === 2) {
            var minimum = sourceValues[0];
            var maximum = sourceValues[1];
            var sourceGap = maximum - minimum;
            if (sourceGap > gravityWellAlignmentEpsilon) {
              gapValues = [
                { role: 'before', value: minimum - sourceGap, points: [minimum - sourceGap, minimum, maximum] },
                { role: 'midpoint', value: (minimum + maximum) / 2, points: [minimum, (minimum + maximum) / 2, maximum] },
                { role: 'after', value: maximum + sourceGap, points: [minimum, maximum, maximum + sourceGap] }
              ];
            }
          } else {
            var adjacentGaps = [];
            for (var sourceIndex = 1; sourceIndex < sourceValues.length; sourceIndex++) {
              adjacentGaps.push(sourceValues[sourceIndex] - sourceValues[sourceIndex - 1]);
            }
            var averageGap = adjacentGaps.reduce(function(total, gap) { return total + gap; }, 0) /
              adjacentGaps.length;
            var regularityTolerance = Math.max(
              gravityWellAlignmentEpsilon,
              Math.min(gravityWellEqualGapRegularityTolerance, averageGap * 0.05)
            );
            var regularSequence = averageGap > gravityWellAlignmentEpsilon && adjacentGaps.every(function(gap) {
              return gap > gravityWellAlignmentEpsilon && Math.abs(gap - averageGap) <= regularityTolerance;
            });
            if (regularSequence) {
              var firstValue = sourceValues[0];
              var secondValue = sourceValues[1];
              var penultimateValue = sourceValues[sourceValues.length - 2];
              var lastValue = sourceValues[sourceValues.length - 1];
              gapValues = [
                { role: 'before', value: firstValue - averageGap, points: [firstValue - averageGap, firstValue, secondValue] },
                { role: 'after', value: lastValue + averageGap, points: [penultimateValue, lastValue, lastValue + averageGap] }
              ];
            }
          }

          var sourceKeyIds = sourceIds.slice().sort();
          for (var gapIndex = 0; gapIndex < gapValues.length; gapIndex++) {
            var gapValue = gapValues[gapIndex];
            if (gapValue.value < 0 || gapValue.value > axisSize) continue;
            candidates.push({
              id: 'equal-gap:' + axis + ':' + gapValue.role + ':' + sourceKeyIds.join(':'),
              kind: 'equal-gap',
              axis: axis,
              value: gapValue.value,
              otherValue: row,
              role: gapValue.role,
              points: gapValue.points,
              sourceIds: sourceIds.slice(),
              label: 'Equal gap',
              order: order++
            });
          }
        }
        return candidates;
      }.bind(this);

      var candidatePriority = function(candidate) {
        if (candidate.kind === 'canvas' && candidate.fraction === 1 / 2) return 0;
        if (candidate.kind === 'well') return 1;
        if (candidate.kind === 'equal-gap') return 2;
        return 3;
      };
      var chooseNearest = function(candidates, coordinate, otherCoordinate, maximumDistance, includeWells) {
        var best = null;
        var bestAxisDelta = Infinity;
        var bestCenterDistance = Infinity;
        var bestPriority = Infinity;
        for (var i = 0; i < candidates.length; i++) {
          var candidate = candidates[i];
          if (!includeWells && candidate.kind === 'well') continue;
          var axisDelta = Math.abs(candidate.value - coordinate);
          if (axisDelta > maximumDistance) continue;
          var priority = candidatePriority(candidate);
          var otherDelta = Number.isFinite(candidate.otherValue)
            ? candidate.otherValue - otherCoordinate
            : Infinity;
          var centerDistance = Number.isFinite(otherDelta)
            ? axisDelta * axisDelta + otherDelta * otherDelta
            : Infinity;
          if (axisDelta < bestAxisDelta - gravityWellAlignmentEpsilon ||
              (Math.abs(axisDelta - bestAxisDelta) <= gravityWellAlignmentEpsilon &&
                (priority < bestPriority ||
                  (priority === bestPriority &&
                    (centerDistance < bestCenterDistance - gravityWellAlignmentEpsilon ||
                      (Math.abs(centerDistance - bestCenterDistance) <= gravityWellAlignmentEpsilon &&
                        candidate.order < (best ? best.order : Infinity))))))) {
            best = candidate;
            bestAxisDelta = axisDelta;
            bestCenterDistance = centerDistance;
            bestPriority = priority;
          }
        }
        return best;
      };
      var resolveAxis = function(axis, coordinate, otherCoordinate, latchedId) {
        var candidates = buildAxisCandidates(axis, coordinate, otherCoordinate);
        var latched = null;
        if (latchedId) {
          for (var i = 0; i < candidates.length; i++) {
            if (candidates[i].id === latchedId) {
              latched = candidates[i];
              break;
            }
          }
        }
        var snapped = latched && Math.abs(latched.value - coordinate) <= releaseDistance
          ? latched
          : chooseNearest(candidates, coordinate, otherCoordinate, entryDistance, true);
        var preview = snapped
          ? null
          : chooseNearest(candidates, coordinate, otherCoordinate, gravityWellVirtualPreviewDistance, false);
        return { snapped: snapped, preview: preview };
      };

      var xResolution = resolveAxis('x', x, y, state.snapXTargetId);
      var yResolution = resolveAxis('y', y, x, state.snapYTargetId);
      var xTarget = xResolution.snapped;
      var yTarget = yResolution.snapped;
      state.snapXTargetId = xTarget ? xTarget.id : null;
      state.snapYTargetId = yTarget ? yTarget.id : null;
      state.snapXTarget = xTarget;
      state.snapYTarget = yTarget;
      state.previewXTarget = xResolution.preview;
      state.previewYTarget = yResolution.preview;
      this._gravityWellSnapState = state;
      return {
        x: xTarget ? xTarget.value : x,
        y: yTarget ? yTarget.value : y
      };
    }),
    (b.prototype._refreshGravityWellSnapAfterResize = function() {
      var state = this._gravityWellSnapState;
      if (!state || !Number.isFinite(state.rawX) || !Number.isFinite(state.rawY)) return false;
      var source = this.gravityWellDraft;
      if (!source && this._gravityWellDrag) source = this.getGravityWell(this._gravityWellDrag.id);
      if (!source && this._objectSelectionDrag && this._objectSelectionDrag.primaryWellId) {
        source = this.getGravityWell(this._objectSelectionDrag.primaryWellId);
      }
      if (!source) return false;

      var rawX = state.rawX;
      var rawY = state.rawY;
      if (state.snapXTarget && state.snapXTarget.kind === 'canvas') {
        rawX += this.i.size.width * state.snapXTarget.fraction - state.snapXTarget.value;
      }
      if (state.snapYTarget && state.snapYTarget.kind === 'canvas') {
        rawY += this.i.size.height * state.snapYTarget.fraction - state.snapYTarget.value;
      }
      var positioned = this._resolveGravityWellSnappedPosition(
        rawX,
        rawY,
        state.excludedIds && state.excludedIds.length ? new Set(state.excludedIds) : state.excludedId,
        state.inputKind,
        state.bypassSnap
      );
      source.x = positioned.x;
      source.y = positioned.y;
      this._emitGravityWellsChange();
      return true;
    }),
    (b.prototype._getGravityWellGuideState = function() {
      if (this.options.gravityWellsEnabled === false) return null;
      var source = this.gravityWellDraft;
      var activeId = source && source.editId ? source.editId : null;
      if (!source && this._gravityWellDrag) {
        activeId = this._gravityWellDrag.id;
        source = this.getGravityWell(activeId);
      }
      if (!source && this._objectSelectionDrag && this._objectSelectionDrag.primaryWellId) {
        activeId = this._objectSelectionDrag.primaryWellId;
        source = this.getGravityWell(activeId);
      }
      if (!source || !Number.isFinite(source.x) || !Number.isFinite(source.y)) return null;

      var alignedXTargetIds = [];
      var alignedYTargetIds = [];
      for (var i = 0; i < this.gravityWells.length; i++) {
        var well = this.gravityWells[i];
        if (well.id === activeId || (this._objectSelectionDrag && this.selectedGravityWellIds &&
            this.selectedGravityWellIds.has(well.id))) continue;
        if (Math.abs(well.x - source.x) <= gravityWellAlignmentEpsilon) alignedXTargetIds.push(well.id);
        if (Math.abs(well.y - source.y) <= gravityWellAlignmentEpsilon) alignedYTargetIds.push(well.id);
      }
      var snapState = this._gravityWellSnapState;
      var snapXTarget = snapState ? snapState.snapXTarget : null;
      var snapYTarget = snapState ? snapState.snapYTarget : null;
      var previewXTarget = snapState ? snapState.previewXTarget : null;
      var previewYTarget = snapState ? snapState.previewYTarget : null;
      var equalGapSourceIds = [];
      [snapXTarget, snapYTarget, previewXTarget, previewYTarget].forEach(function(target) {
        if (!target || target.kind !== 'equal-gap') return;
        target.sourceIds.forEach(function(id) {
          if (equalGapSourceIds.indexOf(id) === -1) equalGapSourceIds.push(id);
        });
      });
      return {
        activeId: activeId,
        x: source.x,
        y: source.y,
        radius: Number.isFinite(source.radius) ? source.radius : 0,
        xLabel: 'X ' + Math.round(source.x) + ' px',
        yLabel: 'Y ' + Math.round(source.y) + ' px',
        snapXTargetId: snapState ? snapState.snapXTargetId : null,
        snapYTargetId: snapState ? snapState.snapYTargetId : null,
        snapXTarget: snapXTarget,
        snapYTarget: snapYTarget,
        previewXTarget: previewXTarget,
        previewYTarget: previewYTarget,
        bypassSnap: !!(snapState && snapState.bypassSnap),
        centered: !!(snapXTarget && snapYTarget && snapXTarget.kind === 'canvas' &&
          snapYTarget.kind === 'canvas' && snapXTarget.fraction === 1 / 2 &&
          snapYTarget.fraction === 1 / 2),
        equalGapSourceIds: equalGapSourceIds,
        alignedXTargetIds: alignedXTargetIds,
        alignedYTargetIds: alignedYTargetIds
      };
    }),
    (b.prototype._startGravityWellDrag = function(well, x, y, pointerId) {
      if (!well) return false;
	      this._clearInteractivePointerForces(pointerId !== 'mouse');
      this._hideGravityWellStrengthLabel();
      this._selectTransientGravityWellState(well.id);
      this._clearGravityWellSnapState();
      this._gravityWellDrag = {
        id: well.id,
        pointerId: pointerId,
        offsetX: x - well.x,
        offsetY: y - well.y
      };
      this._lastPrimaryEmptyDown = null;
      if (this.canvas) {
        this.canvas.classList.remove('gravity-well-hover');
        this.canvas.classList.add('gravity-well-dragging');
      }
      this._emitGravityWellsChange();
      return true;
    }),
    (b.prototype._stopGravityWellDrag = function(pointerId) {
      var drag = this._gravityWellDrag;
      if (!drag || (pointerId != null && drag.pointerId !== pointerId)) return false;
      this._gravityWellDrag = null;
      this._clearGravityWellSnapState();
      if (this.canvas) this.canvas.classList.remove('gravity-well-dragging');
      this._updateGravityWellRadiusLabel();
      if (this._clearTransientGravityWellSelection(drag.id)) this._emitGravityWellsChange();
      return true;
    }),
    (b.prototype._handleGravityWellPointerMove = function(x, y, inputKind, bypassSnap) {
      this._gravityPointer = { x: x, y: y };
      var drag = this._gravityWellDrag;
      if (drag) {
        var draggedWell = this.getGravityWell(drag.id);
        if (!draggedWell) {
          this._stopGravityWellDrag();
          return false;
        }
        var draggedPosition = this._resolveGravityWellSnappedPosition(
          x - drag.offsetX,
          y - drag.offsetY,
          drag.id,
          inputKind || (drag.pointerId === 'mouse' ? 'mouse' : 'touch'),
          bypassSnap
        );
        if (draggedWell.x !== draggedPosition.x || draggedWell.y !== draggedPosition.y) this._detachGravityWellPreset();
        draggedWell.x = draggedPosition.x;
        draggedWell.y = draggedPosition.y;
        this._emitGravityWellsChange();
        this._ensureAnimationLoop();
        return true;
      }
      var draft = this.gravityWellDraft;
      if (!draft) return false;
      if (draft.phase === 'positioning') {
        var draftPosition = this._resolveGravityWellSnappedPosition(
          x,
          y,
          draft.editId,
          inputKind || 'mouse',
          bypassSnap
        );
        draft.x = draftPosition.x;
        draft.y = draftPosition.y;
	        this._refreshGravityWellInfluenceSnapshots([draft]);
        this._emitGravityWellsChange();
        return true;
      }
      if (draft.phase !== 'sizing' || !Number.isFinite(draft.x) || !Number.isFinite(draft.y)) return false;
      var dx = x - draft.x;
      var dy = y - draft.y;
      var pointerRadius = Math.sqrt(dx * dx + dy * dy);
      if (!draft.sizedByPointer && pointerRadius < 2) return true;
      draft.sizedByPointer = true;
      draft.radius = this._clampGravityWellRadius(pointerRadius);
	    this._refreshGravityWellInfluenceSnapshots([draft]);
      this._emitGravityWellsChange();
      return true;
    }),
    (b.prototype._handleGravityWellPointerDown = function(x, y, pointerId, inputKind, bypassSnap) {
      var draft = this.gravityWellDraft;
	      if (draft) {
	        this._clearInteractivePointerForces();
	        if (draft.phase === 'positioning') {
          var positioned = this._resolveGravityWellSnappedPosition(
            x, y, draft.editId, inputKind || 'mouse', bypassSnap
          );
          draft.x = positioned.x;
          draft.y = positioned.y;
          this._commitGravityWellPlacement();
        } else if (draft.phase === 'awaiting') {
          var centered = this._resolveGravityWellSnappedPosition(
            x, y, draft.editId, inputKind || 'mouse', bypassSnap
          );
          draft.x = centered.x;
          draft.y = centered.y;
          draft.radius = this._clampGravityWellRadius(draft.radius);
          draft.phase = 'sizing';
          draft.dragging = true;
          this._gravityPointerId = pointerId;
	        this._refreshGravityWellInfluenceSnapshots([draft]);
          this._emitGravityWellsChange();
        } else if (!draft.dragging) {
          this._handleGravityWellPointerMove(x, y);
          this._commitGravityWellPlacement();
        }
        return true;
      }
	      var hit = this._hitTestGravityWell(x, y);
	      if (hit) {
	        return this._startGravityWellDrag(hit, x, y, pointerId);
	      }
      return false;
    }),
    (b.prototype._handleGravityWellPointerUp = function(x, y, pointerId, inputKind, bypassSnap) {
      if (this._gravityWellDrag && this._gravityWellDrag.pointerId === pointerId) {
        this._handleGravityWellPointerMove(x, y, inputKind, bypassSnap);
        this._stopGravityWellDrag(pointerId);
        return true;
      }
      var draft = this.gravityWellDraft;
      if (!draft || !draft.dragging || this._gravityPointerId !== pointerId) return false;
      this._handleGravityWellPointerMove(x, y, inputKind, bypassSnap);
      this._commitGravityWellPlacement();
      return true;
    }),
    (b.prototype._getGravityWellInformationRecords = function() {
      var result = { distanceRecords: [], metadataRecords: [], informationScope: null };
      if (this.options.gravityWellsEnabled === false) return result;
      var source = this.gravityWellDraft;
      var excludedId = source && source.editId ? source.editId : null;
      if (!source && this._gravityWellDrag) {
        excludedId = this._gravityWellDrag.id;
        source = this.getGravityWell(excludedId);
      }
      var metadataForWell = function(well) {
        var effectiveType = effectiveGravityWellType(well);
	      var influenceCount = this._gravityWellInfluenceSnapshots.get(well.id || 'gravity-well-draft');
	      var influenceLabel = null;
	      if (Number.isFinite(influenceCount)) {
	        influenceLabel = (Number.isFinite(well.strength) && well.strength === 0)
	          ? 'No influenced particles'
	          : (effectiveType === 'white' ? 'Repelling ' : 'Attracting ') + influenceCount +
	            ' ' + (influenceCount === 1 ? 'particle' : 'particles');
	      }
        return {
	        targetId: well.id || 'gravity-well-draft',
          x: well.x,
          y: well.y,
          radius: well.radius,
          positionLabel: 'X ' + Math.round(well.x) + ' px · Y ' + Math.round(well.y) + ' px',
          radiusLabel: 'Radius ' + Math.round(well.radius) + ' px',
          effectiveType: effectiveType,
          strengthMagnitude: Math.abs(Number.isFinite(well.strength) ? well.strength : 0),
	        behaviorLabel: (effectiveType === 'white' ? 'Repel ' : 'Absorb ') + formatGravityWellMagnitude(well),
	        influenceLabel: influenceLabel
        };
	    }.bind(this);
      var distanceBetween = function(first, second) {
        var dx = second.x - first.x;
        var dy = second.y - first.y;
        var distance = Math.sqrt(dx * dx + dy * dy);
        return {
          sourceId: first.id || 'gravity-well-draft',
          targetId: second.id,
          fromX: first.x,
          fromY: first.y,
          toX: second.x,
          toY: second.y,
          distance: distance,
          label: Math.round(distance) + ' px'
        };
      };

      if (source && Number.isFinite(source.x) && Number.isFinite(source.y)) {
	      if (this.gravityWellDraft) result.metadataRecords.push(metadataForWell(source));
        for (var i = 0; i < this.gravityWells.length; i++) {
          var target = this.gravityWells[i];
          if (target.id === excludedId) continue;
          result.distanceRecords.push(distanceBetween(source, target));
          result.metadataRecords.push(metadataForWell(target));
        }
        return result;
      }

      var informationWells = [];
      if (this.gravityWellInfoExpanded) {
        informationWells = this.gravityWells.slice();
        result.informationScope = 'all';
      } else if (this.selectedGravityWellIds && this.selectedGravityWellIds.size) {
        this.selectedGravityWellIds.forEach(function(id) {
          var selected = this.getGravityWell(id);
          if (selected) informationWells.push(selected);
        }, this);
        result.informationScope = 'selection';
      }
      for (var metadataIndex = 0; metadataIndex < informationWells.length; metadataIndex++) {
        result.metadataRecords.push(metadataForWell(informationWells[metadataIndex]));
      }
      for (var firstIndex = 0; firstIndex < informationWells.length; firstIndex++) {
        for (var secondIndex = firstIndex + 1; secondIndex < informationWells.length; secondIndex++) {
          result.distanceRecords.push(distanceBetween(informationWells[firstIndex], informationWells[secondIndex]));
        }
      }
      return result;
    }),
    (b.prototype._getGravityWellMeasurements = function() {
      return this._getGravityWellInformationRecords().distanceRecords;
    }),
    (b.prototype._getVisibleGravityWells = function() {
      if (this.options.gravityWellsEnabled === false) return [];
      var selectedId = this.selectedGravityWellId;
      var draft = this.gravityWellDraft;
      var visible = [];
      var prepareWell = function(well) {
        var prepared = Object.assign({}, well);
        var effectiveType = effectiveGravityWellType(prepared);
        if (effectiveType !== prepared.type) {
          prepared.type = effectiveType;
          prepared.strength = Math.abs(prepared.strength);
          var defaults = this._gravityWellDefaults(prepared.type);
          prepared.innerColor = defaults.innerColor;
          prepared.outerColor = defaults.outerColor;
        }
        return prepared;
      }.bind(this);
      for (var i = 0; i < this.gravityWells.length; i++) {
        var well = this.gravityWells[i];
        if (draft && draft.editId === well.id) continue;
        visible.push(Object.assign(prepareWell(well), {
          selected: well.id === selectedId || !!(this.selectedGravityWellIds && this.selectedGravityWellIds.has(well.id))
        }));
      }
      if (draft && Number.isFinite(draft.x) && Number.isFinite(draft.y)) {
        visible.push(Object.assign(prepareWell(draft), { draft: true, selected: true }));
      }
      return visible;
    }),
    (b.prototype._gravityWellUsesReducedMotion = function() {
      var motionMode = this.options.gravityWellMotion || 'system';
      var systemReducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      return motionMode === 'static' || (motionMode === 'system' && systemReducedMotion);
    }),
    (b.prototype._prepareGravityWellFrame = function() {
      this._frameGravityWells = this._getVisibleGravityWells();
      var reducedMotion = this._gravityWellUsesReducedMotion();
      this._gravityWellAlignmentSheenTime = reducedMotion ? 0 : performance.now() * 0.001;
      if (this.glRenderer && this.glRenderer.setGravityWells) {
        this.glRenderer.setGravityWells(this._frameGravityWells, {
          reducedMotion: reducedMotion,
          trails: !!this.options.trails
        });
      }
      if (!this._frameGravityWells.length) this._clearGravityWellOverlay();
    }),
    (b.prototype._ensureGravityWellOverlay = function() {
      if (!this._gravityWellOverlay) {
        var canvas = document.createElement('canvas');
        canvas.className = 'gravity-well-overlay';
        canvas.style.position = 'absolute';
        canvas.style.top = '0';
        canvas.style.left = '0';
        canvas.style.zIndex = '21';
        canvas.style.pointerEvents = 'none';
        canvas.setAttribute('aria-hidden', 'true');
        this.i.appendChild(canvas);
        this._gravityWellOverlay = canvas;
        this._gravityWellOverlayContext = canvas.getContext('2d');
      }
      var dpr = window.devicePixelRatio || 1;
      var width = this.i.size.width;
      var height = this.i.size.height;
      var backingWidth = Math.max(1, Math.floor(width * dpr));
      var backingHeight = Math.max(1, Math.floor(height * dpr));
      var overlay = this._gravityWellOverlay;
      if (overlay.width !== backingWidth || overlay.height !== backingHeight) {
        overlay.width = backingWidth;
        overlay.height = backingHeight;
        overlay.style.width = width + 'px';
        overlay.style.height = height + 'px';
      }
      overlay.style.display = 'block';
      var context = this._gravityWellOverlayContext;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.clearRect(0, 0, width, height);
      return context;
    }),
    (b.prototype._clearGravityWellOverlay = function() {
      if (!this._gravityWellOverlay || !this._gravityWellOverlayContext || !this.i) return;
      var dpr = window.devicePixelRatio || 1;
      this._gravityWellOverlayContext.setTransform(dpr, 0, 0, dpr, 0, 0);
      this._gravityWellOverlayContext.clearRect(0, 0, this.i.size.width, this.i.size.height);
      this._gravityWellOverlay.style.display = 'none';
    }),
    (b.prototype._getGravityWellOverlayLabelRect = function(context, lines, centerX, centerY) {
      var width = this.i.size.width;
      var height = this.i.size.height;
      var contentWidth = 0;
      for (var i = 0; i < lines.length; i++) {
        contentWidth = Math.max(contentWidth, context.measureText(lines[i]).width);
      }
      var labelWidth = Math.ceil(contentWidth) + 14;
      var labelHeight = lines.length > 1 ? lines.length * 14 + 10 : 22;
      var x = Math.max(labelWidth / 2 + 2, Math.min(width - labelWidth / 2 - 2, centerX));
      var y = Math.max(labelHeight / 2 + 2, Math.min(height - labelHeight / 2 - 2, centerY));
      return {
        x: x - labelWidth / 2,
        y: y - labelHeight / 2,
        width: labelWidth,
        height: labelHeight
      };
    }),
    (b.prototype._drawGravityWellOverlayLabel = function(context, lines, centerX, centerY, options) {
      options = options || {};
      context.save();
      context.globalCompositeOperation = 'source-over';
      context.font = options.font || '600 12px "Fira Code", monospace';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      var rect = options.rect || this._getGravityWellOverlayLabelRect(context, lines, centerX, centerY);
      var labelX = rect.x + rect.width / 2;
      var labelY = rect.y + rect.height / 2;
      context.fillStyle = options.background || 'rgba(0,0,0,0.78)';
      context.beginPath();
      if (context.roundRect) context.roundRect(rect.x, rect.y, rect.width, rect.height, 4);
      else context.rect(rect.x, rect.y, rect.width, rect.height);
      context.fill();
      if (options.border) {
        context.strokeStyle = options.border;
        context.lineWidth = 1;
        context.stroke();
      }
      context.fillStyle = options.color || 'rgba(255,255,255,0.96)';
      var lineHeight = 14;
      var firstLineY = labelY - (lines.length - 1) * lineHeight / 2;
      for (var i = 0; i < lines.length; i++) {
        context.fillText(lines[i], labelX, firstLineY + i * lineHeight + 0.5);
      }
      context.restore();
      return rect;
    }),
    (b.prototype._chooseGravityWellOverlayLabelRect = function(context, lines, candidates, occupied) {
      var chosen = null;
      var chosenArea = Infinity;
      for (var i = 0; i < candidates.length; i++) {
        var candidate = candidates[i];
        var rect = this._getGravityWellOverlayLabelRect(context, lines, candidate.x, candidate.y);
        var overlapArea = this._gravityWellOverlayOverlapArea(rect, occupied);
        if (overlapArea < chosenArea) {
          chosen = rect;
          chosenArea = overlapArea;
        }
        if (overlapArea === 0) return rect;
      }
      return chosen;
    }),
    (b.prototype._gravityWellOverlayOverlapArea = function(rect, occupied) {
      var area = 0;
      for (var i = 0; i < occupied.length; i++) {
        var other = occupied[i];
        var overlapWidth = Math.max(0, Math.min(rect.x + rect.width, other.x + other.width) - Math.max(rect.x, other.x));
        var overlapHeight = Math.max(0, Math.min(rect.y + rect.height, other.y + other.height) - Math.max(rect.y, other.y));
        area += overlapWidth * overlapHeight;
      }
      return area;
    }),
    (b.prototype._drawGravityWellCoordinateGuides = function(context, guide, occupied, layout) {
      if (!context || !guide) return;
      var guideDpr = window.devicePixelRatio || 1;
      var alignGuideCoordinate = function(value) {
        return (Math.round(value * guideDpr) + 0.5) / guideDpr;
      };
      var xAligned = guide.alignedXTargetIds.length > 0;
      var yAligned = guide.alignedYTargetIds.length > 0;
      var xVirtual = guide.snapXTarget && guide.snapXTarget.kind === 'canvas'
        ? guide.snapXTarget
        : (guide.previewXTarget && guide.previewXTarget.kind === 'canvas' ? guide.previewXTarget : null);
      var yVirtual = guide.snapYTarget && guide.snapYTarget.kind === 'canvas'
        ? guide.snapYTarget
        : (guide.previewYTarget && guide.previewYTarget.kind === 'canvas' ? guide.previewYTarget : null);
      context.save();
      context.globalCompositeOperation = 'source-over';
      context.lineCap = 'butt';
      context.setLineDash([]);
      context.lineDashOffset = 0;

      for (var fractionIndex = 0; fractionIndex < gravityWellGuideFractions.length; fractionIndex++) {
        var fraction = gravityWellGuideFractions[fractionIndex];
        var xValue = this.i.size.width * fraction.value;
        var xDrawValue = alignGuideCoordinate(xValue);
        var xSnapped = !guide.bypassSnap && guide.snapXTarget &&
          guide.snapXTarget.kind === 'canvas' && guide.snapXTarget.fraction === fraction.value;
        var isCenter = fraction.tier === 'center';
        var isMinor = fraction.tier === 'minor';
        context.lineWidth = xSnapped ? 1.7 : (isCenter ? 1.1 : (isMinor ? 0.55 : 0.85));
        context.strokeStyle = xSnapped
          ? 'rgba(102,225,255,0.92)'
          : (isCenter ? 'rgba(174,239,255,0.34)'
            : (isMinor ? 'rgba(174,239,255,0.12)' : 'rgba(174,239,255,0.22)'));
        context.beginPath();
        context.moveTo(xDrawValue, 0);
        context.lineTo(xDrawValue, this.i.size.height);
        context.stroke();
        layout.gridLines.push({
          axis: 'x', value: xValue, fraction: fraction.value,
          fractionLabel: fraction.label, tier: fraction.tier,
          state: xSnapped ? 'snapped' : (isCenter ? 'center' : 'idle')
        });

        var yValue = this.i.size.height * fraction.value;
        var yDrawValue = alignGuideCoordinate(yValue);
        var ySnapped = !guide.bypassSnap && guide.snapYTarget &&
          guide.snapYTarget.kind === 'canvas' && guide.snapYTarget.fraction === fraction.value;
        context.lineWidth = ySnapped ? 1.7 : (isCenter ? 1.1 : (isMinor ? 0.55 : 0.85));
        context.strokeStyle = ySnapped
          ? 'rgba(255,190,86,0.92)'
          : (isCenter ? 'rgba(255,213,145,0.34)'
            : (isMinor ? 'rgba(255,213,145,0.12)' : 'rgba(255,213,145,0.22)'));
        context.beginPath();
        context.moveTo(0, yDrawValue);
        context.lineTo(this.i.size.width, yDrawValue);
        context.stroke();
        layout.gridLines.push({
          axis: 'y', value: yValue, fraction: fraction.value,
          fractionLabel: fraction.label, tier: fraction.tier,
          state: ySnapped ? 'snapped' : (isCenter ? 'center' : 'idle')
        });
      }

      if (xVirtual) {
        layout.snapGuides.push({
          axis: 'x', kind: 'canvas', state: guide.snapXTarget === xVirtual ? 'snapped' : 'preview',
          value: xVirtual.value, fraction: xVirtual.fraction
        });
      }
      if (yVirtual) {
        layout.snapGuides.push({
          axis: 'y', kind: 'canvas', state: guide.snapYTarget === yVirtual ? 'snapped' : 'preview',
          value: yVirtual.value, fraction: yVirtual.fraction
        });
      }

      context.setLineDash([]);
      var centerX = this.i.size.width / 2;
      var centerY = this.i.size.height / 2;
      context.lineWidth = 1.5;
      context.strokeStyle = 'rgba(0,0,0,0.86)';
      context.fillStyle = 'rgba(102,225,255,0.96)';
      context.beginPath();
      context.arc(centerX, centerY, 4.5, Math.PI / 2, Math.PI * 1.5);
      context.lineTo(centerX, centerY);
      context.closePath();
      context.fill();
      context.fillStyle = 'rgba(255,190,86,0.96)';
      context.beginPath();
      context.arc(centerX, centerY, 4.5, -Math.PI / 2, Math.PI / 2);
      context.lineTo(centerX, centerY);
      context.closePath();
      context.fill();
      context.beginPath();
      context.arc(centerX, centerY, 4.5, 0, Math.PI * 2);
      context.stroke();
      layout.centerMarker = {
        visible: true,
        x: centerX,
        y: centerY,
        radius: 4.5,
        colors: ['cyan', 'amber']
      };

      context.setLineDash([5, 5]);

      context.lineWidth = xAligned ? 1.5 : 1;
      context.strokeStyle = xAligned ? 'rgba(102,225,255,0.92)' : 'rgba(102,225,255,0.48)';
      context.beginPath();
      context.moveTo(guide.x, 0);
      context.lineTo(guide.x, guide.y);
      context.stroke();

      context.lineWidth = yAligned ? 1.5 : 1;
      context.strokeStyle = yAligned ? 'rgba(255,190,86,0.92)' : 'rgba(255,190,86,0.48)';
      context.beginPath();
      context.moveTo(0, guide.y);
      context.lineTo(guide.x, guide.y);
      context.stroke();
      context.restore();

      context.font = '600 12px "Fira Code", monospace';
      var xCandidates = [
        { x: guide.x, y: Math.max(18, guide.y / 2) },
        { x: guide.x, y: Math.max(18, guide.y / 3) }
      ];
      var xChosen = this._chooseGravityWellOverlayLabelRect(context, [guide.xLabel], xCandidates, occupied);
      var xRect = this._drawGravityWellOverlayLabel(
        context,
        [guide.xLabel],
        xChosen.x + xChosen.width / 2,
        xChosen.y + xChosen.height / 2,
        { rect: xChosen, border: 'rgba(102,225,255,0.68)', color: 'rgba(220,250,255,0.98)' }
      );
      occupied.push(xRect);
      var yCandidates = [
        { x: Math.max(28, guide.x / 2), y: guide.y },
        { x: Math.max(28, guide.x / 3), y: guide.y }
      ];
      var yChosen = this._chooseGravityWellOverlayLabelRect(context, [guide.yLabel], yCandidates, occupied);
      var yRect = this._drawGravityWellOverlayLabel(
        context,
        [guide.yLabel],
        yChosen.x + yChosen.width / 2,
        yChosen.y + yChosen.height / 2,
        { rect: yChosen, border: 'rgba(255,190,86,0.68)', color: 'rgba(255,239,211,0.98)' }
      );
      occupied.push(yRect);
      layout.guideLabels.push({ axis: 'x', rect: xRect }, { axis: 'y', rect: yRect });

      if (guide.centered) {
        context.save();
        context.globalCompositeOperation = 'source-over';
        context.lineWidth = 1.75;
        context.strokeStyle = 'rgba(255,255,255,0.9)';
        context.beginPath();
        context.moveTo(guide.x - 13, guide.y);
        context.lineTo(guide.x + 13, guide.y);
        context.moveTo(guide.x, guide.y - 13);
        context.lineTo(guide.x, guide.y + 13);
        context.stroke();
        context.beginPath();
        context.arc(guide.x, guide.y, 5, 0, Math.PI * 2);
        context.stroke();
        context.restore();
        context.font = '600 12px "Fira Code", monospace';
        var centeredOffset = Math.max(42, guide.radius * 0.34 + 30);
        var centeredChosen = this._chooseGravityWellOverlayLabelRect(
          context,
          ['Centered'],
          [
            { x: guide.x, y: guide.y + centeredOffset },
            { x: guide.x, y: guide.y - centeredOffset }
          ],
          occupied
        );
        var centeredRect = this._drawGravityWellOverlayLabel(
          context,
          ['Centered'],
          centeredChosen.x + centeredChosen.width / 2,
          centeredChosen.y + centeredChosen.height / 2,
          { rect: centeredChosen, border: 'rgba(255,255,255,0.46)', color: 'rgba(255,255,255,0.98)' }
        );
        occupied.push(centeredRect);
        layout.centerLabels.push({ label: 'Centered', rect: centeredRect });
      }
    }),
    (b.prototype._drawGravityWellEqualGapIndicators = function(context, guide, occupied, layout) {
      if (!context || !guide) return;
      var targets = [
        { axis: 'x', snapped: guide.snapXTarget, preview: guide.previewXTarget },
        { axis: 'y', snapped: guide.snapYTarget, preview: guide.previewYTarget }
      ];
      for (var targetIndex = 0; targetIndex < targets.length; targetIndex++) {
        var entry = targets[targetIndex];
        var target = entry.snapped && entry.snapped.kind === 'equal-gap'
          ? entry.snapped
          : (entry.preview && entry.preview.kind === 'equal-gap' ? entry.preview : null);
        if (!target || !target.points || target.points.length !== 3) continue;
        var snapped = target === entry.snapped;
        var points = target.points;
        context.save();
        context.globalCompositeOperation = 'source-over';
        context.lineCap = 'round';
        context.lineWidth = snapped ? 1.5 : 1;
        context.strokeStyle = snapped ? 'rgba(210,190,255,0.82)' : 'rgba(210,190,255,0.26)';
        context.beginPath();
        if (entry.axis === 'x') {
          context.moveTo(points[0], target.otherValue);
          context.lineTo(points[2], target.otherValue);
          for (var xIndex = 0; xIndex < points.length; xIndex++) {
            context.moveTo(points[xIndex], target.otherValue - 5);
            context.lineTo(points[xIndex], target.otherValue + 5);
          }
        } else {
          context.moveTo(target.otherValue, points[0]);
          context.lineTo(target.otherValue, points[2]);
          for (var yIndex = 0; yIndex < points.length; yIndex++) {
            context.moveTo(target.otherValue - 5, points[yIndex]);
            context.lineTo(target.otherValue + 5, points[yIndex]);
          }
        }
        context.stroke();
        context.restore();

        var midpoint = (points[0] + points[2]) / 2;
        var labelCandidates = entry.axis === 'x'
          ? [{ x: midpoint, y: target.otherValue + 42 }, { x: midpoint, y: target.otherValue - 42 }]
          : [{ x: target.otherValue + 54, y: midpoint }, { x: target.otherValue - 54, y: midpoint }];
        context.font = '600 12px "Fira Code", monospace';
        var chosen = this._chooseGravityWellOverlayLabelRect(
          context,
          [target.label || 'Equal gap'],
          labelCandidates,
          occupied
        );
        var rect = this._drawGravityWellOverlayLabel(
          context,
          [target.label || 'Equal gap'],
          chosen.x + chosen.width / 2,
          chosen.y + chosen.height / 2,
          {
            rect: chosen,
            background: snapped ? 'rgba(18,12,30,0.84)' : 'rgba(18,12,30,0.64)',
            border: snapped ? 'rgba(210,190,255,0.58)' : 'rgba(210,190,255,0.24)',
            color: snapped ? 'rgba(242,235,255,0.98)' : 'rgba(242,235,255,0.68)'
          }
        );
        occupied.push(rect);
        layout.equalGapIndicators.push({
          axis: entry.axis,
          state: snapped ? 'snapped' : 'preview',
          label: target.label || 'Equal gap',
          sourceIds: target.sourceIds.slice(),
          points: points.slice(),
          rect: rect
        });
      }
    }),
    (b.prototype._drawGravityWellMeasurements = function(context, measurements, occupied, layout) {
      if (!context || !measurements || !measurements.length) return;
      context.save();
      context.globalCompositeOperation = 'source-over';
      context.lineCap = 'round';
      context.lineWidth = 1;
      context.strokeStyle = 'rgba(255,255,255,0.46)';
      context.font = '600 12px "Fira Code", monospace';

      for (var i = 0; i < measurements.length; i++) {
        var measurement = measurements[i];
        var dx = measurement.toX - measurement.fromX;
        var dy = measurement.toY - measurement.fromY;
        var length = Math.max(0.0001, measurement.distance);
        var normalX = -dy / length;
        var normalY = dx / length;

        context.beginPath();
        context.moveTo(measurement.fromX, measurement.fromY);
        context.lineTo(measurement.toX, measurement.toY);
        context.stroke();

        context.beginPath();
        context.moveTo(measurement.fromX - normalX * 5, measurement.fromY - normalY * 5);
        context.lineTo(measurement.fromX + normalX * 5, measurement.fromY + normalY * 5);
        context.moveTo(measurement.toX - normalX * 5, measurement.toY - normalY * 5);
        context.lineTo(measurement.toX + normalX * 5, measurement.toY + normalY * 5);
        context.stroke();

      }
      context.restore();

      for (var labelIndex = 0; labelIndex < measurements.length; labelIndex++) {
        var labelMeasurement = measurements[labelIndex];
        var labelDx = labelMeasurement.toX - labelMeasurement.fromX;
        var labelDy = labelMeasurement.toY - labelMeasurement.fromY;
        var labelLength = Math.max(0.0001, labelMeasurement.distance);
        var labelNormalX = -labelDy / labelLength;
        var labelNormalY = labelDx / labelLength;
        var midpointX = (labelMeasurement.fromX + labelMeasurement.toX) / 2;
        var midpointY = (labelMeasurement.fromY + labelMeasurement.toY) / 2;
        context.font = '600 12px "Fira Code", monospace';
        var chosen = this._chooseGravityWellOverlayLabelRect(
          context,
          [labelMeasurement.label],
          [
            { x: midpointX + labelNormalX * 18, y: midpointY + labelNormalY * 18 },
            { x: midpointX - labelNormalX * 18, y: midpointY - labelNormalY * 18 },
            { x: midpointX, y: midpointY }
          ],
          occupied
        );
        var rect = this._drawGravityWellOverlayLabel(
          context,
          [labelMeasurement.label],
          chosen.x + chosen.width / 2,
          chosen.y + chosen.height / 2,
          { rect: chosen }
        );
        occupied.push(rect);
        layout.distanceLabels.push({
          sourceId: labelMeasurement.sourceId,
          targetId: labelMeasurement.targetId,
          rect: rect
        });
      }
    }),
    (b.prototype._drawGravityWellMetadata = function(context, measurements, occupied, layout) {
      if (!context || !measurements || !measurements.length) return;
      context.font = '600 12px "Fira Code", monospace';
      for (var i = 0; i < measurements.length; i++) {
        var measurement = measurements[i];
	      var lines = [measurement.positionLabel, measurement.radiusLabel, measurement.behaviorLabel];
	      if (measurement.influenceLabel) lines.push(measurement.influenceLabel);
        var verticalExtent = Math.max(14, measurement.radius * 0.48);
        var horizontalExtent = Math.max(18, measurement.radius * 0.55);
        var candidates = [
          { x: measurement.x, y: measurement.y + verticalExtent + 36 },
          { x: measurement.x, y: measurement.y - verticalExtent - 36 },
          { x: measurement.x + horizontalExtent + 62, y: measurement.y },
          { x: measurement.x - horizontalExtent - 62, y: measurement.y }
        ];
        var chosen = this._chooseGravityWellOverlayLabelRect(context, lines, candidates, occupied);
        var rect = this._drawGravityWellOverlayLabel(
          context,
          lines,
          chosen.x + chosen.width / 2,
          chosen.y + chosen.height / 2,
          { rect: chosen, background: 'rgba(7,10,18,0.86)', border: 'rgba(255,255,255,0.24)' }
        );
        occupied.push(rect);
        layout.metadataLabels.push({ targetId: measurement.targetId, lines: lines, rect: rect });
      }
    }),
    (b.prototype._drawGravityWellAlignmentSheen = function(context, guide, layout) {
      if (!context || !guide) return;
      var xTargets = new Set(guide.alignedXTargetIds);
      var yTargets = new Set(guide.alignedYTargetIds);
      var gapTargets = new Set(guide.equalGapSourceIds || []);
      var targets = [];
      var activeTarget = guide.activeId ? this.getGravityWell(guide.activeId) : null;
      targets.push(activeTarget || {
        id: 'gravity-well-draft',
        x: guide.x,
        y: guide.y,
        radius: guide.radius
      });
      var targetIds = new Set();
      xTargets.forEach(function(id) { targetIds.add(id); });
      yTargets.forEach(function(id) { targetIds.add(id); });
      gapTargets.forEach(function(id) {
        targetIds.add(id);
      });
      targetIds.forEach(function(id) {
        var well = this.getGravityWell(id);
        if (well) targets.push(well);
      }, this);
      var sheenPhase = (0.5 + this._gravityWellAlignmentSheenTime * 0.18) % 1;
      for (var i = 0; i < targets.length; i++) {
        var target = targets[i];
        if (!target || !Number.isFinite(target.x) || !Number.isFinite(target.y)) continue;
        var coreRadius = Math.max(4, (Number.isFinite(target.radius) ? target.radius : 0) * 0.18);
        var halfWidth = coreRadius * 0.86;
        var lensY = target.y - coreRadius * 0.24;
        var lensHalfHeight = coreRadius * 0.22;
        context.save();
        context.globalCompositeOperation = 'source-over';
        context.beginPath();
        context.moveTo(target.x - halfWidth, lensY);
        context.bezierCurveTo(
          target.x - halfWidth * 0.42, lensY - lensHalfHeight,
          target.x + halfWidth * 0.42, lensY - lensHalfHeight,
          target.x + halfWidth, lensY
        );
        context.bezierCurveTo(
          target.x + halfWidth * 0.42, lensY + lensHalfHeight,
          target.x - halfWidth * 0.42, lensY + lensHalfHeight,
          target.x - halfWidth, lensY
        );
        context.closePath();
        var base = context.createLinearGradient(target.x - halfWidth, lensY, target.x + halfWidth, lensY);
        base.addColorStop(0, 'rgba(255,173,42,0.12)');
        base.addColorStop(0.5, 'rgba(255,199,72,0.62)');
        base.addColorStop(1, 'rgba(255,173,42,0.12)');
        context.fillStyle = base;
        context.fill();
        context.clip();
        var sweepX = target.x - halfWidth + halfWidth * 2 * sheenPhase;
        var sweepWidth = Math.max(3, coreRadius * 0.34);
        var sweep = context.createLinearGradient(sweepX - sweepWidth, lensY, sweepX + sweepWidth, lensY);
        sweep.addColorStop(0, 'rgba(255,224,148,0)');
        sweep.addColorStop(0.44, 'rgba(255,219,126,0.18)');
        sweep.addColorStop(0.5, 'rgba(255,247,204,0.72)');
        sweep.addColorStop(0.56, 'rgba(255,219,126,0.18)');
        sweep.addColorStop(1, 'rgba(255,224,148,0)');
        context.fillStyle = sweep;
        context.fillRect(target.x - halfWidth, lensY - lensHalfHeight, halfWidth * 2, lensHalfHeight * 2);
        context.restore();
        layout.alignmentSheenTargetIds.push(target.id);
      }
    }),
    (b.prototype._drawGravityWellFallback = function(wells) {
      var context = this._ensureGravityWellOverlay();
      for (var i = 0; i < wells.length; i++) {
        var well = wells[i];
        var radius = well.radius;
        context.save();
        context.translate(well.x, well.y);
        context.scale(1, 0.24);
        context.globalCompositeOperation = 'lighter';
        var disc = context.createRadialGradient(0, 0, radius * 0.18, 0, 0, radius * 1.35);
        disc.addColorStop(0, well.innerColor);
        disc.addColorStop(0.42, well.innerColor);
        disc.addColorStop(0.72, well.outerColor);
        disc.addColorStop(1, 'rgba(0,0,0,0)');
        context.strokeStyle = disc;
        context.lineWidth = Math.max(8, radius * 0.18);
        context.beginPath();
        context.arc(0, 0, radius * 0.78, 0, Math.PI * 2);
        context.stroke();
        context.restore();

        context.save();
        context.globalCompositeOperation = 'source-over';
        var coreRadius = radius * 0.18;
        if (well.type === 'white') {
          var coreGlow = context.createRadialGradient(well.x, well.y, 0, well.x, well.y, coreRadius * 1.8);
          coreGlow.addColorStop(0, '#ffffff');
          coreGlow.addColorStop(0.55, well.innerColor);
          coreGlow.addColorStop(1, 'rgba(223,252,255,0)');
          context.fillStyle = coreGlow;
        } else {
          context.fillStyle = '#000000';
        }
        context.globalAlpha = well.type === 'white' ? 0.62 : 1;
        context.beginPath();
        context.arc(well.x, well.y, well.type === 'white' ? coreRadius * 1.8 : coreRadius, 0, Math.PI * 2);
        context.fill();
        if (well.selected || well.draft) {
          context.globalCompositeOperation = 'lighter';
          context.globalAlpha = 0.2;
          var selectionAura = context.createRadialGradient(
            well.x, well.y, coreRadius * 0.9,
            well.x, well.y, radius * 1.5
          );
          selectionAura.addColorStop(0, 'rgba(0,0,0,0)');
          selectionAura.addColorStop(0.38, well.innerColor);
          selectionAura.addColorStop(0.72, well.outerColor);
          selectionAura.addColorStop(1, 'rgba(0,0,0,0)');
          context.fillStyle = selectionAura;
          context.beginPath();
          context.arc(well.x, well.y, radius * 1.5, 0, Math.PI * 2);
          context.fill();
        }
        context.restore();
      }
      return context;
    }),
    (b.prototype._finishGravityWellFrame = function() {
      var wells = this._frameGravityWells || [];
      if (!wells.length) {
        this._gravityWellMeasurements = [];
        this._gravityWellGuideState = null;
        this._gravityWellOverlayLayout = null;
        this._clearGravityWellOverlay();
        return;
      }
      var information = this._getGravityWellInformationRecords();
      var measurements = information.distanceRecords;
      var metadata = information.metadataRecords;
      var guide = this._getGravityWellGuideState();
      this._gravityWellMeasurements = measurements;
      this._gravityWellGuideState = guide;
      var hasOverlayInformation = !!(guide || measurements.length || metadata.length);
      this._gravityWellOverlayLayout = hasOverlayInformation ? {
        guideLabels: [],
        snapGuides: [],
        gridLines: [],
        equalGapIndicators: [],
        centerLabels: [],
        centerMarker: { visible: false },
        distanceLabels: [],
        metadataLabels: [],
        distanceRecords: measurements.map(function(record) { return Object.assign({}, record); }),
        metadataRecords: metadata.map(function(record) { return Object.assign({}, record); }),
        informationScope: information.informationScope,
        selectionMarkers: (this._selectionMarkerDiagnostics || []).map(function(marker) {
          return Object.assign({}, marker);
        }),
        alignmentSheenTargetIds: []
      } : null;
      var renderer = this.glRenderer;
      var webglRendered = !!(renderer && renderer.gl && renderer.gravityWellRenderer &&
        !renderer.gravityWellCompositionFailed && !renderer.gravityWellRenderer.failed);
      var context = null;
      if (webglRendered && this.options.trails) {
        context = this._ensureGravityWellOverlay();
        context.drawImage(
          renderer.canvas,
          0, 0, renderer.canvas.width, renderer.canvas.height,
          0, 0, this.i.size.width, this.i.size.height
        );
      } else if (!webglRendered) {
        context = this._drawGravityWellFallback(wells);
      } else if (hasOverlayInformation) {
        context = this._ensureGravityWellOverlay();
      } else {
        this._clearGravityWellOverlay();
      }
      if (!hasOverlayInformation) return;
      var layout = this._gravityWellOverlayLayout;
      var occupied = [];
      if (guide) {
        var activeCoreExtent = Math.max(26, guide.radius * 0.34);
        occupied.push({
          x: guide.x - activeCoreExtent,
          y: guide.y - activeCoreExtent,
          width: activeCoreExtent * 2,
          height: activeCoreExtent * 2
        });
        this._drawGravityWellAlignmentSheen(context, guide, layout);
        this._drawGravityWellCoordinateGuides(context, guide, occupied, layout);
        this._drawGravityWellEqualGapIndicators(context, guide, occupied, layout);
      }
      if (measurements.length) {
        this._drawGravityWellMeasurements(context, measurements, occupied, layout);
      }
      if (metadata.length) this._drawGravityWellMetadata(context, metadata, occupied, layout);
    }),
    (b.prototype.init = function () {
      if (
        ((this.k = document.createElement("div")),
        this.i.appendChild(this.k),
        // Always use the external PerformanceMonitor module
        (this.performanceMonitor = window.ParticleNetworkPerformanceMonitor ? 
          new window.ParticleNetworkPerformanceMonitor(this.i, {
            showOverlay: this.options.performanceOverlay // Pass initial visibility from options
          }) : null),
        this.l(this.k, { position: "absolute", top: 0, left: 0, bottom: 0, right: 0, "z-index": 1 }),
        /(^#[0-9A-F]{6}$)|(^#[0-9A-F]{3}$)/i.test(this.options.background))
      ) {
        this.l(this.k, { background: this.options.background });
      } else {
        if (!/\.(gif|jpg|jpeg|tiff|png)$/i.test(this.options.background)) {
          console.error("Invalid background image or hexadecimal color");
          return false;
        }
        this.l(this.k, {
          background: 'url("' + this.options.background + '") no-repeat center',
          "background-size": "cover",
        });
      }

      if (!/(^#[0-9A-F]{6}$)|(^#[0-9A-F]{3}$)/i.test(this.options.particleColor)) {
        console.error("Invalid particleColor hexadecimal color");
        return false;
      }

      // Canvas setup (DPR-aware, absolute overlay)
      this.canvas = document.createElement("canvas");
      this.i.appendChild(this.canvas);
      this.g = this.canvas.getContext("2d");
      this.dpr = window.devicePixelRatio || 1;
      this.l(this.canvas, { "z-index": "20", position: "absolute", top: 0, left: 0 });
      // CSS size
      this.canvas.style.width = this.i.size.width + 'px';
      this.canvas.style.height = this.i.size.height + 'px';
      // Backing store size
      this.canvas.width = Math.max(1, Math.floor(this.i.size.width * this.dpr));
      this.canvas.height = Math.max(1, Math.floor(this.i.size.height * this.dpr));
      // Scale so drawing uses CSS pixels
      this.g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      // Ensure this canvas sits above GL lines canvas (which uses zIndex 19)
      // so particles (and trail effect) render on top
      this.canvas.style.position = 'absolute';
      this.canvas.style.top = '0';
      this.canvas.style.left = '0';
      this.canvas.style.zIndex = '20';

      // Color setups
      this.startColorRgb = hexToRgb(this.options.startColor);
      this.endColorRgb = hexToRgb(this.options.endColor);
      // Method names in the settings already match the ColorDiffMethod values.
      this.regenerateLineColors = function() {
        if (!this.options.lineColorCycling) return;
        this.lineHue1 = generateRandomColor();
        this.lineHue2 = window.ColorUtils
          ? window.ColorUtils.generateDistinctColor(
              this.lineHue1, this.options.colorDifferentiationMethod, this.options.colorDifferentiationOptions
            )
          : generateDistinctColor(this.lineHue1, 50);
        if (!Number.isFinite(this.lineHue2)) this.lineHue2 = (this.lineHue1 + 180) % 360;
        this._lineHue2Offset = (this.lineHue2 - this.lineHue1 + 360) % 360;
      };
      this.regenerateLineColors();

      // Initialize grid variables
      this.initGrid();

      // Try WebGL line renderer (keeps gradients at scale) under the 2D particles
      if (window.ParticleNetworkRendererGL) {
        try {
          this.glRenderer = new window.ParticleNetworkRendererGL(this.i, { zIndex: 19 });
          if (!this.glRenderer.gl) {
            this.glRenderer.destroy();
            this.glRenderer = null;
          }
          if (this.glRenderer) {
            const renderer = this.glRenderer;
            renderer.canvas.addEventListener('webglcontextlost', (event) => {
              event.preventDefault();
              this._lostGlRenderer = renderer;
              this.glRenderer = null;
              this._ensureAnimationLoop();
            });
            renderer.canvas.addEventListener('webglcontextrestored', () => {
              if (this._lostGlRenderer !== renderer) return;
              try {
                renderer.initResources(this.i.size.width, this.i.size.height);
                this.glRenderer = renderer;
                this._lostGlRenderer = null;
                this._ensureAnimationLoop();
              } catch (error) {
                console.warn('WebGL restore failed, continuing with Canvas 2D', error);
              }
            });
          }
        } catch (e) {
          this.glRenderer = null;
          console.warn('GL renderer init failed:', e);
        }
      }

      // Resize event listener
      // Unified resize helper
      this._rebuildOnResize = function() {
        // Read CSS size
        const w = this.i.offsetWidth || 0;
        const h = this.i.offsetHeight || 0;
        // If layout not settled, retry shortly
        if (!w || !h) {
          clearTimeout(this.m);
          this.m = setTimeout(this._rebuildOnResize, 100);
          return;
        }

        const nextDpr = window.devicePixelRatio || 1;
        if (w === this.i.size.width && h === this.i.size.height && nextDpr === this.dpr) {
          return;
        }

        const scaleX = this.i.size.width ? w / this.i.size.width : 1;
        const scaleY = this.i.size.height ? h / this.i.size.height : 1;
        this.i.size.width = w;
        this.i.size.height = h;

        // Update DPR-aware canvas sizing
        this.dpr = nextDpr;
        this.canvas.style.width = w + 'px';
        this.canvas.style.height = h + 'px';
        this.canvas.width = Math.max(1, Math.floor(w * this.dpr));
        this.canvas.height = Math.max(1, Math.floor(h * this.dpr));
        this.g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        this._refreshGravityWellSnapAfterResize();
        this._gravityWellPresetViewport = null;

        // Density determines the initial population only. A viewport change must
        // preserve the user's count, identities, velocities and selection.
        if (scaleX !== 1 || scaleY !== 1) {
          this._cancelObjectSelection();
          for (let index = 0; index < this.numParticles; index++) {
            this.posX[index] *= scaleX;
            this.posY[index] *= scaleY;
          }
          this._syncObjectsFromSoA();
        }
        this._clearSelectionOverlay();

        // Re-init grid
        this.initGrid();
        if (this._reflowGravityWellPreset(true)) this._emitGravityWellsChange();

        // Resize GL with CSS size (not DPR-scaled backing store)
        if (this.glRenderer && this.glRenderer.resize) {
          this.glRenderer.resize(w, h);
        }

        this._ensureAnimationLoop();
      }.bind(this);

      if (typeof ResizeObserver !== 'undefined') {
        this._resizeObserver = new ResizeObserver(function() {
          if (!this._destroyed && this._rebuildOnResize) this._rebuildOnResize();
        }.bind(this));
        this._resizeObserver.observe(this.i);
      }

      window.addEventListener(
        "resize",
        function () {
          clearTimeout(this.m);
          this._rebuildOnResize();
          // Some layout changes settle just after the resize event. The
          // leading sync fixes interaction immediately; this trailing sync
          // catches the final container dimensions without a 500 ms gap.
          this.m = setTimeout(this._rebuildOnResize, 100);
        }.bind(this)
      );

      // Particle array initialization (use logical dimensions, not DPR-scaled)
      this.o = [];
      var initialLogicalArea = this.i.size.width * this.i.size.height;
      var initialParticleTarget = this._initialDesktopParticleCount !== null &&
        !(this._mobileLayoutMedia && this._mobileLayoutMedia.matches)
        ? this._initialDesktopParticleCount
        : initialLogicalArea / this.options.density;
      for (var a = 0; a < initialParticleTarget; a++) {
        var particle = new c(this);
        particle.index = a;
        this.o.push(particle);
      }
      // Initialize SoA typed arrays from created particles (exclude interactive pointer)
      this._initSoAFromObjects(this.o.length);
      if (this.performanceMonitor && this.performanceMonitor.setParticleCount) {
        this.performanceMonitor.setParticleCount(this.numParticles);
      }

      // Interactive particle setup
      if (this.options.interactive) {
        this.p = new c(this);
        this.p.velocity = { x: 0, y: 0 };
        this.p.index = this.o.length; // not part of SoA buffers

        // Mouse events
        var updateMousePosition = function (a) {
            var pos = this._mapToCanvas(a);
            var x = pos.x, y = pos.y;
            if (this.attractionForce) { this.attractionForce.x = x; this.attractionForce.y = y; }
            if (this.repulsionForce) { this.repulsionForce.x = x; this.repulsionForce.y = y; }
            this.p.x = x; this.p.y = y;
            if (this._cursorCapturePending) {
              this._cursorCapturePending.x = x;
              this._cursorCapturePending.y = y;
            }
            if (this._cursorCaptureActive && this._cursorCapturePoint) {
              this._cursorCapturePoint.x = x;
              this._cursorCapturePoint.y = y;
              if (!this.repulsionForce) this.repulsionForce = { x: x, y: y };
              this.repulsionForce.x = x;
              this.repulsionForce.y = y;
            }
            // If hold-to-gather active, keep repulsion-based gather locked to pointer (repulsionForce is attractive here)
            if (this._gatherActive) {
              if (!this.repulsionForce) this.repulsionForce = { x: x, y: y };
              this.repulsionForce.x = x; this.repulsionForce.y = y;
            }
            if (this._middleSpawnActive) {
              if ((a.buttons & 4) === 0) this._stopMiddleMouseSpawn();
              else this._middleSpawnPointer = { x: x, y: y };
            }
          }.bind(this);

        this.canvas.addEventListener("mousemove", updateMousePosition);
        window.addEventListener("mousemove", function(a) {
          if (!this.repulsionForce && !this.attractionForce && !this._middleSpawnActive &&
              !this._cursorCapturePending && !this._cursorCaptureActive && !this._gravityWellDrag) return;
          updateMousePosition(a);
        }.bind(this));

        document.addEventListener("contextmenu", function (a) {
          a.preventDefault();
        });

        this.canvas.addEventListener(
          "mousedown",
          function (a) {
            if (this._cursorCapturePending || this._cursorCaptureActive) return;
            var pos = this._mapToCanvas(a);
            var x = pos.x, y = pos.y;
            if (a.button === 0) { this.repulsionForce = { x: x, y: y }; }
            else if (a.button === 2) { this.attractionForce = { x: x, y: y }; }
            else if (a.button === 1) {
              this._startMiddleMouseSpawn(x, y);
              a.preventDefault();
            }
          }.bind(this)
        );

        this.canvas.addEventListener(
          "mouseup",
          function (a) {
            if (a.button === 0) {
              if (this._cursorCapturePending || this._cursorCaptureActive) this._stopCursorCapture();
              else this.repulsionForce = null;
            } else if (a.button === 2) {
              this.attractionForce = null;
            } else if (a.button === 1) {
              this._stopMiddleMouseSpawn();
              a.preventDefault();
            }
          }.bind(this)
        );

        this.canvas.addEventListener('auxclick', function(a) {
          if (a.button === 1) a.preventDefault();
        });
        this.canvas.addEventListener('mouseleave', function() {
          this._stopMiddleMouseSpawn();
        }.bind(this));
        document.addEventListener('mouseup', function(a) {
          if (a.button === 0) {
            this._stopGravityWellDrag('mouse');
            if (this._cursorCapturePending || this._cursorCaptureActive) this._stopCursorCapture();
            else this.repulsionForce = null;
          }
          else if (a.button === 2) this.attractionForce = null;
          else if (a.button === 1) this._stopMiddleMouseSpawn();
        }.bind(this));
        window.addEventListener('blur', function() {
          this._stopMiddleMouseSpawn();
          this._stopGravityWellDrag();
          this._stopObjectSelectionDrag();
          this._cancelObjectSelection();
          this._clearInteractivePointerForces();
        }.bind(this));
        document.addEventListener('visibilitychange', function() {
          if (document.hidden) {
            this._stopMiddleMouseSpawn();
            this._stopGravityWellDrag();
            this._stopObjectSelectionDrag();
            this._cancelObjectSelection();
            this._clearInteractivePointerForces();
          }
        }.bind(this));

        // Touch interaction is owned by the capture-phase mobile gesture handler below.
        this.canvas.style.touchAction = 'none';
        this._activePointers = new Map();
        this._resetMobileGesture(false);
      }

      // Gravity-well placement and core selection take precedence over normal forces.
      this.canvas.addEventListener('mousemove', function(evt) {
        var pos = this._mapToLogicalCanvas(evt);
        this._gravityPointerInsideCanvas = true;
        if (this._objectSelectionDrag) {
          this._updateObjectSelectionDrag(pos.x, pos.y, evt.shiftKey, 'mouse');
          evt.preventDefault();
          evt.stopImmediatePropagation();
          return;
        }
        if (this._selectionMarqueeState) {
          this._updateObjectSelection(pos.x, pos.y);
          evt.preventDefault();
          evt.stopImmediatePropagation();
          return;
        }
        this._handleGravityWellPointerMove(pos.x, pos.y, 'mouse', evt.shiftKey);
        if (!this.gravityWellDraft && !this._gravityWellDrag) {
	        this.canvas.classList.toggle('gravity-well-hover', !!this._hitTestGravityWell(pos.x, pos.y));
        }
      }.bind(this), true);

      this.canvas.addEventListener('mouseleave', function() {
        this._gravityPointerInsideCanvas = false;
        if (this.canvas) this.canvas.classList.remove('gravity-well-hover');
      }.bind(this), true);

      window.addEventListener('pagehide', this._saveGravityPointerForReload.bind(this));

      window.addEventListener('mousemove', function(evt) {
        if (this._objectSelectionDrag && evt.target !== this.canvas) {
          var dragPos = this._mapToLogicalCanvas(evt);
          this._updateObjectSelectionDrag(dragPos.x, dragPos.y, evt.shiftKey, 'mouse');
          evt.preventDefault();
          return;
        }
        if (this._selectionMarqueeState && evt.target !== this.canvas) {
          var selectionPos = this._mapToLogicalCanvas(evt);
          this._updateObjectSelection(selectionPos.x, selectionPos.y);
          evt.preventDefault();
          return;
        }
        if (!this._gravityWellDrag || this._gravityWellDrag.pointerId !== 'mouse' || evt.target === this.canvas) return;
        var pos = this._mapToLogicalCanvas(evt);
        this._handleGravityWellPointerMove(pos.x, pos.y, 'mouse', evt.shiftKey);
      }.bind(this), true);

      window.addEventListener('mouseup', function(evt) {
        if (evt.button === 0 && this._objectSelectionDrag) {
          var dragPos = this._mapToLogicalCanvas(evt);
          this._updateObjectSelectionDrag(dragPos.x, dragPos.y, evt.shiftKey, 'mouse');
          this._stopObjectSelectionDrag();
          evt.preventDefault();
          return;
        }
        if (evt.button === 0 && this._selectionMarqueeState) {
          var selectionPos = this._mapToLogicalCanvas(evt);
          this._finishObjectSelection(selectionPos.x, selectionPos.y);
          evt.preventDefault();
          return;
        }
        if (evt.button === 0) this._stopGravityWellDrag('mouse');
      }.bind(this));

      this.canvas.addEventListener('mousedown', function(evt) {
        if (evt.button === 1) return;
        if (evt.button === 2 && this.gravityWellDraft) {
          this._clearInteractivePointerForces();
          this.cancelGravityWellPlacement();
          evt.preventDefault();
          evt.stopImmediatePropagation();
          return;
        }
        if (evt.button === 2) {
          this._lastPrimaryEmptyDown = null;
          return;
        }
        var pos = this._mapToLogicalCanvas(evt);
        if (evt.button === 0 && (evt.ctrlKey || evt.metaKey) && !this.gravityWellDraft) {
          var toggleHit = this._hitTestGravityWellVisual(pos.x, pos.y);
          if (toggleHit) {
            this.toggleGravityWellSelection(toggleHit.id);
            evt.preventDefault();
            evt.stopImmediatePropagation();
            return;
          }
          this._beginObjectSelection(pos.x, pos.y);
          evt.preventDefault();
          evt.stopImmediatePropagation();
          return;
        }
        if (evt.button === 0 && !this.gravityWellDraft) {
          if (this._beginObjectSelectionDrag(pos.x, pos.y)) {
            evt.preventDefault();
            evt.stopImmediatePropagation();
            return;
          }
          this.clearObjectSelection();
	          var visualHit = this._hitTestGravityWell(pos.x, pos.y);
          if (!visualHit) {
            var now = performance.now();
            var previous = this._lastPrimaryEmptyDown;
            var deltaX = previous ? pos.x - previous.x : 0;
            var deltaY = previous ? pos.y - previous.y : 0;
            var doublePress = previous && now - previous.time <= 450 && deltaX * deltaX + deltaY * deltaY <= 32 * 32;
            this._lastPrimaryEmptyDown = { x: pos.x, y: pos.y, time: now };
            if (doublePress) {
              this._lastPrimaryEmptyDown = null;
              this._scheduleCursorCaptureHold(pos.x, pos.y);
              evt.preventDefault();
              evt.stopImmediatePropagation();
              return;
            }
          } else {
            this._lastPrimaryEmptyDown = null;
          }
        } else if (evt.button !== 0) {
          this._lastPrimaryEmptyDown = null;
        }
        if (!this._handleGravityWellPointerDown(pos.x, pos.y, 'mouse', 'mouse', evt.shiftKey)) return;
        evt.preventDefault();
        evt.stopImmediatePropagation();
      }.bind(this), true);

      this.canvas.addEventListener('mouseup', function(evt) {
        if (evt.button === 1) return;
        if (evt.button === 0 && this._objectSelectionDrag) {
          var dragPos = this._mapToLogicalCanvas(evt);
          this._updateObjectSelectionDrag(dragPos.x, dragPos.y, evt.shiftKey, 'mouse');
          this._stopObjectSelectionDrag();
          evt.preventDefault();
          evt.stopImmediatePropagation();
          return;
        }
        if (evt.button === 0 && this._selectionMarqueeState) {
          var selectionPos = this._mapToLogicalCanvas(evt);
          this._finishObjectSelection(selectionPos.x, selectionPos.y);
          evt.preventDefault();
          evt.stopImmediatePropagation();
          return;
        }
        if (evt.button === 0 && (this._cursorCapturePending || this._cursorCaptureActive)) {
          this._stopCursorCapture();
          evt.preventDefault();
          evt.stopImmediatePropagation();
          return;
        }
        var pos = this._mapToLogicalCanvas(evt);
        if (!this._handleGravityWellPointerUp(pos.x, pos.y, 'mouse', 'mouse', evt.shiftKey)) return;
        evt.preventDefault();
        evt.stopImmediatePropagation();
      }.bind(this), true);

      this.canvas.addEventListener('dblclick', function(evt) {
        var pos = this._mapToLogicalCanvas(evt);
        var hit = this._hitTestGravityWell(pos.x, pos.y);
        if (!hit) return;
        this._clearInteractivePointerForces();
        this.reverseGravityWell(hit.id);
        evt.preventDefault();
        evt.stopImmediatePropagation();
      }.bind(this), true);

      this.canvas.addEventListener('pointerdown', function(evt) {
        if (evt.pointerType !== 'touch' && evt.pointerType !== 'pen') return;
        this._handleMobilePointerDown(evt);
        try { this.canvas.setPointerCapture && this.canvas.setPointerCapture(evt.pointerId); } catch (_) {}
        evt.preventDefault();
        evt.stopImmediatePropagation();
      }.bind(this), { capture: true, passive: false });

      this.canvas.addEventListener('pointermove', function(evt) {
        if (evt.pointerType !== 'touch' && evt.pointerType !== 'pen') return;
        if (!this._handleMobilePointerMove(evt)) return;
        evt.preventDefault();
        evt.stopImmediatePropagation();
      }.bind(this), { capture: true, passive: false });

      this.canvas.addEventListener('pointerup', function(evt) {
        if (evt.pointerType !== 'touch' && evt.pointerType !== 'pen') return;
        if (!this._handleMobilePointerUp(evt)) return;
        evt.preventDefault();
        evt.stopImmediatePropagation();
      }.bind(this), { capture: true, passive: false });

      this.canvas.addEventListener('pointercancel', function(evt) {
        if (evt.pointerType !== 'touch' && evt.pointerType !== 'pen') return;
        if (!this._handleMobilePointerCancel(evt)) return;
        evt.preventDefault();
        evt.stopImmediatePropagation();
      }.bind(this), { capture: true, passive: false });

      // RAF control flags
      this._rafActive = false;
      this._rafId = null;
      // Force test flags
      this.forceHueSweep = false;
      this._forceHue = 0;

      // **Event listeners for particle count adjustment**
      this.canvas.addEventListener(
        "wheel",
        function (event) {
          var draft = this.gravityWellDraft;
          if (draft && draft.phase === 'positioning') {
            var radiusStep = event.deltaY < 0 ? 5 : (event.deltaY > 0 ? -5 : 0);
          if (radiusStep) {
            draft.radius = this._clampGravityWellRadius(draft.radius + radiusStep);
	          this._refreshGravityWellInfluenceSnapshots([draft]);
            this._emitGravityWellsChange();
            }
            event.preventDefault();
            return;
          }
          var activeDrag = this._gravityWellDrag;
          if (activeDrag) {
            var draggedWell = this.getGravityWell(activeDrag.id);
            if (draggedWell) {
              var dragRadiusStep = event.deltaY < 0 ? 5 : (event.deltaY > 0 ? -5 : 0);
              if (dragRadiusStep) {
                this.updateGravityWell(draggedWell.id, {
                  radius: this._clampGravityWellRadius(draggedWell.radius + dragRadiusStep)
                });
              }
              event.preventDefault();
              return;
            }
            this._stopGravityWellDrag();
          }
          var position = this._mapToLogicalCanvas(event);
          var hoveredWell = this._hitTestGravityWell(position.x, position.y);
          if (hoveredWell) {
            if (event.shiftKey) {
              var hoverRadiusStep = event.deltaY < 0 ? 5 : (event.deltaY > 0 ? -5 : 0);
              if (hoverRadiusStep) {
                this.updateGravityWell(hoveredWell.id, {
                  radius: this._clampGravityWellRadius(hoveredWell.radius + hoverRadiusStep)
                });
              }
              this._hideGravityWellStrengthLabel();
            } else {
              var currentStrength = Number.isFinite(hoveredWell.strength) ? hoveredWell.strength : 0;
              var strengthDirection = currentStrength < 0 ? -1 : 1;
              var strengthMagnitude = Math.abs(currentStrength);
              if (event.deltaY < 0) strengthMagnitude += 1;
              else if (event.deltaY > 0) strengthMagnitude = Math.max(0, strengthMagnitude - 1);
              this.updateGravityWell(hoveredWell.id, {
                strength: strengthDirection * strengthMagnitude
              });
              this._showGravityWellStrengthLabel(hoveredWell);
            }
            event.preventDefault();
            return;
          }
          if (event.deltaY < 0) {
            // mwheelup - Increase particles by X2
            this.adjustParticleCount(true);
          } else {
            // mwheeldown - Decrease particles by /2
            this.adjustParticleCount(false);
          }
          event.preventDefault();
          if (this.performanceMonitor && this.performanceMonitor.setParticleCount) {
            this.performanceMonitor.setParticleCount(this.o.length);
          }
        }.bind(this)
      );

      document.addEventListener(
        "keydown",
        function (event) {
          if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing ||
              event.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
          if (event.key === "ArrowUp") {
            // Up arrow key - Increase particles by X2
            this.adjustParticleCount(true);
          } else if (event.key === "ArrowDown") {
            // Down arrow key - Decrease particles by /2
            this.adjustParticleCount(false);
          } else if (event.key === 'f' || event.key === 'F') {
            this.forceHueSweep = !this.forceHueSweep;
            if (!this._forceHue) this._forceHue = 0;
            console.warn('[PN] Force hue sweep:', this.forceHueSweep ? 'ON' : 'OFF');
          } else if ((event.key === 'a' || event.key === 'A') && !event.ctrlKey && !event.metaKey) {
            if (event.repeat || this._gatherActive) return;
            // Hold-to-gather: while A is held, attract particles to pointer (use repulsionForce, which is attractive in this codebase)
            this._gatherActive = true;
            if (this.p && Number.isFinite(this.p.x) && Number.isFinite(this.p.y)) {
              if (!this.repulsionForce) this.repulsionForce = { x: this.p.x, y: this.p.y };
              this.repulsionForce.x = this.p.x; this.repulsionForce.y = this.p.y;

              // Teleport all particles to the cursor immediately, then let attraction keep them there.
              this._gatherParticlesAt(this.p.x, this.p.y);
            }
            // small toast on engage
            try {
              if (!this._gatherToastShown) {
                this._gatherToastShown = true;
                var toast = document.createElement('div');
               toast.textContent = 'Attract: HOLD A';
                toast.style.cssText = "position:fixed; top:10px; right:10px; background:rgba(0,0,0,0.7); color:#fff; padding:8px 12px; border-radius:4px; font-family:'Fira Code',monospace; z-index:4000;";
                document.body.appendChild(toast);
                setTimeout(function(){ if (toast.parentNode) document.body.removeChild(toast); }, 800);
                setTimeout(function(){ this._gatherToastShown = false; }.bind(this), 1200);
              }
            } catch(e) {}
          }
          if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            if (this.performanceMonitor && this.performanceMonitor.setParticleCount) {
              this.performanceMonitor.setParticleCount(this.o.length);
            }
          }
        }.bind(this)
      );

      // Keyup to end gather
      document.addEventListener('keyup', function(event){
        if ((event.key === 'a' || event.key === 'A') && this._gatherActive) {
          this._gatherActive = false;
          // Clear our repulsion-driven gather unless the user is still holding left mouse (handled by mousedown elsewhere)
          if (!(this._activePointers && this._activePointers.size > 0)) {
            this.repulsionForce = null;
          }
          this._ensureAnimationLoop();
        }
      }.bind(this));

      this._startStartupGravitySequence();

      // Bind update function once and start loop if not already active
      this.update = this.update.bind(this);
      // Initialize timebase for dt-based animations
      this._resetSimulationClock(performance.now());
      this._debugNextLogTime = this._lastUpdateTime + 1000; // 1s throttle for debug logs
      if (!this._rafActive) {
        this._rafActive = true;
        this._rafId = requestAnimationFrame(this.update);
      }
    }),
      // Initialize grid dimensions and variables
    (b.prototype.initGrid = function () {
      this.gridCellSize = Math.max(
        20, // Smallest line slider value. Avoid a cell per pixel when lines are off.
        this.options.particleInteractionDistance,
        this.options.lineConnectionDistance,
        this.options.particleCollision ? 2 * (this.options.particleSize || 2) : 0
      );

      this.gridWidth = Math.ceil(this.i.size.width / this.gridCellSize);
      this.gridHeight = Math.ceil(this.i.size.height / this.gridCellSize);
      this.gridSize = this.gridWidth * this.gridHeight;
    }),
    (b.prototype.setupPerformanceOverlay = function () { /* no-op */ }),
    (b.prototype.updatePerformanceOverlay = function () { /* no-op */ }),
    (b.prototype._resetSimulationClock = function(now) {
      this._lastUpdateTime = now;
      this._simulationAccumulator = 0;
      this._cadenceSeconds = this._cadenceFrames = this._previousHz = this._targetHz = 0;
      this._canInterpolate = false;
    }),
    (b.prototype._applyParticleInteractions = function(grid) {
      // Physics always visits the complete neighborhood, independent of link detail.
      var options = this.options;
      var forces = options.particleRepulsion || options.particleAttraction;
      if (!forces && !options.particleCollision) return;
      // The visual radius can be 120px while a force reaches only 1px.
      // Use a separate grid only when it substantially reduces candidate pairs.
      var side = Math.max(16, options.particleInteractionDistance,
        Math.ceil(Math.max(this.i.size.width, this.i.size.height) / 256));
      var small = forces && this.numParticles >= 800 && side <= this.gridCellSize * 0.6;
      if (!grid && (options.particleCollision || !small)) {
        grid = populateParticleGrid(this, this.o, this.numParticles);
      }
      if (small) {
        var forceGrid = this._forceGrid || (this._forceGrid = {});
        forceGrid.gridCellSize = side;
        forceGrid.gridWidth = Math.ceil(this.i.size.width / side);
        forceGrid.gridHeight = Math.ceil(this.i.size.height / side);
        forceGrid.gridSize = forceGrid.gridWidth * forceGrid.gridHeight;
        populateParticleGrid(forceGrid, this.o, this.numParticles);
        interactParticleForcesInGrid(this, forceGrid.grid, forceGrid.gridWidth, forceGrid.gridHeight);
      } else if (forces) {
        interactParticleForcesInGrid(this, grid, this.gridWidth, this.gridHeight);
      }
      if (options.particleCollision) {
        var diameter = 2 * (options.particleSize || 2);
        resolveGridCollisions(grid, this.gridWidth, this.gridHeight, diameter, this._collisionAudio,
          collisionIndex(this, diameter));
      }
      for (var i = 0; i < this.numParticles; i++) {
        var p = this.o[i];
        if (options.particleCollision) {
          this.posX[i] = p.x;
          this.posY[i] = p.y;
        }
        this.velX[i] = p.velocity.x;
        this.velY[i] = p.velocity.y;
      }
    }),
    (b.prototype._advanceSimulation = function(now, dt, animated) {
      if (!this.numParticles) return false;
      // Velocities and force coefficients are expressed per 60 Hz tick. Explicit
      // update() calls still advance exactly one tick, including in paused scenes.
      var tick = 1 / 60;
      var total = animated ? (this._simulationAccumulator || 0) + dt : tick;
      var steps = Math.floor(total * 60 + 1e-8);
      var remainder = this._simulationAccumulator = Math.max(0, total - steps * tick);
      var smooth = animated && !this._gatherActive && !this._cursorCaptureActive &&
        !this._objectSelectionDrag && this._shouldAnimate();
      this._dt = tick;
      // Motion reads the typed arrays directly. Only interactions need an
      // object snapshot on intermediate ticks of a slow display frame.
      var interactions = animated && (this.options.particleCollision ||
        this.options.particleRepulsion || this.options.particleAttraction);
      for (var step = steps; step > 0; step--) {
        if (smooth && step === 1) {
          if (!this._prevX || this._prevX.length !== this.posX.length) {
            this._prevX = new Float32Array(this.posX.length);
            this._prevY = new Float32Array(this.posY.length);
          }
          this._prevX.set(this.posX);
          this._prevY.set(this.posY);
        }
        this._updateSoA(now - (remainder + (step - 1) * tick) * 1000);
        if (interactions || (!smooth && step === 1)) this._syncObjectsFromSoA();
        if (interactions) this._applyParticleInteractions();
        this._canInterpolate = smooth;
      }
      this._dt = dt;
      if (!smooth || !this._canInterpolate) return false;

      // Only the draw coordinates are interpolated. Don't trace a path across
      // the entire canvas when a particle wraps to the opposite edge.
      var alpha = remainder * 60;
      var halfWidth = this.i.size.width / 2, halfHeight = this.i.size.height / 2;
      for (var i = 0; i < this.numParticles; i++) {
        var dx = this.posX[i] - this._prevX[i], dy = this.posY[i] - this._prevY[i];
        var particle = this.o[i];
        // Fold the final snapshot into interpolation. update() restores exact
        // coordinates after drawing. Skipping an intermediate write is safe
        // only when no object-based physics runs during these ticks.
        if (steps && !interactions) {
          particle.velocity.x = this.velX[i];
          particle.velocity.y = this.velY[i];
          particle.size = this.sizeA[i];
        }
        if (Math.abs(dx) > halfWidth || Math.abs(dy) > halfHeight) {
          particle.x = this.posX[i];
          particle.y = this.posY[i];
        } else {
          particle.x = this._prevX[i] + alpha * dx;
          particle.y = this._prevY[i] + alpha * dy;
        }
      }
      return true;
    }),
    (b.prototype.update = function (timestamp) {
      var options = this.options;
      var animated = Number.isFinite(timestamp);
      var now = animated ? Math.max(timestamp, this._lastUpdateTime || 0) : performance.now();
      var elapsedSeconds = Math.max((now - this._lastUpdateTime) / 1000, 0);
      // At most six steps for a long frame. Resuming a hidden page resets the clock.
      var dt = Math.min(elapsedSeconds, 0.1);
      this._lastUpdateTime = now;
      this._dt = dt;
      if (animated) observeLineCadence(this, elapsedSeconds);
      this._emitMiddleMouseParticles(dt);
      var interpolated = this._advanceSimulation(now, dt, animated);
      var particles = this.o;
      var numParticles = particles.length;
      var g = this.g;
      var i;

      // Clear or fade the canvas for trails
      if (this.options.trails) {
        // Fill with a translucent background to gradually fade previous frame
        var fade = (typeof this.options.trailFade === 'number') ? this.options.trailFade : 0.08;
        // Choose fade color based on configured background if it's a color; otherwise use black
        var bg = this.options.background || '#000000';
        var fillStyle = 'rgba(0,0,0,' + fade + ')';
        if (typeof bg === 'string') {
          var mHex = /^#([0-9a-f]{6})$/i.exec(bg) || /^#([0-9a-f]{3})$/i.exec(bg);
          var mRgb = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i.exec(bg);
          if (mRgb) {
            fillStyle = 'rgba(' + mRgb[1] + ',' + mRgb[2] + ',' + mRgb[3] + ',' + fade + ')';
          } else if (mHex) {
            // Expand short hex
            var hex = mHex[1];
            if (hex.length === 3) hex = hex.split('').map(function(c){return c+c;}).join('');
            var val = parseInt(hex, 16);
            var r = (val >> 16) & 255, gg = (val >> 8) & 255, bb = val & 255;
            fillStyle = 'rgba(' + r + ',' + gg + ',' + bb + ',' + fade + ')';
          }
        }
        g.globalAlpha = 1;
        g.fillStyle = fillStyle;
        g.fillRect(0, 0, this.i.size.width, this.i.size.height);
        g.globalAlpha = 1;
      } else {
        // Standard clear when trails disabled
        g.clearRect(0, 0, this.i.size.width, this.i.size.height);
        g.globalAlpha = 1;
      }

      this._prepareGravityWellFrame();

      // Begin GL frame if available
      if (this.glRenderer && this.glRenderer.beginFrame) {
        if (this.glRenderer.dpr !== (window.devicePixelRatio || 1)) {
          this.glRenderer.resize(this.i.size.width, this.i.size.height);
        }
        this.glRenderer.beginFrame();
      }

      prepareFrameParticleColor(this, dt);

      // Build the grid
      var gridWidth = this.gridWidth;
      var gridHeight = this.gridHeight;

      var skipConnections = this._gatherActive === true || options.trails === true;
      // Physics builds its own grid on demand. Trails and gather draw no links.
      // A manual update also exposes the completed grid to inspection tools.
      var grid = animated && skipConnections ? null : populateParticleGrid(this, particles, numParticles);
      var predictedLinePairWork = !skipConnections && numParticles >= 1800
        ? predictParticlePairWork(grid, gridWidth, gridHeight) : 0;
      if (this._adaptiveLineDetailController) {
        this._adaptiveLineDetailController.observePairWork(predictedLinePairWork);
      }
      if (skipConnections) {
        this._lineDetailDenseOverload = false;
        this._lineDetailDenseSafeFrames = 0;
      }
      var lineDetailEnabled = skipConnections
        ? (resetLineDetailDiagnostics(this), false)
        : prepareLineDetailFrame(this);
      var lineMaxCellOccupancy = 0;
      var denseLineOverload = false;
      if (lineDetailEnabled) {
        for (i = 0; i < this._touchedCells.length; i++) {
          lineMaxCellOccupancy = Math.max(lineMaxCellOccupancy, grid[this._touchedCells[i]].length);
        }
        for (i = 0; i < numParticles; i++) {
          var particle = particles[i];
          var coverageX = Math.min(
            Math.max(Math.floor(particle.x / LINE_DETAIL_TILE_SIZE), 0),
            this._lineDetailCoverageColumns - 1
          );
          var coverageY = Math.min(
            Math.max(Math.floor(particle.y / LINE_DETAIL_TILE_SIZE), 0),
            this._lineDetailCoverageRows - 1
          );
          var coverageTileIndex = coverageX + coverageY * this._lineDetailCoverageColumns;
          this._lineDetailParticleTiles[particle.index | 0] = coverageTileIndex;
          if (this._lineDetailTileOccupancy[coverageTileIndex]++ === 0) {
            this._lineDetailOccupiedTileCount++;
          }
        }
      }

      // Update line hues if cycling (and precompute RGB once per frame)
      if (options.lineColorCycling) {
        var cyclingSpeed = options.lineCyclingSpeed;
        // Map UI range 0..100 to degrees per 60fps frame using 0.01 factor, then scale by dt
        var hueDelta = (cyclingSpeed * 0.01) * (dt * 60);
        // Fixed methods (including analogous at 30 degrees) keep their chosen spacing.
        if (!Number.isFinite(this._lineHue2Offset)) this._lineHue2Offset = 180;
        if (options.colorDifferentiationMethod === 'hueDistance') {
          if (!Number.isFinite(this._lineOffsetDriftRateDegPerSec)) this._lineOffsetDriftRateDegPerSec = 0.1;
          this._lineHue2Offset = Math.max(50, Math.min(310,
            this._lineHue2Offset + this._lineOffsetDriftRateDegPerSec * dt));
        }
        if (this.forceHueSweep) {
          this._forceHue = (this._forceHue + 120 * dt) % 360; // 120 deg/sec sweep
          this.lineHue1 = this._forceHue;
          this.lineHue2 = (this._forceHue + 180) % 360;
        } else {

        // Guards: ensure valid numeric hues before math
        if (!Number.isFinite(this.lineHue1)) this.lineHue1 = 0;
        if (!Number.isFinite(this.lineHue2)) this.lineHue2 = (this.lineHue1 + 180) % 360;

          this.lineHue1 = (this.lineHue1 + hueDelta) % 360;
          // Advance both ends at the same rate.
          this.lineHue2 = (this.lineHue1 + this._lineHue2Offset) % 360;
        }

        this.currentLineColor1 = "hsl(" + this.lineHue1 + ", 100%, 50%)";
        this.currentLineColor2 = "hsl(" + this.lineHue2 + ", 100%, 50%)";
        // Debug throttle (once per ~1s)
        if (now >= (this._debugNextLogTime || 0)) {
          // console.debug('[PN] GL?', !!(this.glRenderer && this.glRenderer.addLine), 'hues', this.lineHue1.toFixed(1), this.lineHue2.toFixed(1), 'speed', cyclingSpeed, 'dt', dt.toFixed(3));
          this._debugNextLogTime = now + 1000;
        }
        if (window.ColorUtils && window.ColorUtils.hslToRgb) {
          var c1 = window.ColorUtils.hslToRgb(this.lineHue1, 100, 50);
          var c2 = window.ColorUtils.hslToRgb(this.lineHue2, 100, 50);
          this.currentLineColor1Rgb = [c1.r, c1.g, c1.b];
          this.currentLineColor2Rgb = [c2.r, c2.g, c2.b];
        }
      } else {
        this.currentLineColor1 = options.gradientColor1;
        this.currentLineColor2 = options.gradientColor2;
        if (window.ColorUtils && window.ColorUtils.hexToRgb) {
          var r1o = window.ColorUtils.hexToRgb(this.currentLineColor1);
          var r2o = window.ColorUtils.hexToRgb(this.currentLineColor2);
          this.currentLineColor1Rgb = r1o ? [r1o.r, r1o.g, r1o.b] : [255, 255, 255];
          this.currentLineColor2Rgb = r2o ? [r2o.r, r2o.g, r2o.b] : [255, 255, 255];
        } else {
          // Fallback: parse assuming #rrggbb
          var p1 = parseInt((this.currentLineColor1 || '#ffffff').slice(1), 16);
          var p2 = parseInt((this.currentLineColor2 || '#ffffff').slice(1), 16);
          this.currentLineColor1Rgb = [(p1>>16)&255, (p1>>8)&255, p1&255];
          this.currentLineColor2Rgb = [(p2>>16)&255, (p2>>8)&255, p2&255];
        }
      }

      // Update distance-effect randomized colors once per frame (not per connection)
      if (options.useDistanceEffect && options.randomizeDistanceColors) {
        var uiSpeedDist = (options.distanceColorCyclingSpeed != null
          ? options.distanceColorCyclingSpeed
          : (options.lineCyclingSpeed || 50)); // Default to lineCyclingSpeed
        var distHueDelta = (uiSpeedDist * 0.01) * (dt * 60);
        if (!Number.isFinite(this._distanceHue)) this._distanceHue = 0;
        this._distanceHue = (this._distanceHue + distHueDelta) % 360;
        var hueAFrame = this._distanceHue;
        var hueBFrame = (this._distanceHue + 180) % 360;
        if (window.ColorUtils && window.ColorUtils.hslToRgb) {
          var scf = window.ColorUtils.hslToRgb(hueAFrame, 100, 50);
          var ecf = window.ColorUtils.hslToRgb(hueBFrame, 100, 50);
          this.startColorRgb = [scf.r, scf.g, scf.b];
          this.endColorRgb = [ecf.r, ecf.g, ecf.b];
        } else {
          // Fallback to red/blue if ColorUtils is not available
          this.startColorRgb = [255, 0, 0];
          this.endColorRgb = [0, 0, 255];
        }
      }

      if (lineDetailEnabled) {
        beginLineDetailFrame(this, now, elapsedSeconds, lineMaxCellOccupancy);
        if (numParticles < 1800 && (numParticles * (numParticles - 1) / 2 >= LINE_DETAIL_OVERLOAD_MIN_PAIR_WORK ||
            lineMaxCellOccupancy >= LINE_DETAIL_OVERLOAD_MIN_CELL_OCCUPANCY || this._lineDetailDenseOverload)) {
          predictedLinePairWork = predictParticlePairWork(grid, gridWidth, gridHeight);
        }
        denseLineOverload = updateDenseLineOverload(
          this,
          predictedLinePairWork,
          lineMaxCellOccupancy
        );
      }
      var linesSuppressed = skipConnections || denseLineOverload;
      if (!linesSuppressed) this.lineDetailDiagnostics.visitedPairs = predictedLinePairWork;
      // The initial desktop burst can put half a million pairs in one neighborhood
      // before the FPS controller starts. Keep a stable subset while it disperses.
      var sampleLimit = 0;
      if (!linesSuppressed && !lineDetailEnabled && options.velocity !== 0 &&
          this._startupGravityState === 'waiting' &&
          numParticles === this._initialDesktopParticleCount) {
        var pairWork = predictParticlePairWork(grid, gridWidth, gridHeight);
        var budget = this.glRenderer ? 16000 : 1200;
        if (pairWork > 64000 + budget) {
          // Ease back to full detail at the end of the hero fade.
          var fraction = budget / (pairWork - 64000);
          var fade = Math.min(1, Math.max(0, (now - this._lineDetailStartupTime - startupHeroDurationMs + 2000) / 2000));
          sampleLimit = Math.floor(4294967296 * (fraction + (1 - fraction) * fade));
        }
      }

      if (!linesSuppressed &&
          ((this.glRenderer && this.glRenderer.addLine) || options.blackHoleLineColor === true)) {
        prepareFrameLineColors(this);
      }
      if (!linesSuppressed) prepareBlackHoleLineTints(this, particles, numParticles);
      // Choose the vertex format for this pass, even when a diagnostic
      // renderer skips the WebGL beginFrame hook.
      if (this.glRenderer) this.glRenderer.linePalette = null;
      if (!linesSuppressed && numParticles >= 256 && this.glRenderer &&
          this.glRenderer.addPaletteLine && this.glRenderer.addLine &&
          !options.useDistanceEffect && !options.lineJitter && !this._blackHoleLineTintActive) {
        var palette = this._linePalette || (this._linePalette = []);
        palette[0] = this._frameLineColor1;
        palette[1] = options.gradientEffect ? this._frameLineColor2 : this._frameLineColor1;
        palette[2] = this._frameProximityColor;
        this.glRenderer.linePalette = palette;
      }

      if (linesSuppressed) {
        drawGatheredParticles(this, particles, numParticles);
      } else if (options.adaptiveLineDetail && predictedLinePairWork >= 350000 && numParticles >= 1800) {
        drawGatheredParticles(this, particles, numParticles);
        drawBudgetedConnections(this, grid, predictedLinePairWork);
      } else {
        for (var x = 0; x < gridWidth; x++) {
          for (var y = 0; y < gridHeight; y++) {
            var cellIndex = x + y * gridWidth;
            var cellParticles = grid[cellIndex];
            var numCellParticles = cellParticles.length;

            for (var m = 0; m < numCellParticles; m++) {
              var particleA = cellParticles[m];

              // Draw particle
              // When trails are enabled, render particles on 2D canvas to accumulate trails
              if (!this.options.trails && this.glRenderer && this.glRenderer.addPoint) {
                this.glRenderer.addPoint(
                  particleA.x,
                  particleA.y,
                  this._frameParticleColor,
                  particleA.size || options.particleSize
                );
              } else {
                particleA.h(this._frameParticleCssColor); // 2D fallback draw
              }

              // Interactions within the same cell
              for (var n = m + 1; n < numCellParticles; n++) {
                var particleB = cellParticles[n];
                if (!sampleLimit || sampleIntroPair(particleA, particleB, sampleLimit)) {
                  interactParticles(this, particleA, particleB);
                }
              }

              // Interactions with neighboring cells
              for (var offsetX = 0; offsetX <= 1; offsetX++) {
                var neighborX = x + offsetX;
                if (neighborX >= gridWidth) continue;

                var firstOffsetY = offsetX === 0 ? 1 : -1;
                for (var offsetY = firstOffsetY; offsetY <= 1; offsetY++) {
                  var neighborY = y + offsetY;
                  if (neighborY < 0 || neighborY >= gridHeight) continue;

                  var neighborIndex = neighborX + neighborY * gridWidth;
                  var neighborParticles = grid[neighborIndex];
                  var numNeighborParticles = neighborParticles.length;

                  for (var k = 0; k < numNeighborParticles; k++) {
                    var particleB = neighborParticles[k];
                    if (!sampleLimit || sampleIntroPair(particleA, particleB, sampleLimit)) {
                      interactParticles(this, particleA, particleB);
                    }
                  }
                }
              }
            }
          }
        }
      }

      this._drawSelectedParticles();
      // A manual step draws first and can reuse that exact grid for its single
      // interaction pass. Animated ticks have already resolved before interpolation.
      if (!animated && this.numParticles) this._applyParticleInteractions(grid);
      if (this._collisionAudio && this._collisionAudio.peak > 0) this._collisionAudio.play();
      if (interpolated) {
        for (i = 0; i < this.numParticles; i++) {
          particles[i].x = this.posX[i];
          particles[i].y = this.posY[i];
        }
      }

      // Flush GL frame if available
      if (this.glRenderer && this.glRenderer.endFrame) {
        this.glRenderer.endFrame();
      }

      this._finishGravityWellFrame();

      if (this._shouldAnimate()) {
        // Keep RAF ID and active flag consistent
        this._rafActive = true;
        this._rafId = requestAnimationFrame(this.update);
      } else {
        // Stop loop when velocity is zero; allow manual restart later
        this._rafActive = false;
        this._rafId = null;
      }

      // Update performance monitor if available
      if (this.performanceMonitor) {
        this.performanceMonitor.update();
      }
    }),
    (b.prototype.setParticleCount = function (target) {
      var currentCount = this.numParticles|0;
      target = Number.isFinite(target) ? Math.max(0, Math.round(target)) : currentCount;
      if (target === currentCount) return currentCount;
      var newObjects = new Array(target);
      var copyCount = Math.min(currentCount, target);
      for (var i = 0; i < copyCount; i++) newObjects[i] = this.o[i];
      for (var a = copyCount; a < target; a++) {
        var np = new c(this);
        np.index = a;
        newObjects[a] = np;
      }
      this.o = newObjects;
      if (this.selectedParticleIndices) {
        this.selectedParticleIndices.forEach(function(index) {
          if (index >= target) this.selectedParticleIndices.delete(index);
        }, this);
      }
      // Re-init SoA and grid
      this._initSoAFromObjects(target);
      if (this.p) this.p.index = target;
      this.initGrid();
      if (this.performanceMonitor && this.performanceMonitor.setParticleCount) {
        this.performanceMonitor.setParticleCount(this.numParticles);
      }
      window.dispatchEvent(new CustomEvent('particle-count-change', {
        detail: { count: this.numParticles }
      }));
      this._ensureAnimationLoop();
      return this.numParticles;
    }),
    (b.prototype.adjustParticleCount = function (increase) {
      var currentCount = this.numParticles|0;
      return this.setParticleCount(increase ? Math.max(1, currentCount * 2) : Math.floor(currentCount / 2));
    }),
    (b.prototype._ensureParticleCapacity = function(required) {
      var currentCapacity = this.posX ? this.posX.length : 0;
      if (currentCapacity >= required) return;
      var capacity = Math.max(required, 64, Math.ceil(currentCapacity * 1.5));
      var nextPosX = new Float32Array(capacity);
      var nextPosY = new Float32Array(capacity);
      var nextVelX = new Float32Array(capacity);
      var nextVelY = new Float32Array(capacity);
      var nextSizeA = new Float32Array(capacity);
      var nextPresetOrbitAssignments = new Int16Array(capacity);
      var nextPresetOrbitDesiredX = new Float32Array(capacity);
      var nextPresetOrbitDesiredY = new Float32Array(capacity);
      var nextPresetOrbitResidualX = new Float32Array(capacity);
      var nextPresetOrbitResidualY = new Float32Array(capacity);
      var nextPresetOrbitBlend = new Float32Array(capacity);
      var nextPresetOrbitControlValid = new Uint8Array(capacity);
      nextPresetOrbitAssignments.fill(-1);
      if (this.posX) nextPosX.set(this.posX.subarray(0, this.numParticles));
      if (this.posY) nextPosY.set(this.posY.subarray(0, this.numParticles));
      if (this.velX) nextVelX.set(this.velX.subarray(0, this.numParticles));
      if (this.velY) nextVelY.set(this.velY.subarray(0, this.numParticles));
      if (this.sizeA) nextSizeA.set(this.sizeA.subarray(0, this.numParticles));
      if (this._presetOrbitAssignments) {
        nextPresetOrbitAssignments.set(this._presetOrbitAssignments.subarray(0, this.numParticles));
      }
      if (this._presetOrbitDesiredX) nextPresetOrbitDesiredX.set(this._presetOrbitDesiredX.subarray(0, this.numParticles));
      if (this._presetOrbitDesiredY) nextPresetOrbitDesiredY.set(this._presetOrbitDesiredY.subarray(0, this.numParticles));
      if (this._presetOrbitResidualX) nextPresetOrbitResidualX.set(this._presetOrbitResidualX.subarray(0, this.numParticles));
      if (this._presetOrbitResidualY) nextPresetOrbitResidualY.set(this._presetOrbitResidualY.subarray(0, this.numParticles));
      if (this._presetOrbitBlend) nextPresetOrbitBlend.set(this._presetOrbitBlend.subarray(0, this.numParticles));
      if (this._presetOrbitControlValid) nextPresetOrbitControlValid.set(this._presetOrbitControlValid.subarray(0, this.numParticles));
      this.posX = nextPosX;
      this.posY = nextPosY;
      this.velX = nextVelX;
      this.velY = nextVelY;
      this.sizeA = nextSizeA;
      this._presetOrbitAssignments = nextPresetOrbitAssignments;
      this._presetOrbitDesiredX = nextPresetOrbitDesiredX;
      this._presetOrbitDesiredY = nextPresetOrbitDesiredY;
      this._presetOrbitResidualX = nextPresetOrbitResidualX;
      this._presetOrbitResidualY = nextPresetOrbitResidualY;
      this._presetOrbitBlend = nextPresetOrbitBlend;
      this._presetOrbitControlValid = nextPresetOrbitControlValid;
    }),
    (b.prototype._spawnParticlesAt = function(x, y, count) {
      count = Math.max(0, count | 0);
      if (!count || !this.o || !this.i) return 0;
      x = Math.max(0, Math.min(this.i.size.width, Number.isFinite(x) ? x : this.i.size.width * 0.5));
      y = Math.max(0, Math.min(this.i.size.height, Number.isFinite(y) ? y : this.i.size.height * 0.5));
      var start = this.numParticles | 0;
      var target = start + count;
      this._ensureParticleCapacity(target);
      var spawned = new Array(count);
      var baseSpeed = Math.max(0.25, Math.abs(this.options.velocity || 0));
      for (var i = 0; i < count; i++) {
        var particle = new c(this);
        var angle = Math.random() * Math.PI * 2;
        var spread = Math.random() * 3;
        var speed = baseSpeed * (0.45 + Math.random() * 0.75);
        var index = start + i;
        particle.index = index;
        particle.x = x + Math.cos(angle) * spread;
        particle.y = y + Math.sin(angle) * spread;
        particle.velocity.x = Math.cos(angle) * speed;
        particle.velocity.y = Math.sin(angle) * speed;
        spawned[i] = particle;
        this._canInterpolate = false;
        this.posX[index] = particle.x;
        this.posY[index] = particle.y;
        this.velX[index] = particle.velocity.x;
        this.velY[index] = particle.velocity.y;
        this.sizeA[index] = particle.size;
        this._presetOrbitAssignments[index] = -1;
        this._presetOrbitControlValid[index] = 0;
      }
      if (this.p && this.o[start] === this.p) {
        Array.prototype.splice.apply(this.o, [start, 0].concat(spawned));
      } else {
        Array.prototype.push.apply(this.o, spawned);
      }
      this.numParticles = target;
      if (this.p) this.p.index = target;
      if (this.performanceMonitor && this.performanceMonitor.setParticleCount) {
        this.performanceMonitor.setParticleCount(target);
      }
      window.dispatchEvent(new CustomEvent('particle-count-change', { detail: { count: target } }));
      return count;
    }),
    (b.prototype._startMiddleMouseSpawn = function(x, y) {
      this._middleSpawnActive = true;
      this._middleSpawnPointer = { x: x, y: y };
      this._middleSpawnAccumulator = 0;
      this._spawnParticlesAt(x, y, 1);
      this._ensureAnimationLoop();
    }),
    (b.prototype._stopMiddleMouseSpawn = function() {
      this._middleSpawnActive = false;
      this._middleSpawnPointer = null;
      this._middleSpawnAccumulator = 0;
    }),
    (b.prototype._emitMiddleMouseParticles = function(dt) {
      if (!this._middleSpawnActive || !this._middleSpawnPointer) return 0;
      this._middleSpawnAccumulator += Math.max(0, Number.isFinite(dt) ? dt : 0) * 60;
      var count = Math.min(8, Math.floor(this._middleSpawnAccumulator));
      if (count <= 0) return 0;
      this._middleSpawnAccumulator -= count;
      return this._spawnParticlesAt(this._middleSpawnPointer.x, this._middleSpawnPointer.y, count);
    }),
    (b.prototype.setVelocity = function (a) {
      return "fast" === a ? 1 : "slow" === a ? 0.33 : "none" === a ? 0 : 0.66;
    }),
    (b.prototype.j = function (a) {
      return "high" === a ? 5e3 : "low" === a ? 2e4 : isNaN(parseInt(a, 10)) ? 1e4 : a;
    }),
    (b.prototype.l = function (a, b) {
      for (var c in b) a.style[c] = b[c];
    }),
    // Initialize Structure-of-Arrays buffers from current object particles (excluding interactive pointer)
    (b.prototype._initSoAFromObjects = function(count) {
      this._collisionIndex = this._forceGrid = null;
      this._canInterpolate = false;
      this.numParticles = count|0;
      var n = this.numParticles;
      this.posX = new Float32Array(n);
      this.posY = new Float32Array(n);
      this.velX = new Float32Array(n);
      this.velY = new Float32Array(n);
      this.sizeA = new Float32Array(n);
      this._presetOrbitAssignments = new Int16Array(n);
      this._presetOrbitAssignments.fill(-1);
      this._presetOrbitDesiredX = new Float32Array(n);
      this._presetOrbitDesiredY = new Float32Array(n);
      this._presetOrbitResidualX = new Float32Array(n);
      this._presetOrbitResidualY = new Float32Array(n);
      this._presetOrbitBlend = new Float32Array(n);
      this._presetOrbitControlValid = new Uint8Array(n);
      for (var i = 0; i < n; i++) {
        var p = this.o[i];
        this.posX[i] = p.x;
        this.posY[i] = p.y;
        this.velX[i] = p.velocity.x;
        this.velY[i] = p.velocity.y;
        this.sizeA[i] = p.size || this.options.particleSize;
      }
    }),
    // Update SoA physics for all particles
    (b.prototype._updateSoA = function(stepTime) {
      var n = this.numParticles|0;
      var ax = this.attractionForce ? this.attractionForce.x : 0;
      var ay = this.attractionForce ? this.attractionForce.y : 0;
      var rx = this.repulsionForce ? this.repulsionForce.x : 0;
      var ry = this.repulsionForce ? this.repulsionForce.y : 0;
      var hasA = !!this.attractionForce;
      var hasR = !!this.repulsionForce;
      var repR = this.options.repulsionRange;
      var repI = this.options.repulsionIntensity;
      var attR = this.options.attractionRange;
      var attI = this.options.attractionIntensity;
      var speed = this.options.velocity;
      var speedRecoveryRate = 0.01;
      var width = this.i.size.width;
      var height = this.i.size.height;
      var gravityWells = this.options.gravityWellsEnabled !== false ? this.gravityWells : [];
      var capturePoint = this._cursorCaptureActive && this._cursorCapturePoint &&
        Number.isFinite(this._cursorCapturePoint.x) && Number.isFinite(this._cursorCapturePoint.y)
        ? this._cursorCapturePoint
        : null;
      var captureRadius = capturePoint
        ? Math.max(0, Number.isFinite(this.options.gatherRadius) ? this.options.gatherRadius : 100)
        : 0;
      var captureApplied = capturePoint ? (this._cursorCaptureAppliedPoint || capturePoint) : null;
      var captureShiftX = capturePoint ? capturePoint.x - captureApplied.x : 0;
      var captureShiftY = capturePoint ? capturePoint.y - captureApplied.y : 0;
      var capturedParticles = capturePoint ? this._cursorCapturedParticles : null;
      if (capturePoint && (!capturedParticles || capturedParticles.length !== n)) {
        var expandedCapturedParticles = new Uint8Array(n);
        if (capturedParticles) expandedCapturedParticles.set(capturedParticles.subarray(0, n));
        capturedParticles = expandedCapturedParticles;
        this._cursorCapturedParticles = capturedParticles;
      }
      var captureForceMultiplier = capturePoint && Number.isFinite(this.options.cursorCaptureForceMultiplier)
        ? Math.max(0, this.options.cursorCaptureForceMultiplier)
        : 1;
      var gravityForceMultiplier = Number.isFinite(this.options.gravityWellForceMultiplier)
        ? Math.max(0, this.options.gravityWellForceMultiplier)
        : 1;
      var gravitySpin = Number.isFinite(this.options.gravityWellSpin) ? this.options.gravityWellSpin : 0.2;
      var limitMobileGravityWellRange = !!(this._mobileLayoutMedia && this._mobileLayoutMedia.matches);
      var presetOrbitAnchors = this._presetOrbitAnchors;
      var presetOrbitAssignments = this._presetOrbitAssignments;
      var presetOrbitDesiredX = this._presetOrbitDesiredX;
      var presetOrbitDesiredY = this._presetOrbitDesiredY;
      var presetOrbitResidualX = this._presetOrbitResidualX;
      var presetOrbitResidualY = this._presetOrbitResidualY;
      var presetOrbitBlend = this._presetOrbitBlend;
      var presetOrbitControlValid = this._presetOrbitControlValid;
      var stablePresetOrbit = this.gravityWellPresetOrbitAssist !== false &&
        !!this.activeGravityWellPreset && this._presetOrbitActive === true &&
        this._gravityWellPresetUsesRecommendedMotion === true && gravityForceMultiplier > 0 &&
        gravityWells.length > 0 && presetOrbitAnchors && presetOrbitAnchors.length > 0;
      var presetOrbitFrame = 0;
      if (stablePresetOrbit) {
        if (!this._presetOrbitRunning) {
          presetOrbitControlValid.fill(0);
          this._presetOrbitRunning = true;
        }
        presetOrbitFrame = this._presetOrbitFrame = (this._presetOrbitFrame + 1) & 2147483647;
      } else {
        this._presetOrbitRunning = false;
      }
      var mobileGravityWellViewportRadius = limitMobileGravityWellRange
        ? Math.min(width, height) * mobileGravityWellViewportRadiusScale
        : 0;
      for (var i = 0; i < n; i++) {
        if (this._objectSelectionDrag && this.selectedParticleIndices.has(i)) continue;
	        var capturedByCursor = !!(capturedParticles && capturedParticles[i]);
	        var x = this.posX[i] + (capturedByCursor ? captureShiftX : 0);
	        var y = this.posY[i] + (capturedByCursor ? captureShiftY : 0);
        var vx = this.velX[i];
        var vy = this.velY[i];
        var mobileBlackHoleX = 0;
        var mobileBlackHoleY = 0;
        var mobileBlackHoleRadius = 0;
        var mobileBlackHoleMagnitude = 0;
        if (this.options.interactive && hasA) {
          var dxA = ax - x; var dyA = ay - y;
          var dA = Math.sqrt(dxA*dxA + dyA*dyA); if (dA < 50) dA = 50;
          var fxA = dxA / dA; var fyA = dyA / dA;
          var fA = (-100 / (dA*dA)) * attR * attI;
          vx += fA * fxA; vy += fA * fyA;
        }
        if (this.options.interactive && hasR) {
          var dxR = rx - x; var dyR = ry - y;
          var dR = Math.sqrt(dxR*dxR + dyR*dyR); if (dR < 50) dR = 50;
          var fxR = dxR / dR; var fyR = dyR / dR;
          var fR = (100 / (dR*dR)) * repR * repI * captureForceMultiplier;
          vx += fR * fxR; vy += fR * fyR;
        }
        // Gravity wells still shape motion during cursor capture. The final
        // constraint below only prevents already-captured particles from escaping.
        if (gravityWells.length) {
          var gravityX = 0;
          var gravityY = 0;
	        var whiteGravityX = 0;
	        var whiteGravityY = 0;
            var strongestBlackHaloEscapeX = 0;
            var strongestBlackHaloEscapeY = 0;
            var strongestBlackHaloEscapeMagnitude = 0;
	          for (var wi = 0; wi < gravityWells.length; wi++) {
	            var gravityWell = gravityWells[wi];
	            var wellX = Number.isFinite(gravityWell.x) ? gravityWell.x : width * 0.5;
	            var wellY = Number.isFinite(gravityWell.y) ? gravityWell.y : height * 0.5;
	            var wellRadius = Math.max(1, Number.isFinite(gravityWell.radius) ? gravityWell.radius : 150);
	            var signedWellStrength = Number.isFinite(gravityWell.strength) ? gravityWell.strength : 0;
	            var wellStrength = Math.abs(signedWellStrength);
	            var effectiveWellType = signedWellStrength < 0
	              ? (gravityWell.type === 'white' ? 'black' : 'white')
	              : gravityWell.type;
	            var gravityDx = wellX - x;
	            var gravityDy = wellY - y;
	            var gravityDistanceSq = gravityDx * gravityDx + gravityDy * gravityDy;

	            var gravityDistance = Math.sqrt(gravityDistanceSq);
	            var gravityUnitX;
	            var gravityUnitY;
	            if (gravityDistance < 0.0001) {
	              if (effectiveWellType === 'white') continue;
	              var centerEscapeAngle = (i * 2.399963229728653 + wi * 1.618033988749895) % (Math.PI * 2);
	              gravityUnitX = Math.cos(centerEscapeAngle);
	              gravityUnitY = Math.sin(centerEscapeAngle);
	            } else {
	              gravityUnitX = gravityDx / gravityDistance;
	              gravityUnitY = gravityDy / gravityDistance;
	            }
	            if (limitMobileGravityWellRange) {
	              var mobileWellRange = wellRadius * mobileGravityWellInfluenceScale;
	              if (effectiveWellType === 'black') {
	                mobileWellRange = Math.max(wellRadius, Math.min(mobileWellRange, mobileGravityWellViewportRadius));
	                if (gravityDistance > mobileWellRange + mobileGravityWellContainmentTolerance) continue;
	              } else if (gravityDistance > mobileWellRange) {
	                continue;
	              }
	            }
	            var softenedRadius = Math.max(12, wellRadius * 0.12);
	            var softenedSq = gravityDistanceSq + softenedRadius * softenedRadius;
	            var gravityMagnitude = wellStrength * wellRadius * wellRadius / softenedSq * 0.012 * gravityForceMultiplier;
              if (limitMobileGravityWellRange && !stablePresetOrbit && effectiveWellType === 'black' &&
                  gravityMagnitude > mobileBlackHoleMagnitude) {
                mobileBlackHoleX = wellX;
                mobileBlackHoleY = wellY;
                mobileBlackHoleRadius = mobileWellRange;
                mobileBlackHoleMagnitude = gravityMagnitude;
              }
            var gravitySign = effectiveWellType === 'white' ? -1 : 1;
            var radialSign = gravitySign;
            if (effectiveWellType === 'black') {
              radialSign *= blackHoleRadialProfile(gravityDistanceSq, wellRadius);
            }
            var gravityForceX = (gravityUnitX * radialSign - gravityUnitY * gravitySign * gravitySpin) * gravityMagnitude;
            var gravityForceY = (gravityUnitY * radialSign + gravityUnitX * gravitySign * gravitySpin) * gravityMagnitude;
            gravityX += gravityForceX;
            gravityY += gravityForceY;
            if (stablePresetOrbit && effectiveWellType === 'white') {
              whiteGravityX += gravityForceX;
              whiteGravityY += gravityForceY;
            }
            if (stablePresetOrbit && effectiveWellType === 'black' && radialSign < 0 &&
                gravityDistance < wellRadius * presetOrbitVisualExtentScale) {
              var blackHaloEscapeMagnitude = -radialSign * gravityMagnitude * presetOrbitBlackHaloEscapeBoost;
              if (blackHaloEscapeMagnitude > strongestBlackHaloEscapeMagnitude) {
                strongestBlackHaloEscapeMagnitude = blackHaloEscapeMagnitude;
                strongestBlackHaloEscapeX = gravityUnitX * radialSign * gravityMagnitude *
                  presetOrbitBlackHaloEscapeBoost;
                strongestBlackHaloEscapeY = gravityUnitY * radialSign * gravityMagnitude *
                  presetOrbitBlackHaloEscapeBoost;
              }
            }
          }
          if (stablePresetOrbit) {
            if (capturedByCursor) {
              presetOrbitControlValid[i] = 0;
            } else {
              var refreshOrbitControl = !presetOrbitControlValid[i] ||
                ((i + presetOrbitFrame) & presetOrbitControlRefreshMask) === 0;
              if (refreshOrbitControl) {
                var orbitAnchorIndex = presetOrbitAssignments[i];
                if (orbitAnchorIndex < 0 || orbitAnchorIndex >= presetOrbitAnchors.length ||
                    ((i + presetOrbitFrame) & presetOrbitAnchorRescanMask) === 0) {
                  orbitAnchorIndex = this._selectPresetOrbitAnchor(i, x, y);
                }
                if (orbitAnchorIndex >= 0) {
                  var orbitAnchor = presetOrbitAnchors[orbitAnchorIndex];
                  var orbitDx = x - orbitAnchor.x;
                  var orbitDy = y - orbitAnchor.y;
                  var orbitDistance = Math.sqrt(orbitDx * orbitDx + orbitDy * orbitDy);
                  var orbitUnitX;
                  var orbitUnitY;
                  if (orbitDistance > 0.0001) {
                    orbitUnitX = orbitDx / orbitDistance;
                    orbitUnitY = orbitDy / orbitDistance;
                  } else {
                    var fallbackAngle = presetOrbitHash(i, this._presetOrbitSalt ^ 1597334677) * Math.PI * 2;
                    orbitUnitX = Math.cos(fallbackAngle);
                    orbitUnitY = Math.sin(fallbackAngle);
                    orbitDistance = 0;
                  }
                  var orbitTarget = this._presetOrbitTargetRadius(
                    orbitAnchor, i, orbitUnitX, orbitUnitY, limitMobileGravityWellRange);
                  var attractionAtTarget = orbitAnchor.mass /
                    (orbitTarget * orbitTarget + orbitAnchor.softenedRadius * orbitAnchor.softenedRadius) *
                    0.012 * gravityForceMultiplier;
                  var baseOrbitSpeed = Math.max(0, Math.abs(Number.isFinite(speed) ? speed : 0));
                  var naturalOrbitSpeed = Math.sqrt(Math.max(0, orbitTarget * attractionAtTarget));
                  var orbitSpeed = Math.max(baseOrbitSpeed * 1.5,
                    Math.min(baseOrbitSpeed * 4, naturalOrbitSpeed));
                  var radialTarget = presetOrbitRadialGain * (orbitTarget - orbitDistance);
                  var radialLimit = orbitSpeed * 0.6;
                  radialTarget = Math.max(-radialLimit, Math.min(radialLimit, radialTarget));
                  var orbitDirection = gravitySpin < 0 ? -1 : 1;
                  var tangentX = -orbitUnitY * orbitDirection;
                  var tangentY = orbitUnitX * orbitDirection;
                  var desiredVelocityX = orbitUnitX * radialTarget + tangentX * orbitSpeed;
                  var desiredVelocityY = orbitUnitY * radialTarget + tangentY * orbitSpeed;
                  var controlledX = (desiredVelocityX - vx) * presetOrbitSteeringGain;
                  var controlledY = (desiredVelocityY - vy) * presetOrbitSteeringGain;
                  var rawBlackGravityX = gravityX - whiteGravityX;
                  var rawBlackGravityY = gravityY - whiteGravityY;
                  var rawRadial = rawBlackGravityX * orbitUnitX + rawBlackGravityY * orbitUnitY;
                  var rawTangential = rawBlackGravityX * tangentX + rawBlackGravityY * tangentY;
                  var residualLimit = Math.sqrt(controlledX * controlledX + controlledY * controlledY) *
                    presetOrbitRawFieldShare;
                  var residualTangential = Math.max(-residualLimit,
                    Math.min(residualLimit, rawTangential * presetOrbitRawFieldShare));
                  var residualRadial = 0;
                  if ((orbitDistance < orbitTarget && rawRadial > 0) ||
                      (orbitDistance > orbitTarget && rawRadial < 0)) {
                    residualRadial = Math.max(-residualLimit,
                      Math.min(residualLimit, rawRadial * presetOrbitRawFieldShare));
                  }
                  var orbitBlend = Math.max(0, Math.min(1,
                    (orbitTarget * 3 - orbitDistance) / Math.max(1, orbitTarget * 2)));
                  orbitBlend = orbitBlend * orbitBlend * (3 - 2 * orbitBlend);
                  var slowThreshold = baseOrbitSpeed;
                  var particleSpeedSq = vx * vx + vy * vy;
                  if (slowThreshold > 0 && particleSpeedSq < slowThreshold * slowThreshold) {
                    var particleSpeed = Math.sqrt(particleSpeedSq);
                    var slowBlend = Math.max(0, Math.min(1,
                      (slowThreshold - particleSpeed) / Math.max(0.0001, slowThreshold * 0.5)));
                    slowBlend = slowBlend * slowBlend * (3 - 2 * slowBlend);
                    orbitBlend += (1 - orbitBlend) * slowBlend;
                  }
                  presetOrbitDesiredX[i] = desiredVelocityX;
                  presetOrbitDesiredY[i] = desiredVelocityY;
                  presetOrbitResidualX[i] = tangentX * residualTangential + orbitUnitX * residualRadial;
                  presetOrbitResidualY[i] = tangentY * residualTangential + orbitUnitY * residualRadial;
                  presetOrbitBlend[i] = orbitBlend;
                  presetOrbitControlValid[i] = 1;
                } else {
                  presetOrbitControlValid[i] = 0;
                }
              }
              if (presetOrbitControlValid[i]) {
                var cachedControlledX = (presetOrbitDesiredX[i] - vx) * presetOrbitSteeringGain +
                  presetOrbitResidualX[i];
                var cachedControlledY = (presetOrbitDesiredY[i] - vy) * presetOrbitSteeringGain +
                  presetOrbitResidualY[i];
                var cachedOrbitBlend = presetOrbitBlend[i];
                var cachedBlackGravityX = gravityX - whiteGravityX;
                var cachedBlackGravityY = gravityY - whiteGravityY;
                gravityX = cachedBlackGravityX +
                  (cachedControlledX - cachedBlackGravityX) * cachedOrbitBlend + whiteGravityX;
                gravityY = cachedBlackGravityY +
                  (cachedControlledY - cachedBlackGravityY) * cachedOrbitBlend + whiteGravityY;
                // White wells remain fully present, but opposing fields must not
                // leave a recommended preset parked at a static equilibrium.
                var minimumPresetOrbitSpeed = Math.abs(speed) * 0.75;
                var predictedVelocityX = vx + gravityX;
                var predictedVelocityY = vy + gravityY;
                var cachedDesiredMagnitude = Math.sqrt(
                  presetOrbitDesiredX[i] * presetOrbitDesiredX[i] +
                  presetOrbitDesiredY[i] * presetOrbitDesiredY[i]);
                if (minimumPresetOrbitSpeed > 0 && cachedDesiredMagnitude > 0.0001) {
                  var desiredUnitX = presetOrbitDesiredX[i] / cachedDesiredMagnitude;
                  var desiredUnitY = presetOrbitDesiredY[i] / cachedDesiredMagnitude;
                  var predictedAlongDesired = predictedVelocityX * desiredUnitX +
                    predictedVelocityY * desiredUnitY;
                  if (predictedAlongDesired < minimumPresetOrbitSpeed) {
                    var orbitRecovery = minimumPresetOrbitSpeed - predictedAlongDesired;
                    gravityX += desiredUnitX * orbitRecovery;
                    gravityY += desiredUnitY * orbitRecovery;
                  }
                }
              }
            }
            // The orbit controller may replace most of the raw black field, but
            // it must never replace the strongest outward escape from a visible
            // black halo. This keeps nearby white wells from driving particles
            // through a different black core while preserving their full force.
            gravityX += strongestBlackHaloEscapeX;
            gravityY += strongestBlackHaloEscapeY;
          }
          if (this.gravityWellAccelerationCapped) {
            var gravityAcceleration = Math.sqrt(gravityX * gravityX + gravityY * gravityY);
            var maxGravityAcceleration = Number.isFinite(this.gravityWellAccelerationLimit)
              ? Math.max(0, this.gravityWellAccelerationLimit)
              : 1.5;
            if (gravityAcceleration > maxGravityAcceleration) {
              gravityX *= maxGravityAcceleration / gravityAcceleration;
              gravityY *= maxGravityAcceleration / gravityAcceleration;
            }
          }
          vx += gravityX;
          vy += gravityY;
        }
        // Curved drift motion: apply perpendicular bias to velocity
        if (this.options.curvedDrift) {
          // Pseudo-random but temporal: use particle index + time
          var t = (stepTime || this._lastUpdateTime || 0) * 0.001 * this.options.curvedDriftNoiseSpeed; // seconds
          var phase = i * 12.9898 + t * 6.283185307179586; // 2π per second scaled
          var s = Math.sin(phase);
          // Perpendicular normalized direction to current velocity (fallback when near zero)
          var m = Math.sqrt(vx*vx + vy*vy) || 1e-6;
          var pxn = -vy / m;
          var pyn =  vx / m;
          // ORIGINAL behavior: curvature as fraction of speed without clamping/renorm
          var k = this.options.curvedDriftCurvature; // fraction of speed
          vx += pxn * (k * m * s);
          vy += pyn * (k * m * s);
        }

        var currS = Math.sqrt(vx*vx + vy*vy);
        if (currS < speed) { vx *= 1 + speedRecoveryRate; vy *= 1 + speedRecoveryRate; }
        else if (currS > speed) { vx *= 1 - speedRecoveryRate; vy *= 1 - speedRecoveryRate; }
        x += vx; y += vy;
        if (mobileBlackHoleRadius > 0) {
          var mobileOrbitDx = x - mobileBlackHoleX;
          var mobileOrbitDy = y - mobileBlackHoleY;
          var mobileOrbitDistance = Math.sqrt(mobileOrbitDx * mobileOrbitDx + mobileOrbitDy * mobileOrbitDy);
          if (mobileOrbitDistance > mobileBlackHoleRadius) {
            var mobileOrbitUnitX = mobileOrbitDx / mobileOrbitDistance;
            var mobileOrbitUnitY = mobileOrbitDy / mobileOrbitDistance;
            x = mobileBlackHoleX + mobileOrbitUnitX * mobileBlackHoleRadius;
            y = mobileBlackHoleY + mobileOrbitUnitY * mobileBlackHoleRadius;
            var mobileOrbitOutwardVelocity = vx * mobileOrbitUnitX + vy * mobileOrbitUnitY;
            if (mobileOrbitOutwardVelocity > 0) {
              vx -= mobileOrbitUnitX * mobileOrbitOutwardVelocity;
              vy -= mobileOrbitUnitY * mobileOrbitOutwardVelocity;
            }
          }
        }
        // boundary bounce
        if (this.options.boundaryMode === 'wrap') {
          var sz = this.sizeA[i];
          if (x > width + sz) x = -sz; else if (x < -sz) x = width + sz;
          if (y > height + sz) y = -sz; else if (y < -sz) y = height + sz;
        } else if (this.options.boundaryMode === 'bounce') {
          var s = this.sizeA[i];
          if (x + s > width) { x = width - s; vx = -Math.abs(vx); }
          else if (x - s < 0) { x = s; vx = Math.abs(vx); }
          if (y + s > height) { y = height - s; vy = -Math.abs(vy); }
          else if (y - s < 0) { y = s; vy = Math.abs(vy); }
        }
        if (!Number.isFinite(x) || !Number.isFinite(y)) { x = Math.random() * width; y = Math.random() * height; }
        if (!Number.isFinite(vx) || !Number.isFinite(vy)) { vx = 0; vy = 0; }
        if (capturePoint) {
          var captureDx = x - capturePoint.x;
          var captureDy = y - capturePoint.y;
          var captureDistance = Math.sqrt(captureDx * captureDx + captureDy * captureDy);
          var captureEntryRadius = captureRadius > 0 ? captureRadius : Math.max(1, this.sizeA[i] || 1);
          if (!capturedByCursor && captureDistance <= captureEntryRadius) {
            capturedByCursor = true;
            capturedParticles[i] = 1;
          }
          if (capturedByCursor) {
            if (captureRadius <= 0) {
              x = capturePoint.x;
              y = capturePoint.y;
              vx = 0;
              vy = 0;
            } else {
              if (captureDistance > captureRadius) {
                var captureUnitX = captureDx / captureDistance;
                var captureUnitY = captureDy / captureDistance;
                x = capturePoint.x + captureUnitX * captureRadius;
                y = capturePoint.y + captureUnitY * captureRadius;
                var outwardVelocity = vx * captureUnitX + vy * captureUnitY;
                if (outwardVelocity > 0) {
                  vx -= captureUnitX * outwardVelocity;
                  vy -= captureUnitY * outwardVelocity;
                }
              }
              var captureSpeed = Math.sqrt(vx * vx + vy * vy);
              var captureSpeedLimit = Number.isFinite(this.options.cursorCaptureMaxSpeed)
                ? Math.max(0, this.options.cursorCaptureMaxSpeed)
                : 2.64;
              if (captureSpeed > captureSpeedLimit) {
                vx *= captureSpeedLimit / captureSpeed;
                vy *= captureSpeedLimit / captureSpeed;
              }
            }
          }
        }
        this.posX[i] = x; this.posY[i] = y; this.velX[i] = vx; this.velY[i] = vy;
      }
      if (capturePoint) {
        if (!this._cursorCaptureAppliedPoint) this._cursorCaptureAppliedPoint = { x: capturePoint.x, y: capturePoint.y };
        else {
          this._cursorCaptureAppliedPoint.x = capturePoint.x;
          this._cursorCaptureAppliedPoint.y = capturePoint.y;
        }
      }
    }),
    // Sync object array from SoA for rendering and grid assignment
    (b.prototype._syncObjectsFromSoA = function() {
      this._canInterpolate = false;
      var n = this.numParticles|0;
      for (var i = 0; i < n; i++) {
        var p = this.o[i];
        p.x = this.posX[i];
        p.y = this.posY[i];
        p.velocity.x = this.velX[i];
        p.velocity.y = this.velY[i];
        p.size = this.sizeA[i];
      }
    }),
    b
  );

  // The line grid fixes the traversal order. A second, finer index only
  // removes impossible contacts. Reordering contacts changes chain reactions.
  function collisionIndex(network, diameter) {
    if (network.numParticles < 3000 || network.gridCellSize < 3 * diameter) return null;
    if (predictParticlePairWork(network.grid, network.gridWidth, network.gridHeight) < 500000) return null;
    var size = network.i.size;
    var side = Math.max(8, diameter, Math.ceil(Math.max(size.width, size.height) / 320));
    var cols = Math.ceil(size.width / side), rows = Math.ceil(size.height / side);
    if (!cols || !rows || side >= network.gridCellSize / 2) return null;
    var index = network._collisionIndex || (network._collisionIndex = {});
    index.gridWidth = cols;
    index.gridHeight = rows;
    index.gridSize = cols * rows;
    index.gridCellSize = side;
    var bins = populateParticleGrid(index, network.o, network.numParticles);
    // Clumps are faster with the original linear scan. Cap the work done
    // while looking for the next contact, even during a gather.
    for (var c = 0; c < index._touchedCells.length; c++) {
      if (bins[index._touchedCells[c]].length > 32) return null;
    }
    if (!index.owner || index.owner.length < network.numParticles) {
      index.owner = new Int32Array(network.numParticles);
    }
    for (var t = 0; t < network._touchedCells.length; t++) {
      var id = network._touchedCells[t], cell = network.grid[id];
      cell.minX = cell.minY = Infinity;
      cell.maxX = cell.maxY = -Infinity;
      for (var i = 0; i < cell.length; i++) {
        var p = cell[i];
        index.owner[p.index] = id;
        includeContactCenter(cell, p);
      }
    }
    return index;
  }

  // Keep conservative bounds for the original cell owners. Impacts may
  // push a center over a cell edge, so bounds can grow throughout a tick.
  function includeContactCenter(cell, p) {
    if (p.x < cell.minX) cell.minX = p.x;
    if (p.x > cell.maxX) cell.maxX = p.x;
    if (p.y < cell.minY) cell.minY = p.y;
    if (p.y > cell.maxY) cell.maxY = p.y;
  }

  function contactBin(index, p) {
    var x = Math.max(0, Math.min(index.gridWidth - 1, Math.floor(p.x / index.gridCellSize)));
    var y = Math.max(0, Math.min(index.gridHeight - 1, Math.floor(p.y / index.gridCellSize)));
    return x + y * index.gridWidth;
  }

  function moveContact(index, particle, oldBin) {
    var bin = contactBin(index, particle);
    if (oldBin === bin) return true;
    var previous = index.grid[oldBin], next = index.grid[bin];
    previous.splice(previous.indexOf(particle), 1);
    if (!next.length) index._touchedCells.push(bin);
    return next.push(particle) <= 32;
  }

  // The coarse cell's order is ascending particle index. After each bounce
  // both centers may move, so re-query only the unvisited suffix.
  function nextContact(index, a, target, last, diameter, diameterSq) {
    // The contact circle usually touches only one or two bins. Clamp both
    // edges, including particles just outside the viewport. Recompute after
    // each bounce because the center may cross a bin boundary.
    var width = index.gridWidth, height = index.gridHeight, side = index.gridCellSize;
    var reach = diameter + 1e-7;
    var left = Math.max(0, Math.min(width - 1, Math.floor((a.x - reach) / side)));
    var right = Math.max(0, Math.min(width - 1, Math.floor((a.x + reach) / side)));
    var top = Math.max(0, Math.min(height - 1, Math.floor((a.y - reach) / side)));
    var bottom = Math.max(0, Math.min(height - 1, Math.floor((a.y + reach) / side)));
    var best = null;
    for (var iy = top; iy <= bottom; iy++) {
      for (var ix = left; ix <= right; ix++) {
        var nearby = index.grid[ix + iy * width];
        for (var k = 0; k < nearby.length; k++) {
          var b = nearby[k];
          if (b.index <= last || index.owner[b.index] !== target || (best && b.index >= best.index)) continue;
          var dx = b.x - a.x, dy = b.y - a.y;
          if (dx * dx + dy * dy <= diameterSq) best = b;
        }
      }
    }
    return best;
  }

  // The grid cell is at least one diameter wide. Visit each pair once,
  // including the four forward neighbors across edges and corners.
  function resolveGridCollisions(grid, width, height, diameter, audio, index) {
    var diameterSq = diameter * diameter;
    for (var x = 0; x < width; x++) {
      for (var y = 0; y < height; y++) {
        var cell = grid[x + y * width];
        if (!cell.length) continue;
        for (var nx = x; nx <= x + 1 && nx < width; nx++) {
          for (var ny = nx === x ? y : Math.max(0, y - 1); ny <= y + 1 && ny < height; ny++) {
            var other = grid[nx + ny * width];
            if (!other.length) continue;
            for (var i = 0; i < cell.length; i++) {
              var start = cell === other ? i + 1 : 0;
              if (index) {
                var a = cell[i], last = start ? a.index : -1;
                var margin = diameter + 1e-7;
                if (cell !== other && (a.x + margin < other.minX || a.x - margin > other.maxX ||
                    a.y + margin < other.minY || a.y - margin > other.maxY)) continue;
                while (index) {
                  var b = nextContact(index, a, nx + ny * width, last, diameter, diameterSq);
                  if (!b) break;
                  var bin = contactBin(index, a), otherBin = contactBin(index, b);
                  resolveCollision(a, b, diameter, diameterSq, audio);
                  includeContactCenter(cell, a);
                  includeContactCenter(other, b);
                  last = b.index;
                  if (!moveContact(index, a, bin) || !moveContact(index, b, otherBin)) {
                    index = null;
                    start = other.indexOf(b) + 1;
                  }
                }
                if (index) continue;
              }
              for (var j = start; j < other.length; j++) {
                resolveCollision(cell[i], other[j], diameter, diameterSq, audio);
              }
            }
          }
        }
      }
    }
  }

  function resolveCollision(a, b, diameter, diameterSq, audio) {
    var dx = b.x - a.x, dy = b.y - a.y;
    var distanceSq = dx * dx + dy * dy;
    if (distanceSq > diameterSq) return;
    var distance = Math.sqrt(distanceSq);
    // Coincident centers have no normal. Use a deterministic axis.
    var nx = distance ? dx / distance : 1;
    var ny = distance ? dy / distance : 0;
    var half = (diameter - distance) * 0.5;
    a.x -= nx * half; a.y -= ny * half;
    b.x += nx * half; b.y += ny * half;
    var approach = (b.velocity.x - a.velocity.x) * nx + (b.velocity.y - a.velocity.y) * ny;
    if (approach < 0) {
      if (audio && -approach > audio.peak) audio.peak = -approach;
      a.velocity.x += approach * nx;
      a.velocity.y += approach * ny;
      b.velocity.x -= approach * nx;
      b.velocity.y -= approach * ny;
    }
  }

  function sampleIntroPair(a, b, limit) {
    // Symmetric hash so that crossing a grid boundary never rerolls a pair.
    return (Math.imul((a.index + 11) * (b.index + 11), 0x9e3779b1) >>> 0) < limit;
  }

  function populateParticleGrid(network, particles, numParticles) {
    var gridWidth = network.gridWidth, gridHeight = network.gridHeight;
    var gridSize = network.gridSize, gridCellSize = network.gridCellSize;
    var i;
    // Touch-clearing grid reuse
    if (!network.grid) {
      network.grid = new Array(gridSize);
      for (i = 0; i < gridSize; i++) network.grid[i] = [];
      network._touchedCells = [];
    } else if (network.grid.length !== gridSize) {
      network.grid = new Array(gridSize);
      for (i = 0; i < gridSize; i++) network.grid[i] = [];
      network._touchedCells = [];
    } else {
      for (i = 0; i < (network._touchedCells ? network._touchedCells.length : 0); i++) {
        network.grid[network._touchedCells[i]].length = 0;
      }
      if (network._touchedCells) network._touchedCells.length = 0; else network._touchedCells = [];
    }
    var grid = network.grid;
    // Assign particles to grid cells
    for (i = 0; i < numParticles; i++) {
      var particle = particles[i];

      var gridX = Math.floor(particle.x / gridCellSize);
      var gridY = Math.floor(particle.y / gridCellSize);

      gridX = Math.min(Math.max(gridX, 0), gridWidth - 1);
      gridY = Math.min(Math.max(gridY, 0), gridHeight - 1);

      var cellIndex = gridX + gridY * gridWidth;
      if (grid[cellIndex].length === 0) network._touchedCells.push(cellIndex);
      grid[cellIndex].push(particle);
    }
    return grid;
  }

  // Split each cell by stable particle ID. The same ID always lands in the
  // same group across cell boundaries, so links do not reroll as particles move.
  // Only inspect matching groups in the five forward cells. The ordinary grid
  // remains intact for collision and force traversal.
  function drawBudgetedConnections(network, grid, work) {
    var diagnostics = network.lineDetailDiagnostics;
    var width = network.gridWidth, height = network.gridHeight;
    var count = network.numParticles, cells = network._touchedCells;
    var target = [160000, 90000, 50000][network._lineDetailQualityIndex];
    var groups = network._neighborGroups || 1;
    // Powers of two keep existing pairs nested across quality changes.
    while (groups < 256 && work > target * groups * 1.25) groups *= 2;
    while (groups > 1 && work < target * groups * 0.45) groups /= 2;
    network._neighborGroups = groups;
    diagnostics.neighborGroups = groups;
    diagnostics.visitedPairs = 0;
    var capacity = cells.length * groups;
    if (!network._neighborHeads || network._neighborHeads.length < capacity) {
      network._neighborHeads = new Int32Array(capacity);
    }
    if (!network._neighborNext || network._neighborNext.length < count) {
      network._neighborNext = new Int32Array(count);
    }
    var heads = network._neighborHeads, next = network._neighborNext;
    heads.fill(-1, 0, capacity);
    var shift = 32 - Math.log2(groups);
    for (var i = 0; i < cells.length; i++) {
      var cell = grid[cells[i]];
      cell.groupOffset = i * groups;
      for (var j = cell.length - 1; j >= 0; j--) {
        var id = cell[j].index;
        var slot = cell.groupOffset + (Math.imul(id + 1, 0x9e3779b1) >>> shift);
        next[id] = heads[slot];
        heads[slot] = id;
      }
    }

    var particles = network.o;
    var maxChecks = Math.min(48, Math.ceil(target * 2 / count));
    for (var c = 0; c < cells.length; c++) {
      var cellIndex = cells[c];
      var x = cellIndex % width, y = Math.floor(cellIndex / width);
      var source = grid[cellIndex];
      for (var m = 0; m < source.length; m++) {
        var a = source[m];
        var group = Math.imul(a.index + 1, 0x9e3779b1) >>> shift;
        var remaining = maxChecks;
        for (var nx = x; nx <= x + 1 && nx < width && remaining; nx++) {
          for (var ny = nx === x ? y : Math.max(0, y - 1); ny <= y + 1 && ny < height && remaining; ny++) {
            var other = grid[nx + ny * width];
            if (!other.length) continue;
            var first = source === other ? next[a.index] : heads[other.groupOffset + group];
            for (var b = first; b >= 0 && remaining; b = next[b]) {
              interactParticles(network, a, particles[b]);
              remaining--;
            }
          }
        }
        diagnostics.visitedPairs += maxChecks - remaining;
      }
    }
  }

  function predictParticlePairWork(grid, gridWidth, gridHeight) {
    var pairWork = 0;
    for (var x = 0; x < gridWidth; x++) {
      for (var y = 0; y < gridHeight; y++) {
        var count = grid[x + y * gridWidth].length;
        pairWork += count * (count - 1) / 2;
        for (var offsetX = 0; offsetX <= 1; offsetX++) {
          var neighborX = x + offsetX;
          if (neighborX >= gridWidth) continue;
          var firstOffsetY = offsetX === 0 ? 1 : -1;
          for (var offsetY = firstOffsetY; offsetY <= 1; offsetY++) {
            var neighborY = y + offsetY;
            if (neighborY < 0 || neighborY >= gridHeight) continue;
            pairWork += count * grid[neighborX + neighborY * gridWidth].length;
          }
        }
      }
    }
    return pairWork;
  }

  function drawGatheredParticles(network, particles, numParticles) {
    if (network.options.trails && numParticles && network._frameParticleCssColor) {
      // Keep separate fills for overlapping translucent particles. Canvas
      // state is shared across the pass, so set it just once.
      var context = network.g;
      context.fillStyle = network._frameParticleCssColor;
      context.globalAlpha = network.options.opacity;
      for (var j = 0; j < numParticles; j++) {
        particles[j].h(network._frameParticleCssColor, true);
      }
      return;
    }
    for (var i = 0; i < numParticles; i++) {
      var particle = particles[i];
      if (!network.options.trails && network.glRenderer && network.glRenderer.addPoint) {
        network.glRenderer.addPoint(
          particle.x,
          particle.y,
          network._frameParticleColor,
          particle.size || network.options.particleSize
        );
      } else {
        particle.h(network._frameParticleCssColor);
      }
    }
  }

  function interactParticleForcesInGrid(network, grid, gridWidth, gridHeight) {
    for (var x = 0; x < gridWidth; x++) {
      for (var y = 0; y < gridHeight; y++) {
        var cellParticles = grid[x + y * gridWidth];
        var numCellParticles = cellParticles.length;
        for (var m = 0; m < numCellParticles; m++) {
          var particleA = cellParticles[m];
          for (var n = m + 1; n < numCellParticles; n++) {
            interactParticleForces(network, particleA, cellParticles[n]);
          }
          for (var offsetX = 0; offsetX <= 1; offsetX++) {
            var neighborX = x + offsetX;
            if (neighborX >= gridWidth) continue;
            var firstOffsetY = offsetX === 0 ? 1 : -1;
            for (var offsetY = firstOffsetY; offsetY <= 1; offsetY++) {
              var neighborY = y + offsetY;
              if (neighborY < 0 || neighborY >= gridHeight) continue;
              var neighborParticles = grid[neighborX + neighborY * gridWidth];
              for (var k = 0; k < neighborParticles.length; k++) {
                interactParticleForces(network, particleA, neighborParticles[k]);
              }
            }
          }
        }
      }
    }
  }

  function interactParticleForces(network, particleA, particleB) {
    var options = network.options;
    var dx = particleA.x - particleB.x;
    var dy = particleA.y - particleB.y;
    var distanceSq = dx * dx + dy * dy;

    if (distanceSq < 0.0001) return;

    var interDistSq = options.particleInteractionDistance * options.particleInteractionDistance;
    if (distanceSq < interDistSq) {
      var cx = (particleA.x + particleB.x) / 2;
      var cy = (particleA.y + particleB.y) / 2;
      if (options.particleRepulsion) {
        applyParticleInteraction(particleA, particleB, cx, cy, options.particleInteractionDistance, options.particleRepulsionForce);
      } else if (options.particleAttraction) {
        applyParticleInteraction(
          particleA,
          particleB,
          cx,
          cy,
          options.particleInteractionDistance,
          -Math.abs(options.particleAttractionForce)
        );
      }
    }

    if (isNaN(particleA.velocity.x) || isNaN(particleA.velocity.y)) {
      console.warn("particleA velocity is NaN. Resetting to zero.");
      particleA.velocity.x = 0;
      particleA.velocity.y = 0;
    }
    if (isNaN(particleB.velocity.x) || isNaN(particleB.velocity.y)) {
      console.warn("particleB velocity is NaN. Resetting to zero.");
      particleB.velocity.x = 0;
      particleB.velocity.y = 0;
    }
  }

  function nearPointer(pointer, particle, radiusSq) {
    var dx = pointer.x - particle.x, dy = pointer.y - particle.y;
    return dx * dx + dy * dy < radiusSq;
  }

  function interactParticles(network, particleA, particleB) {
    var options = network.options;
    var dx = particleA.x - particleB.x;
    var dy = particleA.y - particleB.y;
    var distanceSq = dx * dx + dy * dy;

    if (distanceSq < 0.0001) return;

    var lineDistSq = options.lineConnectionDistance * options.lineConnectionDistance;
    if (distanceSq <= lineDistSq) {
      var distance = Math.sqrt(distanceSq);
      var g = network.g;
      var gradient = null;
      var glColor1 = null;
      var glColor2 = null;
      var cssColor1 = null;
      var cssColor2 = null;
      var alphaFactor = (options.lineConnectionDistance - distance) / options.lineConnectionDistance;
      var emittedSegmentCount = options.lineJitter ? Math.max(2, options.lineJitterSegments | 0) : 1;
      alphaFactor = evaluateAdaptiveLine(
        network,
        particleA,
        particleB,
        alphaFactor,
        emittedSegmentCount
      );
      var lineAccepted = alphaFactor >= 0;

      if (lineAccepted && network.glRenderer && network.glRenderer.linePalette) {
        var pointer = options.interactive && network.p;
        var radiusSq = options.proximityEffectDistance * options.proximityEffectDistance;
        network.glRenderer.addPaletteLine(particleA, particleB, alphaFactor,
          pointer && nearPointer(pointer, particleA, radiusSq),
          pointer && nearPointer(pointer, particleB, radiusSq));
        lineAccepted = false;
      }

      if (lineAccepted && options.useDistanceEffect) {
        var colorFactor = Math.min(distance / options.maxColorChangeDistance, 1);

        if (network.glRenderer && network.glRenderer.addLine) {
          var startColor = network.startColorRgb;
          var endColor = network.endColorRgb;
          glLineColor1Scratch[0] = Math.round(startColor[0] + colorFactor * (endColor[0] - startColor[0])) / 255;
          glLineColor1Scratch[1] = Math.round(startColor[1] + colorFactor * (endColor[1] - startColor[1])) / 255;
          glLineColor1Scratch[2] = Math.round(startColor[2] + colorFactor * (endColor[2] - startColor[2])) / 255;
          glLineColor1Scratch[3] = alphaFactor;
          copyRgb01WithAlpha(glLineColor1Scratch, glLineColor2Scratch, alphaFactor);
          glColor1 = glLineColor1Scratch;
          glColor2 = glLineColor2Scratch;
        } else {
          var interpolatedColor = interpolateColor(network.startColorRgb, network.endColorRgb, colorFactor);
          var colorString = rgbToString(interpolatedColor);
          cssColor1 = colorString;
          cssColor2 = colorString;
          gradient = g.createLinearGradient(particleA.x, particleA.y, particleB.x, particleB.y);
          gradient.addColorStop(0, cssColor1);
          gradient.addColorStop(1, cssColor2);
        }
      } else if (lineAccepted && options.lineColorCycling && options.gradientEffect) {
        if (network.glRenderer && network.glRenderer.addLine) {
          glColor1 = copyRgb01WithAlpha(network._frameLineColor1, glLineColor1Scratch, alphaFactor);
          glColor2 = copyRgb01WithAlpha(network._frameLineColor2, glLineColor2Scratch, alphaFactor);
        } else {
          cssColor1 = network.currentLineColor1;
          cssColor2 = network.currentLineColor2;
          gradient = g.createLinearGradient(particleA.x, particleA.y, particleB.x, particleB.y);
          gradient.addColorStop(0, cssColor1);
          gradient.addColorStop(1, cssColor2);
        }
      } else if (lineAccepted && options.lineColorCycling) {
        if (network.glRenderer && network.glRenderer.addLine) {
          glColor1 = copyRgb01WithAlpha(network._frameLineColor1, glLineColor1Scratch, alphaFactor);
          glColor2 = copyRgb01WithAlpha(network._frameLineColor1, glLineColor2Scratch, alphaFactor);
        } else {
          // Use current cycling color per draw; do not reuse cached gradient
          cssColor1 = network.currentLineColor1;
          cssColor2 = network.currentLineColor1;
          gradient = g.createLinearGradient(particleA.x, particleA.y, particleB.x, particleB.y);
          gradient.addColorStop(0, cssColor1);
          gradient.addColorStop(1, cssColor2);
        }
      } else if (lineAccepted && options.gradientEffect) {
        if (network.glRenderer && network.glRenderer.addLine) {
          glColor1 = copyRgb01WithAlpha(network._frameLineColor1, glLineColor1Scratch, alphaFactor);
          glColor2 = copyRgb01WithAlpha(network._frameLineColor2, glLineColor2Scratch, alphaFactor);
        } else {
          cssColor1 = options.gradientColor1;
          cssColor2 = options.gradientColor2;
          gradient = g.createLinearGradient(particleA.x, particleA.y, particleB.x, particleB.y);
          gradient.addColorStop(0, cssColor1);
          gradient.addColorStop(1, cssColor2);
        }
      } else if (lineAccepted) {
        if (network.glRenderer && network.glRenderer.addLine) {
          glColor1 = copyRgb01WithAlpha(network._frameLineColor1, glLineColor1Scratch, alphaFactor);
          glColor2 = copyRgb01WithAlpha(network._frameLineColor1, glLineColor2Scratch, alphaFactor);
        } else {
          cssColor1 = options.gradientColor1;
          cssColor2 = options.gradientColor1;
          gradient = network.cachedGradient2;
          if (!gradient) {
            gradient = g.createLinearGradient(0, 0, 0, 0);
            gradient.addColorStop(0, cssColor1);
            gradient.addColorStop(1, cssColor2);
            network.cachedGradient2 = gradient;
          }
        }
      }

      if (lineAccepted && network._blackHoleLineTintActive) {
        var hasGlLines = !!(network.glRenderer && network.glRenderer.addLine);
        if (!hasGlLines) {
          prepareBaseLineColorsForBlackHoleTint(network, distance, alphaFactor);
          glColor1 = glLineColor1Scratch;
          glColor2 = glLineColor2Scratch;
        }
        var tintedA = applyBlackHoleLineTint(network, particleA, glColor1);
        var tintedB = applyBlackHoleLineTint(network, particleB, glColor2);
        if (!hasGlLines && (tintedA || tintedB)) {
          cssColor1 = rgb01ToCss(glColor1);
          cssColor2 = rgb01ToCss(glColor2);
          gradient = g.createLinearGradient(particleA.x, particleA.y, particleB.x, particleB.y);
          gradient.addColorStop(0, cssColor1);
          gradient.addColorStop(1, cssColor2);
        }
      }

      if (lineAccepted && options.interactive && network.p) {
        var proximityDistanceSq = options.proximityEffectDistance * options.proximityEffectDistance;
        var particleANearPointer = nearPointer(network.p, particleA, proximityDistanceSq);
        var particleBNearPointer = nearPointer(network.p, particleB, proximityDistanceSq);
        if (network.glRenderer && network.glRenderer.addLine) {
          if (particleANearPointer) {
            glColor1 = copyRgb01WithAlpha(network._frameProximityColor, glLineColor1Scratch, alphaFactor);
          }
          if (particleBNearPointer) {
            glColor2 = copyRgb01WithAlpha(network._frameProximityColor, glLineColor2Scratch, alphaFactor);
          }
        } else if (particleANearPointer || particleBNearPointer) {
          gradient = g.createLinearGradient(particleA.x, particleA.y, particleB.x, particleB.y);
          gradient.addColorStop(0, particleANearPointer ? options.proximityEffectColor : cssColor1);
          gradient.addColorStop(1, particleBNearPointer ? options.proximityEffectColor : cssColor2);
        }
      }

      if (lineAccepted && network.glRenderer && network.glRenderer.addLine && glColor1 && glColor2) {
        // if ((network._lastUpdateTime || 0) >= (network._debugNextLogTime || 0)) {
        //   console.debug('[PN] addLine colors', glColor1, glColor2);
        // }
        if (network.options.lineJitter) {
          // Jittered polyline approximation in GL: split into segments
          var segs = Math.max(2, network.options.lineJitterSegments|0);
          var dxj = particleB.x - particleA.x; var dyj = particleB.y - particleA.y;
          var lenj = Math.max(1e-6, Math.hypot(dxj, dyj));
          var nxj = -dyj / lenj, nyj = dxj / lenj; // perpendicular unit
          var ampFrac = network.options.lineJitterAmplitude != null ? network.options.lineJitterAmplitude : 0.12;
          var amp = Math.min(6, ampFrac * lenj);
          var tphase = (network._pulsePhase || 0);
          var prevX = particleA.x;
          var prevY = particleA.y;
          var color1R = glColor1[0], color1G = glColor1[1], color1B = glColor1[2], color1A = glColor1[3];
          var color2R = glColor2[0], color2G = glColor2[1], color2B = glColor2[2], color2A = glColor2[3];
          for (var si = 1; si <= segs; si++) {
            var t = si / segs;
            var bx = particleA.x + dxj * t;
            var by = particleA.y + dyj * t;
            var jitter = Math.sin(t * 12.9898 + tphase) * 0.5 + Math.cos(t * 78.233 + tphase * 0.5) * 0.5;
            var taper = 1 - Math.abs(0.5 - t) * 1.6;
            var off = jitter * amp * taper;
            var cx = bx + nxj * off;
            var cy = by + nyj * off;
            // interpolate colors per segment end
            var leftT = t - 1 / segs;
            glSegmentColor1Scratch[0] = color1R + (color2R - color1R) * leftT;
            glSegmentColor1Scratch[1] = color1G + (color2G - color1G) * leftT;
            glSegmentColor1Scratch[2] = color1B + (color2B - color1B) * leftT;
            glSegmentColor1Scratch[3] = color1A + (color2A - color1A) * leftT;
            glSegmentColor2Scratch[0] = color1R + (color2R - color1R) * t;
            glSegmentColor2Scratch[1] = color1G + (color2G - color1G) * t;
            glSegmentColor2Scratch[2] = color1B + (color2B - color1B) * t;
            glSegmentColor2Scratch[3] = color1A + (color2A - color1A) * t;
            network.glRenderer.addLine(prevX, prevY, glSegmentColor1Scratch, cx, cy, glSegmentColor2Scratch);
            prevX = cx;
            prevY = cy;
          }
        } else {
          network.glRenderer.addLine(
            particleA.x, particleA.y, glColor1,
            particleB.x, particleB.y, glColor2
          );
        }
      } else if (lineAccepted) {
        // 2D Canvas path
        g.globalAlpha = alphaFactor;
        g.lineWidth = 1.2;
        if (network.options.lineJitter) {
          var segs2 = Math.max(2, network.options.lineJitterSegments|0);
          var dx2 = particleB.x - particleA.x; var dy2 = particleB.y - particleA.y;
          var len2 = Math.max(1e-6, Math.hypot(dx2, dy2));
          var nx2 = -dy2 / len2, ny2 = dx2 / len2;
          var ampFrac2 = network.options.lineJitterAmplitude != null ? network.options.lineJitterAmplitude : 0.12;
          var amp2 = Math.min(6, ampFrac2 * len2);
          var tphase2 = (network._pulsePhase || 0);
          // build jittered polyline
          g.beginPath();
          var sx = particleA.x, sy = particleA.y;
          g.moveTo(sx, sy);
          for (var si2 = 1; si2 <= segs2; si2++) {
            var t2 = si2 / segs2;
            var bx2 = particleA.x + dx2 * t2;
            var by2 = particleA.y + dy2 * t2;
            var jitter2 = Math.sin(t2 * 12.9898 + tphase2) * 0.5 + Math.cos(t2 * 78.233 + tphase2 * 0.5) * 0.5;
            var taper2 = 1 - Math.abs(0.5 - t2) * 1.6;
            var off2 = jitter2 * amp2 * taper2;
            var cx2 = bx2 + nx2 * off2;
            var cy2 = by2 + ny2 * off2;
            g.lineTo(cx2, cy2);
          }
          g.strokeStyle = gradient;
          g.stroke();
        } else {
          g.beginPath();
          g.strokeStyle = gradient;
          g.moveTo(particleA.x, particleA.y);
          g.lineTo(particleB.x, particleB.y);
          g.stroke();
        }
      }
    }
    if (isNaN(particleA.velocity.x) || isNaN(particleA.velocity.y)) {
      console.warn("particleA velocity is NaN. Resetting to zero.");
      particleA.velocity.x = 0;
      particleA.velocity.y = 0;
    }

    if (isNaN(particleB.velocity.x) || isNaN(particleB.velocity.y)) {
      console.warn("particleB velocity is NaN. Resetting to zero.");
      particleB.velocity.x = 0;
      particleB.velocity.y = 0;
    }
  }

  // Remove internal PerformanceMonitor - we'll only use the external one from PerformanceMonitor.js

});

// Usage example with explicit PerformanceMonitor module
var options = {
  performanceOverlay: false, // Disable by default, let user toggle with 'P' key
  // Background options
  background: "#000000",

  // Particle options
  particleColor: "#888",
  particleSize: 1,
  particleColorCycling: false,
  particleCyclingSpeed: 10,
  

  // Line options
  gradientEffect: true,
  gradientColor1: "#ecf00c",
  gradientColor2: "#e00000",
  lineColorCycling: true,
  lineCyclingSpeed: 40,

  // Interaction options
  interactive: true,
  proximityEffectColor: "#0080ff",
  proximityEffectDistance: 125,
  attractionRange: 5,
  attractionIntensity: 5,
  repulsionRange: 5,
  repulsionIntensity: 5,

  // Velocity and density options
  speed: "1",
  density: "5000",
  initialDesktopParticleCount: 1000,

  // Color effect options
  opacity: 0.7,
  useDistanceEffect: false,
  maxColorChangeDistance: 120,
  startColor: "#0BDA51",
  endColor: "#BF00FF",

  // Explosion options
  particleInteractionDistance: 1,
  particleRepulsionForce: 3,

  lineConnectionDistance: 120,
};

window.particleNetworkOptions = options;
window.ParticleNetworkLifecycle.install(ParticleNetwork);
window.createParticleNetwork = function () {
  if (window.particleInstance && !window.particleInstance._destroyed) {
    return window.particleInstance;
  }
  var canvasDiv = document.getElementById("particle-canvas");
  if (!canvasDiv) return null;
  window.particleInstance = window.ParticleNetworkLifecycle.create(
    ParticleNetwork,
    canvasDiv,
    window.particleNetworkOptions
  );
  return window.particleInstance;
};

// Auto-initialize the first instance; the same factory supports tested recreation.
var particleCanvas = window.createParticleNetwork();
