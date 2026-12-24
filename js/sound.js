// Small synthesised sounds, so there are no audio files to load.
(function (root) {
  'use strict';

  const KEY = 'catch-the-presents.muted.v1';
  let ctx = null;
  let muted = false;
  const buffers = {}; // the ding and the whoosh, worked out once and reused
  try { muted = localStorage.getItem(KEY) === '1'; } catch { /* storage blocked */ }

  // Phones only allow sound after a tap, so call this from a button press.
  function unlock() {
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    if (!ctx) {
      ctx = new AC();
      for (const [name, make] of Object.entries({ ding, whoosh })) {
        const samples = make(ctx.sampleRate);
        buffers[name] = ctx.createBuffer(1, samples.length, ctx.sampleRate);
        buffers[name].getChannelData(0).set(samples);
      }
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }

  // Loudest point becomes 1, and the end fades to silence so there is no click.
  function finish(out, rate) {
    const peak = out.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
    const fade = rate * 0.03;
    return out.map((v, i) => (v / peak) * Math.min(1, (out.length - 1 - i) / fade));
  }

  // One strike of a small bell: a clear main tone, plus quieter high tones that die away
  // quickly and give the bright "d" at the start.
  function ding(rate) {
    const TONES = [
      { pitch: 1760, level: 1, ring: 0.17 },
      { pitch: 3520, level: 0.28, ring: 0.09 },
      { pitch: 5280, level: 0.14, ring: 0.04 },
    ];
    const out = new Float32Array(Math.round(rate * 0.7));
    for (let i = 0; i < out.length; i++) {
      const t = i / rate;
      for (const { pitch, level, ring } of TONES) {
        out[i] += level * Math.min(1, t / 0.002) * Math.exp(-t / ring) * Math.sin(2 * Math.PI * pitch * t);
      }
    }
    return finish(out, rate);
  }

  // Rushing air that drops in pitch, with a low falling tone under it for weight. The air
  // matters: phone speakers barely play very low tones, so a low tone alone would be lost.
  function whoosh(rate) {
    const out = new Float32Array(Math.round(rate * 0.55));
    let seed = 11;
    const noise = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647) * 2 - 1; };
    let low = 0;
    let band = 0;
    let phase = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / rate;
      const swell = Math.min(1, t / 0.07) * Math.exp(-Math.max(0, t - 0.07) / 0.14);
      // Filter that removes the hiss above one pitch, sliding from 750 down to 170.
      const f = 2 * Math.sin((Math.PI * (170 + 580 * Math.exp(-t / 0.16))) / rate);
      low += f * band;
      band += f * (noise() - low - 0.7 * band);
      phase += (2 * Math.PI * (65 + 95 * Math.exp(-t / 0.12))) / rate;
      out[i] = swell * (low + 0.12 * Math.sin(phase));
    }
    return finish(out, rate);
  }

  function play(name, volume) {
    if (muted || !ctx || ctx.state !== 'running') return;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffers[name];
    gain.gain.value = volume;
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
    ding,
    whoosh,
    present() { play('ding', 0.3); },
    coal() { play('whoosh', 0.7); },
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
