// The one-phone game: screens, clock and leaderboard. The round itself is in engine.js.
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  // Swaps a node's contents. replaceChildren does the same but is missing on older phones.
  const fill = (node, children) => { node.textContent = ''; node.append(...children); };
  const view = Engine.createView($('canvas'));
  const { COUNT_STEP } = Engine;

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

  // ---------- round ----------
  let round = null;
  let countdown = 0;
  let ending = 0;
  let shownSecond = 0;

  function newRound() {
    round = Engine.createRound(Rules.buildSchedule(), (kind) => {
      Engine.catchFeedback(kind);
      $('hud-score').textContent = String(round.score);
    });
    ending = 0;
    shownSecond = Rules.ROUND_SECONDS;
    $('hud-score').textContent = '0';
    $('hud-time').textContent = String(Rules.ROUND_SECONDS);
    $('hud-time').classList.remove('low');
    startCountdown();
  }

  function startCountdown() {
    countdown = 3 * COUNT_STEP;
    setState('countdown');
    Sound.tick();
  }

  function stepRound(dt) {
    round.step(dt);
    const left = Engine.secondsLeft(round);
    if (left !== shownSecond) {
      shownSecond = left;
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
    view.snow(dt);
    if (state === 'countdown') {
      const before = Math.ceil(countdown / COUNT_STEP);
      countdown -= dt;
      round.moveSleigh(dt);
      if (countdown <= 0) {
        setState('playing');
        Sound.go();
      } else if (Math.ceil(countdown / COUNT_STEP) !== before) Sound.tick();
    } else if (state === 'playing') {
      stepRound(dt);
    } else if (state === 'ending') {
      // A short beat, so a finger still sliding does not press a button by accident.
      ending += dt;
      if (ending > 1.4) finish();
    }
    if (round && state !== 'paused') round.fadeEffects(dt);
  }

  function draw() {
    let banner = '';
    if (state === 'countdown') banner = String(Math.max(1, Math.ceil(countdown / COUNT_STEP)));
    if (state === 'ending') banner = 'Time’s up!';
    view.draw($('hud').hidden ? null : round, banner);
  }

  // ---------- after the round ----------
  async function finish() {
    setState('over');
    $('final-score').textContent = String(round.score);
    $('final-detail').textContent = [
      `Presents caught: ${round.presents}.`,
      `Coal hit: ${round.coal}.`,
      `Snowflakes: ${round.snowflakes}.`,
    ].map((part) => part.replace(/ /g, '\u00a0')).join(' '); // lines only break between the parts
    const { score } = round;
    if (!(await store.qualifies(score))) {
      showScores(null, `You scored ${score}. ${score > 0 ? 'Not in the top 10 this time.' : 'Catch a present to get on the board.'}`);
      return;
    }
    const names = [...new Set((await store.top()).map((e) => e.name))].slice(0, 6);
    $('name').value = '';
    fill($('name-chips'), names.map((name) => {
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
    fill($('scores-list'), list.map((e, i) => {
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
  const steer = Engine.attachSteering($('canvas'), () => (steering() ? round : null));

  // A call or a switch to another app stops the clock.
  function pause() {
    if (!steering()) return;
    steer.release();
    round.keys.left = round.keys.right = false;
    setState('paused');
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
  setState('menu');
  Engine.run(update, draw);
})();
