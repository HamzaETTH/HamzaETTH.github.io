(function (window) {
  'use strict';

  function callListener(listener, receiver, args) {
    if (typeof listener === 'function') return listener.apply(receiver, args);
    if (listener && typeof listener.handleEvent === 'function') {
      return listener.handleEvent.apply(listener, args);
    }
  }

  function invokeOwned(owner, listener, receiver, args) {
    if (!owner || owner._destroyed) return;
    var nativeSetTimeout = window.setTimeout;
    var nativeClearTimeout = window.clearTimeout;
    window.setTimeout = function (callback, delay) {
      var callbackArgs = Array.prototype.slice.call(arguments, 2);
      var id = null;
      id = nativeSetTimeout(function () {
        owner.__lifecycleTimeouts.delete(id);
        invokeOwned(owner, callback, window, callbackArgs);
      }, delay);
      owner.__lifecycleTimeouts.add(id);
      return id;
    };
    window.clearTimeout = function (id) {
      owner.__lifecycleTimeouts.delete(id);
      return nativeClearTimeout(id);
    };
    try {
      return callListener(listener, receiver, args);
    } finally {
      window.setTimeout = nativeSetTimeout;
      window.clearTimeout = nativeClearTimeout;
    }
  }

  function create(ParticleNetwork, target, options) {
    var baseAdd = EventTarget.prototype.addEventListener;
    var records = [];
    var owner = { value: null };
    var originalPosition = target.style.position;

    EventTarget.prototype.addEventListener = function (type, listener, listenerOptions) {
      var eventTarget = this;
      var wrapped = function () {
        return invokeOwned(owner.value, listener, eventTarget, arguments);
      };
      records.push({
        target: eventTarget,
        type: type,
        listener: wrapped,
        options: listenerOptions
      });
      return baseAdd.call(eventTarget, type, wrapped, listenerOptions);
    };

    var instance;
    try {
      instance = new ParticleNetwork(target, options);
    } finally {
      EventTarget.prototype.addEventListener = baseAdd;
    }
    owner.value = instance;
    instance.__lifecycleListeners = records;
    instance.__lifecycleTimeouts = new Set();
    instance.__containerPosition = originalPosition;
    instance._destroyed = false;
    return instance;
  }

  function install(ParticleNetwork) {
    if (ParticleNetwork.prototype.destroy) return;
    ParticleNetwork.prototype.destroy = function () {
      if (this._destroyed) return;
      this._destroyed = true;
      if (this._collisionAudio) this._collisionAudio.close();
      this._collisionAudio = null;

      if (this._rafId != null) cancelAnimationFrame(this._rafId);
      this._rafId = null;
      this._rafActive = false;
      this._resumeOnVisible = false;
      if (this._startupGravityIntroTimer != null) clearTimeout(this._startupGravityIntroTimer);
      if (this._startupGravityWellTimer != null) clearTimeout(this._startupGravityWellTimer);
      this._startupGravityIntroTimer = null;
      this._startupGravityWellTimer = null;
      this._startupGravityWellId = null;
      this._startupGravityState = 'stopped';
      if (this.m != null) clearTimeout(this.m);
      this.m = null;
      if (this._resizeObserver) this._resizeObserver.disconnect();
      this._resizeObserver = null;
      if (this.__lifecycleTimeouts) {
        this.__lifecycleTimeouts.forEach(function (id) { clearTimeout(id); });
        this.__lifecycleTimeouts.clear();
      }
      if (this._handleVisibilityChange) {
        document.removeEventListener('visibilitychange', this._handleVisibilityChange);
        this._handleVisibilityChange = null;
      }
      if (this.__lifecycleListeners) {
        this.__lifecycleListeners.forEach(function (record) {
          record.target.removeEventListener(record.type, record.listener, record.options);
        });
        this.__lifecycleListeners.length = 0;
      }

      Array.prototype.forEach.call(document.body.children, function (node) {
        if (node.textContent === 'Attract: HOLD A' && node.style.position === 'fixed') node.remove();
      });
      if (this._cancelMobileHold) this._cancelMobileHold();
      if (this._activePointers) this._activePointers.clear();
      this._gatherActive = false;
      this.attractionForce = null;
      this.repulsionForce = null;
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
      this._selectionMarqueeState = null;
      this._objectSelectionDrag = null;
      this._gravityWellDrag = null;
      this._gravityWellSnapState = null;
      this._gravityWellGuideState = null;
      this._gravityWellOverlayLayout = null;
      this.gravityWellInfoExpanded = false;
      this._selectionMarkerDiagnostics = null;
      this.p = null;

      if (this.performanceMonitor && this.performanceMonitor.destroy) this.performanceMonitor.destroy();
      if (this.glRenderer && this.glRenderer.destroy) this.glRenderer.destroy();
      if (this._lostGlRenderer) this._lostGlRenderer.destroy();
      this._lostGlRenderer = null;
      if (this._gravityWellOverlay && this._gravityWellOverlay.parentNode) this._gravityWellOverlay.parentNode.removeChild(this._gravityWellOverlay);
      if (this._gravityWellRadiusLabel && this._gravityWellRadiusLabel.parentNode) this._gravityWellRadiusLabel.parentNode.removeChild(this._gravityWellRadiusLabel);
      if (this._gravityWellStrengthLabel && this._gravityWellStrengthLabel.parentNode) this._gravityWellStrengthLabel.parentNode.removeChild(this._gravityWellStrengthLabel);
      if (this._selectionMarqueeElement && this._selectionMarqueeElement.parentNode) this._selectionMarqueeElement.parentNode.removeChild(this._selectionMarqueeElement);
      if (this._selectionOverlay && this._selectionOverlay.parentNode) this._selectionOverlay.parentNode.removeChild(this._selectionOverlay);
      if (this.canvas && this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
      if (this.k && this.k.parentNode) this.k.parentNode.removeChild(this.k);
      if (this.i) {
        this.i.style.position = this.__containerPosition;
        delete this.i.size;
      }

      this.o = null;
      this.grid = null;
      this._collisionIndex = null;
      this._forceGrid = null;
      this.posX = null;
      this.posY = null;
      this.velX = null;
      this.velY = null;
      this.sizeA = null;
      this.numParticles = 0;
      this._activePointers = null;
      this._mobileGesture = null;
      this.gravityWells = null;
      this.activeGravityWellPreset = null;
      this.lastGravityWellPresetId = null;
      this._gravityWellPresetAdjustment = null;
      this._gravityWellPresetViewport = null;
      this._gravityWellPresetUsesRecommendedMotion = false;
      this._presetOrbitActive = false;
      this._presetOrbitAnchors = null;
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
      this.gravityWellDraft = null;
      this._gravityWellDrag = null;
      this._gravityWellSnapState = null;
      this._gravityWellGuideState = null;
      this._gravityWellOverlayLayout = null;
      this.selectedGravityWellId = null;
      this.selectedGravityWellIds = null;
      this.selectedParticleIndices = null;
      this._selectionClipboard = null;
      this._selectionUndoStack = null;
      this._selectionMarqueeElement = null;
      this._selectionMarqueeState = null;
      this._objectSelectionDrag = null;
      this._selectionOverlayContext = null;
      this._selectionOverlay = null;
      this._gravityWellOverlayContext = null;
      this._gravityWellOverlay = null;
      this._gravityWellMeasurements = null;
      this._gravityWellRadiusLabel = null;
      this._gravityWellStrengthLabel = null;
      this._gravityWellStrengthLabelTimer = null;
      this._prevX = null;
      this._prevY = null;
      this._neighborHeads = null;
      this._neighborNext = null;
      this._lineDetailLinkCounts = null;
      this._lineDetailParticleTiles = null;
      this._lineDetailCoverage = null;
      this._lineDetailCoverageTouched = null;
      this._lineDetailTileOccupancy = null;
      this._lineDetailTileSegments = null;
      this._lineDetailTileScratch = null;
      this._blackHoleLineTintStrength = null;
      this._blackHoleLineTintR = null;
      this._blackHoleLineTintG = null;
      this._blackHoleLineTintB = null;
      this._blackHoleLineTintActive = false;
      this.performanceMonitor = null;
      this.glRenderer = null;
      this.g = null;
      this.canvas = null;
      this.k = null;
      this.i = null;
      this.options = null;
      this._rebuildOnResize = null;
      this.update = function () {};
      if (window.particleInstance === this) window.particleInstance = null;
    };
  }

  window.ParticleNetworkLifecycle = {
    create: create,
    install: install
  };
})(window);
