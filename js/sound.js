// Small synthesised sounds, so there are no audio files to load.
(function (root) {
  'use strict';

  const KEY = 'catch-the-presents.muted.v1';
  let ctx = null;
  let muted = false;
  try { muted = localStorage.getItem(KEY) === '1'; } catch { /* storage blocked */ }

  // Phones only allow sound after a tap, so call this from a button press.
  function unlock() {
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    if (!ctx) ctx = new AC();
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }

  function note(freq, delay, length, type = 'triangle', volume = 0.16) {
    if (muted || !ctx || ctx.state !== 'running') return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + length);
  }

  root.Sound = {
    unlock,
    present() { note(784, 0, 0.12); note(1175, 0.07, 0.16); },
    coal() { note(130, 0, 0.25, 'sawtooth', 0.12); note(87, 0.08, 0.3, 'sawtooth', 0.12); },
    tick() { note(520, 0, 0.07, 'square', 0.05); },
    go() { note(784, 0, 0.3); },
    end() { [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.12, 0.3)); },
    isMuted: () => muted,
    toggle() {
      muted = !muted;
      try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch { /* storage blocked */ }
      return muted;
    },
  };
})(this);
