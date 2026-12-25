// Only create a context in response to an explicit user gesture. The simulation
// supplies one peak impact per frame, including when it runs several physics ticks.
export function setCollisionSound(pn, enabled, onFailure) {
  if (!enabled || !pn.options.particleCollision) {
    if (pn._collisionAudio) pn._collisionAudio.close();
    pn._collisionAudio = null;
    return false;
  }
  if (pn._collisionAudio) return true;
  let context;
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    context = new Audio();
    let nextNote = 0;
    const audio = {
      peak: 0,
      play() {
        const speed = this.peak;
        this.peak = 0;
        const now = context.currentTime;
        if (speed < 0.04 || now < nextNote || document.hidden || context.state !== 'running') return;
        // One quiet, short note at most every 90 ms. Harder impacts sound brighter.
        nextNote = now + 0.09;
        const strength = Math.min(speed / 3, 1);
        const tone = context.createOscillator();
        const envelope = context.createGain();
        tone.frequency.value = 330 + strength * 440;
        envelope.gain.setValueAtTime(0, now);
        envelope.gain.linearRampToValueAtTime(0.018 + strength * 0.045, now + 0.003);
        envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.072);
        tone.connect(envelope).connect(context.destination);
        tone.start(now);
        tone.stop(now + 0.075);
      },
      close() {
        if (context.state !== 'closed') context.close().catch(() => {});
      }
    };
    pn._collisionAudio = audio;
    context.resume().catch(() => {
      if (pn._collisionAudio !== audio) return;
      setCollisionSound(pn, false);
      onFailure();
    });
    return true;
  } catch {
    if (context) context.close().catch(() => {});
    pn._collisionAudio = null;
    onFailure();
    return false;
  }
}
