// A player's phone in a live match: join a room, wait, get ready, play.
(async function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const view = Engine.createView($('canvas'));
  const SEND_EVERY = 0.08; // seconds between updates to the host's screen

  // ---------- screens ----------
  let screen = 'message'; // message, join, lobby, switch, scores or play
  function show(next) {
    screen = next;
    if (next !== 'scores') Scoreboard.close();
    for (const name of ['message', 'join', 'lobby', 'switch', 'scores']) $(`panel-${name}`).hidden = name !== next;
    $('hud').hidden = next !== 'play';
  }
  function message(title, text) {
    $('message-title').textContent = title;
    $('message-text').textContent = text;
    show('message');
  }

  function showMute() { $('mute').textContent = Sound.isMuted() ? 'Sound: off' : 'Sound: on'; }
  $('mute').addEventListener('click', () => { Sound.unlock(); Sound.toggle(); showMute(); });
  showMute();

  // ---------- playing ----------
  let play = null; // the round under way: { match, round, ref, unsent, second, count, finished }

  function startRound(match, saved) {
    const type = Live.typeOf(match);
    const round = Engine.createRound(Rules.buildSchedule(Rules.seeded(match.seed), type), (kind) => {
      Engine.catchFeedback(kind);
      $('hud-score').textContent = String(round.score);
    }, type);
    round.time = (Live.now() - match.startAt) / 1000;
    if (saved) round.restore(Live.unpackCaught(saved.c));
    if (round.time > 0) round.skipTo(round.time);
    play = { match, round, ref: room.child(`live/${match.id}/${uid}`), unsent: 0, second: null, count: null, finished: false };
    $('hud-score').textContent = String(round.score);
    $('hud-time').textContent = String(Engine.secondsLeft(round));
    $('hud-time').classList.remove('low');
    show('play');
  }

  function send(done) {
    const { round, ref } = play;
    const update = {
      t: Math.round(round.time * 1000) / 1000, x: Math.round(round.sleigh.x), s: round.score, c: Live.packCaught(round.caught),
    };
    if (done) update.done = true;
    ref.set(update).catch(() => {}); // refused only if the host has stopped the match
  }

  function tick(dt) {
    const { round, match } = play;
    // The clock follows the server, so both players and the big screen stay together.
    const target = Math.min(round.seconds, (Live.now() - match.startAt) / 1000);
    if (round.time < 0) {
      round.time = Math.min(target, 0);
      round.moveSleigh(dt);
      const count = Math.ceil(-round.time / Engine.COUNT_STEP);
      if (count !== play.count) {
        if (count === 0) Sound.go();
        else if (count <= 3) Sound.tick();
        play.count = count;
      }
    } else if (target - round.time > 0.6) {
      round.skipTo(target); // the phone was locked or in another app; those items are missed
    } else {
      while (round.time < target) round.step(Math.min(1 / 60, target - round.time));
    }
    round.fadeEffects(dt);

    const left = Engine.secondsLeft(round);
    if (left !== play.second) {
      if (play.second !== null && left <= 10 && left > 0) Sound.tick();
      play.second = left;
      $('hud-time').textContent = String(left);
      $('hud-time').classList.toggle('low', left <= 10);
    }

    play.unsent += dt;
    if (round.time >= round.seconds) {
      play.finished = true;
      play.endedAt = Live.now();
      send(true);
      Sound.end();
    } else if (play.unsent >= SEND_EVERY && round.time > 0) {
      play.unsent = 0;
      send(false);
    }
  }

  function banner() {
    if (play.finished) return 'Time’s up!';
    if (play.round.time >= 0) return '';
    const count = Math.ceil(-play.round.time / Engine.COUNT_STEP);
    return count > 3 ? (play.round.type === 'golden' ? 'Golden!' : 'Get ready') : String(Math.max(1, count));
  }

  let sinceFrame = 0;
  Engine.run((dt) => { view.snow(dt); sinceFrame += dt; }, () => {
    if (play && !play.finished) tick(Math.max(sinceFrame, 0.001));
    else if (play) {
      play.round.fadeEffects(sinceFrame);
      if (Live.now() - play.endedAt > 1800) { play = null; showLobby(); }
    }
    sinceFrame = 0;
    view.draw(play && play.round, play ? banner() : '');
  });
  Engine.attachSteering($('canvas'), () => (play && !play.finished ? play.round : null));

  // ---------- people sharing this phone ----------
  // Remembered on the phone: who has joined from it in this room, and who is playing now.
  const PEOPLE_KEY = 'catch-the-presents.people';
  const asked = Live.cleanCode(new URLSearchParams(location.search).get('room'));
  let phone = { code: asked, current: '', people: [] }; // people: { id, name }
  try {
    const saved = JSON.parse(localStorage.getItem(PEOPLE_KEY));
    if (saved && saved.code === asked && Array.isArray(saved.people)) phone = saved;
  } catch { /* storage blocked or damaged: start with one person */ }
  function savePhone() {
    try { localStorage.setItem(PEOPLE_KEY, JSON.stringify(phone)); return true; } catch { return false; }
  }
  // A random number this phone makes up once, so the host can see who shares a phone.
  function phoneId() {
    const key = 'catch-the-presents.phone';
    try {
      if (!localStorage.getItem(key)) {
        localStorage.setItem(key, Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => n.toString(16).padStart(2, '0')).join(''));
      }
      return localStorage.getItem(key);
    } catch { return null; }
  }
  // Starting the page again as someone else is the simplest way to change every listener.
  function playAs(id) {
    phone.current = id;
    if (savePhone()) location.reload();
    else message('This browser cannot switch players', 'Open the link in another browser, or use another phone.');
  }
  function rememberPerson(code, name) {
    if (phone.code !== code) phone = { code, current: phone.current, people: [] };
    phone.people = [...phone.people.filter((p) => p.id !== phone.current), { id: phone.current, name }];
    savePhone();
    const url = new URL(location.href); // so a reload finds the room even if the code was typed
    url.searchParams.set('room', code);
    history.replaceState(null, '', url);
  }

  // Pass `carryOn` when somebody scans the code on a phone that has already joined. Then the last
  // player is offered too, and choosing them carries on without starting the page again.
  function choosePerson(carryOn) {
    $('people').textContent = '';
    for (const person of phone.people.filter((p) => carryOn || p.id !== phone.current)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = carryOn ? `I’m ${person.name}` : person.name;
      b.addEventListener('click', () => (person.id === phone.current ? carryOn() : playAs(person.id)));
      $('people').append(b);
    }
    $('switch-text').textContent = carryOn ? 'This phone has already joined. Are you the same player, or someone new?'
      : 'If you’re sharing devices, make sure you confirm who you’re playing as before the game starts.';
    $('switch-back').hidden = Boolean(carryOn);
    show('switch');
  }
  $('switch').addEventListener('click', () => choosePerson());
  $('join-switch').addEventListener('click', () => choosePerson());
  $('new-person').addEventListener('click', () => playAs(`person-${Date.now()}`));
  $('switch-back').addEventListener('click', () => { show(known.me ? 'lobby' : 'join'); showLobby(); });

  // ---------- connecting ----------
  let db;
  let uid;
  let room = null;
  try {
    ({ db, uid } = await Live.connect(phone.current));
  } catch (e) {
    if (e.message === 'not-set-up') message('Not ready yet', 'The live game has not been set up. Ask the host.');
    else message('Could not connect', 'Check your internet connection, then reload this page.');
    return;
  }

  $('code').value = asked;
  $('code-row').hidden = asked.length === 4;
  $('join-switch').hidden = !phone.people.some((p) => p.id !== phone.current);

  // ---------- joining ----------
  // Everything this phone knows about the room, kept up to date by the listeners below.
  const known = { me: null, team: null, teams: {}, match: null, result: null, offline: false };
  let watching = false;

  function joinError(text) {
    $('join-error').textContent = text;
    $('join-error').hidden = !text;
  }

  async function openRoom(code) {
    const ref = db.ref(`rooms/${code}`);
    const [host, version] = await Promise.all([ref.child('host').get(), ref.child('version').get()]);
    if (!host.exists()) return 'missing';
    if (version.val() !== Live.VERSION) return 'old';
    room = ref;
    return 'ok';
  }

  function sendPhoneId() {
    const id = phoneId();
    if (id) room.child(`devices/${uid}`).set(id).catch(() => {}); // only for the host's list, so it never stops the game
  }

  let watchingHost = false;
  function watchHost() {
    if (watchingHost) return;
    watchingHost = true;
    room.child('host').on('value', (s) => {
      if (!s.exists()) {
        play = null;
        message('The game is over', 'The host has closed the room. Thanks for playing!');
        known.closed = true;
      }
    });
  }

  function watchRoom() {
    if (watching) return;
    watching = true;
    Live.stayAwake();
    const me = room.child(`players/${uid}`);
    const watch = (path, key) => room.child(path).on('value', (s) => { known[key] = s.val(); update(); if (key === 'me') stillHere(); });
    // Scanning the code again opens a second tab. Closing one of them marks the player as away,
    // so the tab in use says they are still here.
    const stillHere = () => {
      if (known.me && !known.me.online && !known.offline && !document.hidden) me.child('online').set(true).catch(() => {});
    };
    document.addEventListener('visibilitychange', stillHere);
    db.ref('.info/connected').on('value', (s) => {
      known.offline = !s.val();
      $('offline').hidden = !known.offline;
      if (s.val()) {
        me.child('online').onDisconnect().set(false);
        me.child('online').set(true).catch(() => {}); // refused if the host removed this player
      }
    });
    watch(`players/${uid}`, 'me');
    watch(`assign/${uid}`, 'team');
    watch('teams', 'teams');
    watch(`results/${uid}`, 'result');
    watch('match', 'match');
    watchHost();
  }

  // Opens the room for the code on the form. Says what is wrong if it cannot.
  async function findRoom() {
    if (room) return true;
    const found = await openRoom(Live.cleanCode($('code').value));
    if (found === 'missing') {
      $('code-row').hidden = false;
      joinError('No game with that code. Check the big screen.');
    }
    if (found === 'old') joinError('This page is out of date. Reload it, then join again.');
    return found === 'ok';
  }

  function openScores() {
    Scoreboard.show(room, known.me ? uid : null);
    show('scores');
  }
  $('see-scores').addEventListener('click', openScores);
  $('scores-back').addEventListener('click', () => { show(known.me ? 'lobby' : 'join'); showLobby(); });
  $('just-watch').addEventListener('click', async () => {
    joinError('');
    try {
      if (!await findRoom()) return;
      watchHost();
      Live.stayAwake();
      openScores();
    } catch {
      joinError('That did not work. Check your connection and try again.');
    }
  });

  $('join-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    joinError('');
    Sound.unlock();
    const name = Scores.cleanName($('name').value);
    if (!name) { joinError('Type your name first.'); return; }
    $('join-button').disabled = true;
    try {
      if (!await findRoom()) return;
      if (!asked && (await room.child(`players/${uid}`).get()).exists()) {
        // Typed the code on a phone that already joined. Open it as a scan would, to ask who it is.
        const url = new URL(location.href);
        url.searchParams.set('room', room.key);
        location.href = url;
        return;
      }
      $('name').blur();
      await room.child(`players/${uid}`).set({ name, joinedAt: Live.now(), online: true });
      rememberPerson(room.key, name);
      sendPhoneId();
      watchRoom();
    } catch {
      joinError('That did not work. Check your connection and try again.');
    } finally {
      $('join-button').disabled = false;
    }
  });

  // ---------- following the host ----------
  const isRunning = (match) => match.state === 'running' && Live.now() < match.startAt + Rules.ROUNDS[Live.typeOf(match)].seconds * 1000;
  const mySide = (match) => (match && (match.a.uid === uid ? 'a' : match.b.uid === uid ? 'b' : null));
  let starting = null; // id of the match this phone has already started

  async function update() {
    if (known.closed) return;
    const { me, match } = known;
    if (!me) {
      if (screen !== 'join' && screen !== 'switch' && !play) show('join');
      return;
    }
    const side = mySide(match);
    if (play && (!match || match.id !== play.match.id || (match.state !== 'running' && !play.finished))) {
      play = null; // the host stopped the match
    }
    if (side && starting !== match.id && isRunning(match)) {
      starting = match.id;
      const saved = Live.now() > match.startAt ? (await room.child(`live/${match.id}/${uid}`).get()).val() : null;
      if (!(saved && saved.done)) { startRound(match, saved); return; }
    }
    if (!play) showLobby();
  }

  function showLobby() {
    const { me, match, result } = known;
    if (known.closed || !me) return;
    const team = known.team && known.teams && known.teams[known.team];
    $('lobby-name').textContent = `Hi ${me.name}`;
    $('lobby-team').hidden = !team;
    if (team) {
      $('lobby-team').textContent = team.name;
      $('lobby-team').style.background = Live.TEAM_COLOURS[team.colour % Live.TEAM_COLOURS.length];
    }
    const side = mySide(match);
    const called = side && match.state === 'waiting';
    const ready = called && me.ready === Live.readyMark(match);
    if ((screen === 'switch' || screen === 'scores') && !called) return; // leave these open unless it is their turn
    $('switch').hidden = $('see-scores').hidden = Boolean(called);
    let text = team ? 'You’re in. Keep this page open. It will tell you when it’s your turn.' : 'You’re in. The host will give you a team.';
    if (result) text = `You scored ${result.score}. Tap Scores to see the leaderboard.`;
    const golden = side && Live.typeOf(match) === 'golden';
    const other = side && match[side === 'a' ? 'b' : 'a'];
    if (called) {
      text = ready ? `You’re playing ${other.name}. It starts any moment.` : `You’re up, against ${other.name}!`;
      if (golden) text += ' Golden Round: 30 seconds, top speed. Golden presents are worth 50 and dive when you least expect it. Watch out, there’s a lot more coal!';
    } else if (golden && match.state === 'finished') {
      const [mine, theirs] = [match[side].score || 0, other.score || 0];
      text = mine === theirs ? `The Golden Round is a draw, ${mine} each. Stay ready to play it again!`
        : `You ${mine > theirs ? 'won' : 'lost'} the Golden Round, ${mine} to ${theirs}.`;
    }
    $('lobby-text').textContent = text;
    $('ready').hidden = !called || ready;
    show('lobby');
  }

  $('ready').addEventListener('click', () => {
    Sound.unlock(); // phones only allow sound after a tap
    if (known.match) room.child(`players/${uid}/ready`).set(Live.readyMark(known.match)).catch(() => {});
  });

  // True after a reload, which includes changing player. False when the code was scanned.
  function wasReloaded() {
    const [entry] = performance.getEntriesByType('navigation');
    return entry ? entry.type === 'reload' : performance.navigation.type === 1; // older phones
  }

  // A phone that already joined goes straight back in after a reload, or during its own match.
  // After a scan it asks who is playing, in case the phone was passed on.
  if (asked.length === 4) {
    try {
      const found = await openRoom(asked);
      if (found === 'old') { message('This page is out of date', 'Reload it to join.'); return; }
      if (found === 'ok') {
        const [me, match] = (await Promise.all([room.child(`players/${uid}`).get(), room.child('match').get()])).map((s) => s.val());
        const enter = () => { message('Connecting', 'One moment.'); sendPhoneId(); watchRoom(); };
        if (me) rememberPerson(asked, me.name);
        if (me && (wasReloaded() || (mySide(match) && isRunning(match)))) { enter(); return; }
        if (phone.people.length && !wasReloaded()) { choosePerson(enter); return; }
      }
    } catch { /* the form below reports any problem when they join */ }
  }
  show('join');
})();
