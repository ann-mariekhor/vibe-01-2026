// Small synthesised sounds, so there are no audio files to load.
(function (root) {
  'use strict';

  const KEY = 'catch-the-presents.muted.v1';
  let ctx = null;
  let muted = false;
  let bells = null; // the sleigh bell sound, worked out once and reused
  try { muted = localStorage.getItem(KEY) === '1'; } catch { /* storage blocked */ }

  // Phones only allow sound after a tap, so call this from a button press.
  function unlock() {
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    if (!ctx) {
      ctx = new AC();
      const samples = sleighBells(ctx.sampleRate);
      bells = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      bells.getChannelData(0).set(samples);
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }

  // Two quick shakes of a strap of small bells. Each bell is a few high tones that do not
  // form a chord, which is what makes it sound like metal instead of a beep.
  function sleighBells(rate) {
    const out = new Float32Array(Math.round(rate * 0.55));
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const TONES = [1, 1.34, 1.72, 2.19, 2.63];

    for (const [shake, loudness] of [[0, 1], [0.13, 0.75]]) {
      for (let bell = 0; bell < 7; bell++) {
        const start = shake + rnd() * 0.035;
        const pitch = 2300 + rnd() * 1300;
        const ring = 0.05 + rnd() * 0.06;
        TONES.forEach((tone, n) => {
          const step = (2 * Math.PI * pitch * tone) / rate;
          const level = (loudness * (0.6 + rnd() * 0.4)) / (1 + n * 0.35);
          const first = Math.round(start * rate);
          for (let i = first; i < out.length; i++) {
            const t = (i - first) / rate;
            out[i] += level * Math.min(1, t / 0.002) * Math.exp((-t / ring) * (1 + n * 0.25)) * Math.sin(step * (i - first));
          }
        });
      }
    }

    const peak = out.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
    const fade = rate * 0.03; // ends on silence, so there is no click
    return out.map((v, i) => (v / peak) * Math.min(1, (out.length - 1 - i) / fade));
  }

  function jingle() {
    if (muted || !ctx || ctx.state !== 'running') return;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = bells;
    source.playbackRate.value = 0.95 + Math.random() * 0.1; // so catches do not all sound identical
    gain.gain.value = 0.35;
    source.connect(gain).connect(ctx.destination);
    source.start();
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
    sleighBells,
    present: jingle,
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
