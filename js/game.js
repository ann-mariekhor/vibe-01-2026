// Runs the round: input, clock, screens. Rules are in rules.js, storage in scores.js.
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const canvas = $('canvas');
  const ctx = canvas.getContext('2d');
  const W = Rules.FIELD_WIDTH;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  let deviceStorage = null;
  try { deviceStorage = window.localStorage; } catch { /* storage blocked */ }
  const store = Scores.createLocalStore(deviceStorage);

  // ---------- screens ----------
  const PANELS = { menu: 'panel-menu', paused: 'panel-paused', over: 'panel-over', scores: 'panel-scores' };
  // menu, scores, over: panels. countdown, playing, paused, ending: a round is under way.
  let state = 'menu';

  function setState(next) {
    state = next;
    for (const [name, id] of Object.entries(PANELS)) $(id).hidden = name !== next;
    $('hud').hidden = !['countdown', 'playing', 'paused', 'ending'].includes(next);
  }

  // ---------- size ----------
  let scale = 1;
  let H = 800;
  let backdrop = null;

  function resize() {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(box.width * dpr);
    canvas.height = Math.round(box.height * dpr);
    scale = canvas.width / W;
    H = canvas.height / scale;
    backdrop = document.createElement('canvas');
    backdrop.width = canvas.width;
    backdrop.height = canvas.height;
    const b = backdrop.getContext('2d');
    b.scale(scale, scale);
    Art.background(b, W, H);
  }

  // ---------- round ----------
  let round = null;
  const sleigh = { x: W / 2, target: W / 2, tilt: 0 };
  const keys = { left: false, right: false };

  function newRound() {
    round = {
      queue: Rules.buildSchedule(),
      next: 0,
      falling: [],
      popups: [],
      time: 0,
      score: 0,
      presents: 0,
      coal: 0,
      snowflakes: 0,
      countdown: 0,
      shake: 0,
      flash: 0,
      ending: 0,
      shownSecond: Rules.ROUND_SECONDS,
    };
    sleigh.x = sleigh.target = W / 2;
    $('hud-score').textContent = '0';
    $('hud-time').textContent = String(Rules.ROUND_SECONDS);
    $('hud-time').classList.remove('low');
    startCountdown();
  }

  const FLASH_SECONDS = 0.35;
  const COUNT_STEP = 0.7;
  function startCountdown() {
    round.countdown = 3 * COUNT_STEP;
    setState('countdown');
    Sound.tick();
  }

  function catchItem(item, x) {
    const before = round.score;
    round.score = Rules.applyCatch(round.score, item.kind);
    if (item.kind === 'coal') {
      round.coal++;
      round.shake = 0.3;
      round.flash = FLASH_SECONDS;
      Sound.coal();
      if (navigator.vibrate) navigator.vibrate(80); // Android only; iPhones ignore it
    } else {
      if (item.kind === 'snowflake') round.snowflakes++;
      else round.presents++;
      Sound.present();
    }
    const change = round.score - before;
    round.popups.push({
      x,
      y: H * Rules.SLEIGH_Y - 50,
      age: 0,
      kind: item.kind,
      text: item.kind === 'coal' ? (change ? `−${-change}` : 'Coal!') : `+${change}`,
    });
    $('hud-score').textContent = String(round.score);
  }

  function moveSleigh(dt) {
    if (keys.left !== keys.right) sleigh.target += (keys.right ? 1 : -1) * 620 * dt;
    sleigh.target = Math.min(W - 20, Math.max(20, sleigh.target));
    const old = sleigh.x;
    sleigh.x += (sleigh.target - sleigh.x) * (1 - Math.exp(-28 * dt));
    const lean = Math.max(-0.2, Math.min(0.2, ((sleigh.x - old) / dt) * 0.0003));
    sleigh.tilt += (lean - sleigh.tilt) * (1 - Math.exp(-12 * dt));
  }

  function stepRound(dt) {
    round.time += dt;
    while (round.next < round.queue.length && round.queue[round.next].t <= round.time) {
      const plan = round.queue[round.next];
      round.falling.push({ ...plan, colour: round.next, spin: round.next % 2 ? 1 : -1 });
      round.next++;
    }
    round.falling = round.falling.filter((item) => {
      const crossed = (round.time - item.t) / item.fall;
      const landed = crossed >= Rules.SLEIGH_Y && crossed <= Rules.SLEIGH_Y + 0.045;
      const x = Rules.xAt(item, crossed);
      if (landed && Rules.isCaught(item.kind, x - sleigh.x)) {
        catchItem(item, x);
        return false;
      }
      return crossed < 1.1;
    });

    const left = Math.max(0, Math.ceil(Rules.ROUND_SECONDS - round.time));
    if (left !== round.shownSecond) {
      round.shownSecond = left;
      $('hud-time').textContent = String(left);
      $('hud-time').classList.toggle('low', left <= 10);
      if (left <= 10 && left > 0) Sound.tick();
    }
    if (round.time >= Rules.ROUND_SECONDS) {
      setState('ending');
      Sound.end();
    }
  }

  function update(dt) {
    snow(dt);
    if (state === 'countdown') {
      const before = Math.ceil(round.countdown / COUNT_STEP);
      round.countdown -= dt;
      const after = Math.ceil(round.countdown / COUNT_STEP);
      moveSleigh(dt);
      if (round.countdown <= 0) {
        setState('playing');
        Sound.go();
      } else if (after !== before) Sound.tick();
    } else if (state === 'playing') {
      moveSleigh(dt);
      stepRound(dt);
    } else if (state === 'ending') {
      // A short beat, so a finger still sliding does not press a button by accident.
      round.ending += dt;
      if (round.ending > 1.4) finish();
    }
    if (round && state !== 'paused') {
      round.shake = Math.max(0, round.shake - dt);
      round.flash = Math.max(0, round.flash - dt);
      for (const p of round.popups) p.age += dt;
      round.popups = round.popups.filter((p) => p.age < 0.8);
    }
  }

  // ---------- drawing ----------
  const flakes = Array.from({ length: 34 }, () => ({
    x: Math.random() * W, y: Math.random(), r: 1 + Math.random() * 1.8, v: 0.03 + Math.random() * 0.05,
  }));
  function snow(dt) {
    if (calm.matches) return;
    for (const f of flakes) {
      f.y += f.v * dt;
      if (f.y > 1.02) { f.y = -0.02; f.x = Math.random() * W; }
    }
  }

  function bigText(text, size) {
    ctx.font = `800 ${size}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size / 7;
    ctx.strokeStyle = '#1d2b45';
    ctx.fillStyle = '#fffaf3';
    ctx.strokeText(text, W / 2, H * 0.42);
    ctx.fillText(text, W / 2, H * 0.42);
  }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (backdrop) ctx.drawImage(backdrop, 0, 0);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.globalAlpha = 0.8;
    for (const f of flakes) Art.circle(ctx, f.x, f.y * H, f.r, '#fffaf3');
    ctx.globalAlpha = 1;

    const inRound = !$('hud').hidden;
    if (!inRound || !round) return;

    // Snowflakes go behind, so their glow never hides a piece of coal passing them.
    const backToFront = [...round.falling].sort((a, b) => (b.kind === 'snowflake') - (a.kind === 'snowflake'));
    for (const item of backToFront) {
      const crossed = (round.time - item.t) / item.fall;
      ctx.save();
      ctx.translate(Rules.xAt(item, crossed), crossed * H - 20);
      ctx.rotate(item.spin * Math.sin(crossed * 7) * 0.22);
      // Only snowflakes use the time, to sparkle. They hold still for reduced motion.
      Art[item.kind](ctx, item.colour, calm.matches ? 0 : round.time);
      ctx.restore();
    }

    ctx.save();
    const wobble = round.shake && !calm.matches ? Math.sin(round.shake * 70) * 7 * (round.shake / 0.3) : 0;
    ctx.translate(sleigh.x + wobble, H * Rules.SLEIGH_Y);
    ctx.rotate(sleigh.tilt);
    Art.sleigh(ctx);
    ctx.restore();

    // One red flash per coal, fading out. Softer for players who ask for reduced motion.
    if (round.flash) {
      ctx.globalAlpha = (calm.matches ? 0.3 : 0.6) * (round.flash / FLASH_SECONDS);
      ctx.fillStyle = '#e0121f';
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }

    ctx.textAlign = 'center';
    ctx.font = '800 26px ui-rounded, "SF Pro Rounded", system-ui, sans-serif';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 5;
    for (const p of round.popups) {
      ctx.globalAlpha = Math.min(1, (0.8 - p.age) * 4);
      const x = Math.min(W - 34, Math.max(34, p.x));
      const y = p.y - p.age * 60;
      const [edge, fill] = {
        present: ['#1d2b45', '#ffe08a'], coal: ['#fffaf3', '#94202c'], snowflake: ['#1f5fa8', '#eafaff'],
      }[p.kind];
      ctx.strokeStyle = edge;
      ctx.fillStyle = fill;
      ctx.strokeText(p.text, x, y);
      ctx.fillText(p.text, x, y);
    }
    ctx.globalAlpha = 1;

    if (state === 'countdown') bigText(String(Math.max(1, Math.ceil(round.countdown / COUNT_STEP))), 120);
    if (state === 'ending') bigText('Time’s up!', 58);
  }

  // ---------- after the round ----------
  async function finish() {
    setState('over');
    $('final-score').textContent = String(round.score);
    $('final-detail').textContent = [
      `Presents caught: ${round.presents}.`,
      `Coal hit: ${round.coal}.`,
      `Snowflakes: ${round.snowflakes}.`,
    ].map((part) => part.replaceAll(' ', '\u00a0')).join(' '); // lines only break between the parts
    const { score } = round;
    if (!(await store.qualifies(score))) {
      showScores(null, `You scored ${score}. ${score > 0 ? 'Not in the top 10 this time.' : 'Catch a present to get on the board.'}`);
      return;
    }
    const names = [...new Set((await store.top()).map((e) => e.name))].slice(0, 6);
    $('name').value = '';
    $('name-chips').replaceChildren(...names.map((name) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = name;
      b.addEventListener('click', () => { $('name').value = name; });
      return b;
    }));
  }

  async function showScores(mine, note) {
    const list = await store.top();
    const lines = [note || (list.length ? '' : 'No scores yet. Be the first.')];
    if (!(await store.isPersistent())) lines.push('This browser blocks saving, so scores go when you close the page.');
    $('scores-note').textContent = lines.filter(Boolean).join(' ');
    $('scores-note').hidden = !$('scores-note').textContent;
    $('scores-list').replaceChildren(...list.map((e, i) => {
      const li = document.createElement('li');
      if (mine && e.at === mine.at && e.name === mine.name) li.className = 'mine';
      for (const [cls, text] of [['rank', i + 1], ['who', e.name], ['pts', e.score]]) {
        const span = document.createElement('span');
        span.className = cls;
        span.textContent = String(text); // textContent, never innerHTML: names are typed by players
        li.append(span);
      }
      return li;
    }));
    $('clear-scores').hidden = !list.length;
    $('play-again').textContent = round ? 'Play again' : 'Play';
    setState('scores');
  }

  let saving = false;
  $('name-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = Scores.cleanName($('name').value);
    if (!name) { $('name').value = ''; $('name').reportValidity(); return; }
    if (saving) return; // a double tap must not save twice
    saving = true;
    try {
      $('name').blur();
      showScores(await store.add({ name, score: round.score }), `${name} scored ${round.score}.`);
    } finally { saving = false; }
  });

  // ---------- buttons ----------
  function play() { Sound.unlock(); newRound(); }
  $('play').addEventListener('click', play);
  $('play-again').addEventListener('click', play);
  $('show-scores').addEventListener('click', () => showScores(null));
  $('skip').addEventListener('click', () => showScores(null, `You scored ${round.score}.`));
  $('resume').addEventListener('click', () => { Sound.unlock(); startCountdown(); });
  $('clear-scores').addEventListener('click', async () => {
    if (!window.confirm('Delete every score on this device?')) return;
    await store.clear();
    showScores(null);
  });

  function showMute() {
    $('mute').textContent = Sound.isMuted() ? 'Sound: off' : 'Sound: on';
  }
  $('mute').addEventListener('click', () => { Sound.unlock(); Sound.toggle(); showMute(); });
  showMute();

  // ---------- steering ----------
  const steering = () => state === 'countdown' || state === 'playing';
  let finger = null; // only the first finger steers, so a resting thumb does not make it jump
  function steer(e) {
    const box = canvas.getBoundingClientRect();
    sleigh.target = ((e.clientX - box.left) / box.width) * W;
  }
  document.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button') || finger !== null) return;
    finger = e.pointerId;
    if (steering()) steer(e);
  });
  document.addEventListener('pointermove', (e) => {
    if (steering() && (e.pointerId === finger || (e.pointerType === 'mouse' && finger === null))) steer(e);
  });
  for (const type of ['pointerup', 'pointercancel']) {
    document.addEventListener(type, (e) => { if (e.pointerId === finger) finger = null; });
  }
  // Stops iPhone Safari treating a slide from the screen edge as "go back".
  canvas.addEventListener('touchstart', (e) => { if (steering()) e.preventDefault(); }, { passive: false });
  document.addEventListener('contextmenu', (e) => { if (steering()) e.preventDefault(); });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') keys.left = true;
    if (e.key === 'ArrowRight') keys.right = true;
  });
  document.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowLeft') keys.left = false;
    if (e.key === 'ArrowRight') keys.right = false;
  });

  // A call or a switch to another app stops the clock.
  function pause() {
    finger = null;
    keys.left = keys.right = false;
    if (steering()) setState('paused');
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('pagehide', pause);

  // ---------- start ----------
  for (const icon of document.querySelectorAll('.key-icon')) {
    const c = icon.getContext('2d');
    c.translate(48, 50);
    c.scale(1.75, 1.75);
    Art[icon.dataset.kind](c);
  }

  let last = performance.now();
  function frame(now) {
    // Small fixed-size steps keep the clock honest and collisions reliable on slow phones.
    let dt = Math.min(0.25, Math.max(0, (now - last) / 1000));
    last = now;
    while (dt > 0) {
      const step = Math.min(dt, 1 / 60);
      update(step);
      dt -= step;
    }
    draw();
    requestAnimationFrame(frame);
  }
  new ResizeObserver(resize).observe(canvas);
  resize();
  setState('menu');
  requestAnimationFrame(frame);
})();
