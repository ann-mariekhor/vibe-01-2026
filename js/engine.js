// One round of the game and how it is drawn. Used by the one-phone game, by phones in a live
// match, and by the host's laptop, which redraws both players from the little their phones send.
(function (root) {
  'use strict';

  const W = Rules.FIELD_WIDTH;
  const FLASH_SECONDS = 0.35;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  const newState = (type) => ({
    type,           // normal or golden
    seconds: Rules.ROUNDS[type].seconds,
    time: 0,
    score: 0,
    presents: 0,
    golden: 0,
    coal: 0,
    snowflakes: 0,
    caught: [],     // positions in the schedule of everything caught
    falling: [],
    popups: [],
    shake: 0,
    flash: 0,
    sleigh: { x: W / 2, target: W / 2, tilt: 0 },
  });

  const falling = (plan, index) => ({ ...plan, index, spin: index % 2 ? 1 : -1 });
  const crossedAt = (item, time) => (time - item.t) / item.fall;
  const secondsLeft = (round) => Math.max(0, Math.ceil(round.seconds - Math.max(0, round.time)));

  // Adds one catch to the score, with its popup and flash.
  function count(round, item, x) {
    const before = round.score;
    round.score = Rules.applyCatch(before, item.kind);
    round.caught.push(item.index);
    round[{ present: 'presents', coal: 'coal', snowflake: 'snowflakes', golden: 'golden' }[item.kind]]++;
    const change = round.score - before;
    let text = `+${change}`;
    if (item.kind === 'coal') {
      round.shake = 0.3;
      round.flash = FLASH_SECONDS;
      text = change ? `−${-change}` : 'Coal!';
    }
    round.popups.push({ x, age: 0, kind: item.kind, text });
  }

  function lean(sleigh, oldX, dt) {
    const wanted = Math.max(-0.2, Math.min(0.2, ((sleigh.x - oldX) / dt) * 0.0003));
    sleigh.tilt += (wanted - sleigh.tilt) * (1 - Math.exp(-12 * dt));
  }

  function fadeEffects(round, dt) {
    round.shake = Math.max(0, round.shake - dt);
    round.flash = Math.max(0, round.flash - dt);
    for (const p of round.popups) p.age += dt;
    round.popups = round.popups.filter((p) => p.age < 0.8);
  }

  // ---------- a round being played on this device ----------
  function createRound(schedule, onCatch = () => {}, type = 'normal') {
    const round = newState(type);
    let next = 0;
    round.keys = { left: false, right: false };

    function drop() {
      while (next < schedule.length && schedule[next].t <= round.time) {
        round.falling.push(falling(schedule[next], next));
        next++;
      }
    }

    round.moveSleigh = (dt) => {
      const { sleigh, keys } = round;
      if (keys.left !== keys.right) sleigh.target += (keys.right ? 1 : -1) * 620 * dt;
      sleigh.target = Math.min(W - 20, Math.max(20, sleigh.target));
      const old = sleigh.x;
      sleigh.x += (sleigh.target - sleigh.x) * (1 - Math.exp(-28 * dt));
      lean(sleigh, old, dt);
    };

    round.step = (dt) => {
      round.moveSleigh(dt);
      round.time += dt;
      drop();
      round.falling = round.falling.filter((item) => {
        const crossed = crossedAt(item, round.time);
        const landed = crossed >= Rules.SLEIGH_Y && crossed <= Rules.SLEIGH_Y + 0.045;
        const x = Rules.xAt(item, crossed);
        if (landed && Rules.isCaught(item.kind, x - round.sleigh.x)) {
          count(round, item, x);
          onCatch(item.kind);
          return false;
        }
        return crossed < 1.1;
      });
    };

    // Jumps ahead without catching anything, for a phone that was away during a live match.
    round.skipTo = (time) => {
      round.time = time;
      drop();
      round.falling = round.falling.filter((item) => crossedAt(item, time) < Rules.SLEIGH_Y);
    };

    // Carries on a live match after the page was reloaded.
    round.restore = (caught) => {
      for (const index of caught) if (schedule[index]) count(round, falling(schedule[index], index), 0);
      round.popups = [];
      round.shake = round.flash = 0;
    };

    round.fadeEffects = (dt) => fadeEffects(round, dt);
    return round;
  }

  // ---------- another player's round, redrawn from what their phone sends ----------
  function createReplay(schedule, type = 'normal') {
    const round = newState(type);
    let path = [];          // where the sleigh was: { t, x }
    let caught = new Set();
    let done = new Set();   // catches already shown

    round.receive = ({ t, x, caught: list }) => {
      if (!path.length || t > path[path.length - 1].t) path.push({ t, x });
      caught = new Set(list);
    };

    // realTime keeps popups fading after the clock has stopped.
    round.showAt = (time, realTime) => {
      const jumped = time - round.time > 1; // the host page was reloaded or hidden
      const dt = Math.min(0.25, Math.max(0.001, time - round.time));
      round.time = time;

      while (path.length > 2 && path[1].t <= time) path.shift();
      const [a, b] = path;
      const old = round.sleigh.x;
      if (a && b && b.t > a.t) round.sleigh.x = a.x + (b.x - a.x) * Math.min(1, Math.max(0, (time - a.t) / (b.t - a.t)));
      else if (a) round.sleigh.x = a.x;
      lean(round.sleigh, old, dt);

      round.falling = [];
      schedule.forEach((plan, index) => {
        const crossed = crossedAt(plan, time);
        if (crossed < 0) return;
        if (caught.has(index) && crossed >= Rules.SLEIGH_Y + 0.01) {
          if (!done.has(index)) {
            done.add(index);
            count(round, { ...plan, index }, Rules.xAt(plan, crossed));
          }
        } else if (crossed < 1.1) round.falling.push(falling(plan, index));
      });
      if (jumped) { round.popups = []; round.shake = round.flash = 0; }
      fadeEffects(round, realTime);
    };
    return round;
  }

  // ---------- drawing ----------
  function createView(canvas) {
    const ctx = canvas.getContext('2d');
    let scale = 1;
    let H = 800;
    let backdrop = null;
    let golden = false; // the tiebreaker has its own sky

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
      Art.background(b, W, H, golden);
    }
    new ResizeObserver(resize).observe(canvas);
    resize();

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

    function bigText(text) {
      const size = text.length > 2 ? 58 : 120;
      ctx.font = `800 ${size}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.lineWidth = size / 7;
      ctx.strokeStyle = '#1d2b45';
      ctx.fillStyle = '#fffaf3';
      ctx.strokeText(text, W / 2, H * 0.42);
      ctx.fillText(text, W / 2, H * 0.42);
    }

    // Pass no round to draw only the winter scene.
    function draw(round, bannerText) {
      const wanted = Boolean(round) && round.type === 'golden';
      if (wanted !== golden) { golden = wanted; resize(); }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (backdrop) ctx.drawImage(backdrop, 0, 0);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.globalAlpha = 0.8;
      for (const f of flakes) Art.circle(ctx, f.x, f.y * H, f.r, '#fffaf3');
      ctx.globalAlpha = 1;
      if (!round) return;

      // Glowing items go behind, so their glow never hides a piece of coal passing them.
      const glows = (item) => item.kind === 'snowflake' || item.kind === 'golden';
      const backToFront = [...round.falling].sort((a, b) => glows(b) - glows(a));
      for (const item of backToFront) {
        const crossed = crossedAt(item, round.time);
        ctx.save();
        ctx.translate(Rules.xAt(item, crossed), crossed * H - 20);
        ctx.rotate(item.spin * Math.sin(crossed * 7) * 0.22);
        // The orange present looks too much like a golden one, so it sits the Golden Round out.
        const colour = golden && item.index % 4 === 2 ? 0 : item.index;
        // Only glowing items use the time, to sparkle. They hold still for reduced motion.
        Art[item.kind](ctx, colour, calm.matches ? 0 : round.time);
        ctx.restore();
      }

      ctx.save();
      const wobble = round.shake && !calm.matches ? Math.sin(round.shake * 70) * 7 * (round.shake / 0.3) : 0;
      ctx.translate(round.sleigh.x + wobble, H * Rules.SLEIGH_Y);
      ctx.rotate(round.sleigh.tilt);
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
        const y = H * Rules.SLEIGH_Y - 50 - p.age * 60;
        const [edge, fill] = {
          present: ['#1d2b45', '#ffe08a'], coal: ['#fffaf3', '#94202c'], snowflake: ['#1f5fa8', '#eafaff'], golden: ['#6b4100', '#ffd23f'],
        }[p.kind];
        ctx.strokeStyle = edge;
        ctx.fillStyle = fill;
        ctx.strokeText(p.text, x, y);
        ctx.fillText(p.text, x, y);
      }
      ctx.globalAlpha = 1;

      if (bannerText) bigText(bannerText);
    }

    return { draw, snow };
  }

  // ---------- steering ----------
  // getRound returns the round to steer, or null when the finger should do nothing.
  function attachSteering(canvas, getRound) {
    let finger = null; // only the first finger steers, so a resting thumb does not make it jump
    function steer(e) {
      const box = canvas.getBoundingClientRect();
      getRound().sleigh.target = ((e.clientX - box.left) / box.width) * W;
    }
    document.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button') || finger !== null) return;
      finger = e.pointerId;
      if (getRound()) steer(e);
    });
    document.addEventListener('pointermove', (e) => {
      if (getRound() && (e.pointerId === finger || (e.pointerType === 'mouse' && finger === null))) steer(e);
    });
    for (const type of ['pointerup', 'pointercancel']) {
      document.addEventListener(type, (e) => { if (e.pointerId === finger) finger = null; });
    }
    // Stops iPhone Safari treating a slide from the screen edge as "go back".
    canvas.addEventListener('touchstart', (e) => { if (getRound()) e.preventDefault(); }, { passive: false });
    document.addEventListener('contextmenu', (e) => { if (getRound()) e.preventDefault(); });

    const key = (down) => (e) => {
      const side = { ArrowLeft: 'left', ArrowRight: 'right' }[e.key];
      if (side && getRound()) getRound().keys[side] = down;
    };
    document.addEventListener('keydown', key(true));
    document.addEventListener('keyup', key(false));

    return { release() { finger = null; } };
  }

  // Calls update with small fixed steps, which keeps the clock honest and collisions reliable
  // on slow phones, then draws once.
  function run(update, draw) {
    let last = performance.now();
    function frame(now) {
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
    requestAnimationFrame(frame);
  }

  // The sound and buzz for a catch on the phone being played.
  function catchFeedback(kind) {
    if (kind === 'coal') {
      Sound.coal();
      if (navigator.vibrate) navigator.vibrate(80); // Android only; iPhones ignore it
    } else Sound.present();
  }

  const COUNT_STEP = 0.7; // seconds each of 3, 2, 1 is shown

  root.Engine = {
    createRound, createReplay, createView, attachSteering, run, catchFeedback, secondsLeft, COUNT_STEP,
  };
})(this);
