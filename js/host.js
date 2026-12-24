// The host's laptop: teams, matches, both players side by side, and the leaderboard.
(async function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const ROOM_KEY = 'catch-the-presents.host-room';
  const SHOW_BEHIND = 0.35;   // seconds the big screen trails the phones, to hide network hiccups
  const START_IN = 4000;      // ms between pressing Start and the first item
  const GIVE_UP = 10000;      // ms after time runs out to wait for a phone that lost connection
  const FIRST_TEAMS = ['Team 1', 'Team 2', 'Team 3', 'Team 4'];

  // Names are typed by players, so they are only ever added as text, never as HTML.
  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }

  let db;
  let uid;
  let room = null;
  const data = { teams: {}, players: {}, assign: {}, results: {}, devices: {}, golden: {}, match: null };

  // ---------- views ----------
  let current = 'start';
  function show(view) {
    current = view;
    for (const name of ['start', 'lobby', 'teams', 'match', 'board']) $(`view-${name}`).hidden = name !== view;
    $('bar').hidden = view === 'start';
    document.body.classList.toggle('night', view === 'match'); // only the match has the night sky
    for (const b of document.querySelectorAll('[data-view]')) {
      b.setAttribute('aria-current', String(b.dataset.view === view));
    }
    render();
  }
  for (const b of document.querySelectorAll('[data-view]')) b.addEventListener('click', () => show(b.dataset.view));
  $('full').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => {});
  });

  const colourOf = (team) => (team ? Live.TEAM_COLOURS[team.colour % Live.TEAM_COLOURS.length] : '#55637c');
  function pill(node, team) {
    node.textContent = team ? team.name : 'No team';
    node.style.background = colourOf(team);
  }

  // ---------- players and teams ----------
  // Redrawing would close an open list or lose half-typed text, so it waits until that is done.
  let waitingToRender = false;
  function isBusy(node) {
    if (!node || !$(`view-${current}`).contains(node)) return false;
    if (node.matches('input')) return true;
    if (!node.matches('select')) return false;
    try { return node.matches(':open'); } catch { return true; } // older browsers cannot tell if a list is open
  }
  function render() {
    $('add-team').hidden = Object.keys(data.teams).length >= Live.TEAM_COLOURS.length;
    waitingToRender = isBusy(document.activeElement);
    if (waitingToRender) return;
    const focused = document.activeElement && document.activeElement.dataset.uid;
    if (current === 'lobby') renderLobby();
    if (current === 'teams') renderTeams();
    if (current === 'match') renderMatch();
    if (current === 'board') renderBoard();
    // The lists were rebuilt, so give the keyboard back its place.
    const again = focused && [...$(`view-${current}`).querySelectorAll('select')].find((s) => s.dataset.uid === focused);
    if (again) again.focus();
  }
  setInterval(() => { if (waitingToRender) render(); }, 300);

  function removePlayer(p) {
    if (!window.confirm(`Remove ${p.name} and their score?`)) return;
    room.update({ [`players/${p.uid}`]: null, [`assign/${p.uid}`]: null, [`results/${p.uid}`]: null, [`devices/${p.uid}`]: null });
  }

  // Teams in a steady order: the colour numbers follow Team 1, Team 2 and so on.
  const teamList = () => Object.entries(data.teams).sort((a, b) => a[1].colour - b[1].colour);

  // The list to choose a player's team, or remove them.
  function teamPicker(p) {
    const team = data.teams[p.team];
    const pick = el('select', { ariaLabel: `Team for ${p.name}` },
      ...(team ? [] : [el('option', { value: '', textContent: 'Pick a team' })]),
      ...teamList().map(([id, t]) => el('option', { value: id, textContent: t.name })),
      ...(team ? [el('option', { value: '', textContent: 'No team' })] : []),
      el('option', { value: 'remove', textContent: 'Remove from the game' }));
    pick.dataset.uid = p.uid;
    pick.value = team ? p.team : '';
    pick.addEventListener('change', () => {
      const chosen = pick.value;
      pick.blur();
      if (chosen === 'remove') removePlayer(p);
      else room.child(`assign/${p.uid}`).set(chosen || null);
      render();
    });
    return pick;
  }

  // One player. In the lobby the team list is in plain sight. On the Teams page it is invisible
  // and covers the whole row, so clicking a name opens it without cluttering the big screen.
  function chip(p, sharing) {
    const { online } = data.players[p.uid];
    const team = data.teams[p.team];
    const face = el('span', { className: 'face', textContent: Array.from(p.name)[0].toUpperCase() });
    if (team) face.style.background = colourOf(team);
    return el('li', { className: online ? '' : 'away' },
      face,
      el('span', { className: 'who', textContent: p.name }),
      ...(sharing.has(p.uid) ? [el('span', { className: 'shared', textContent: 'Shared', title: 'Shares a phone. See the Lobby.' })] : []),
      ...(online ? [] : [el('span', { className: 'note', textContent: 'away' })]),
      ...(p.score === null ? [] : [el('span', { className: 'pts', textContent: p.score })]),
      teamPicker(p));
  }

  function teamCard(id, team, members, sharing) {
    const name = el('input', { type: 'text', value: team.name, maxLength: 16, ariaLabel: 'Team name', className: 'team-name' });
    name.addEventListener('change', () => {
      room.child(`teams/${id}/name`).set(name.value.trim() || team.name);
    });
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter') name.blur(); });
    const rename = el('button', { type: 'button', className: 'small', textContent: 'Rename', ariaLabel: `Rename ${team.name}` });
    rename.addEventListener('click', () => { name.focus(); name.select(); });
    const head = el('div', { className: 'team-head' }, name, rename);
    if (!members.length) {
      const remove = el('button', { type: 'button', className: 'small', textContent: 'Remove', ariaLabel: `Remove ${team.name}` });
      remove.addEventListener('click', () => room.child(`teams/${id}`).remove());
      head.append(remove);
    }
    head.append(el('span', { className: 'count', textContent: members.length, ariaLabel: `${members.length} players` }));
    // "Rename" stays in view until the team has a name of its own, then appears on hover.
    const card = el('div', { className: /^Team \d$/.test(team.name) ? 'card team unnamed' : 'card team' }, head,
      members.length ? el('ul', { className: 'chips' }, ...members.map((p) => chip(p, sharing)))
        : el('p', { className: 'none', textContent: 'No players yet' }));
    card.style.setProperty('--team', colourOf(team));
    card.style.setProperty('--rows', Math.max(3, Math.ceil(members.length / 2)));
    return card;
  }

  // Who joined from the same phone. Two people on one team from one phone is worth a look.
  function sharedList(groups, unknown) {
    const teamName = (p) => (data.teams[p.team] ? data.teams[p.team].name : 'no team');
    const lines = groups.map((group) => {
      const teams = group.map((p) => p.team).filter(Boolean);
      const sameTeam = new Set(teams).size < teams.length;
      return el('li', { className: sameTeam ? 'check' : '' },
        el('span', { textContent: group.map((p) => `${p.name} (${teamName(p)})`).join(', ') }),
        ...(sameTeam ? [el('b', { textContent: 'Same team' })] : []));
    });
    return [
      el('h2', { textContent: 'Shared phones' }),
      groups.length ? el('ul', {}, ...lines) : el('p', { textContent: 'Nobody is sharing a phone.' }),
      ...(unknown.length ? [el('p', { className: 'note', textContent: `Not checked: ${unknown.map((p) => p.name).join(', ')}. Ask them to reload the page.` })] : []),
    ];
  }

  function everyone() {
    const { groups, unknown } = Standings.sharedPhones(data);
    return { people: Standings.individuals(data), groups, unknown, sharing: new Set(groups.flat().map((p) => p.uid)) };
  }
  const hasNoTeam = (p) => !p.team || !data.teams[p.team];

  // The lobby: who has joined, their team, and who shares a phone.
  function renderLobby() {
    const { people, groups, unknown, sharing } = everyone();
    // In the order they joined, so nobody jumps to another place while the host picks teams.
    people.sort((a, b) => data.players[a.uid].joinedAt - data.players[b.uid].joinedAt);
    const waiting = people.filter(hasNoTeam).length;
    const away = people.filter((p) => !data.players[p.uid].online).length;
    $('joined-count').textContent = people.length;
    $('joined-note').textContent = [
      !people.length ? 'Players appear here when they join.' : waiting ? `${waiting} still need${waiting === 1 ? 's' : ''} a team` : 'Everyone has a team',
      ...(away ? [`${away} away`] : []),
    ].join(', ');
    $('to-teams').hidden = !people.length || waiting > 0;
    $('people').replaceChildren(...people.map((p) => {
      const row = chip({ ...p, score: null }, sharing); // scores are on the other pages
      const pick = row.querySelector('select');
      if (hasNoTeam(p)) pick.className = 'needed';
      else pick.style.background = colourOf(data.teams[p.team]);
      return row;
    }));
    $('shared').replaceChildren(...sharedList(groups, unknown));
  }
  $('to-teams').addEventListener('click', () => show('teams'));

  // The confirmed teams, and who plays next.
  function renderTeams() {
    const { people, sharing } = everyone();
    people.sort((a, b) => a.name.localeCompare(b.name));
    const loose = people.filter(hasNoTeam);
    $('waiting').hidden = !loose.length;
    $('waiting').querySelector('ul').replaceChildren(...loose.map((p) => chip(p, sharing)));
    $('teams').replaceChildren(...teamList().map(([id, team]) => teamCard(id, team, people.filter((p) => p.team === id), sharing)));

    for (const id of ['pick-a', 'pick-b']) {
      const chosen = $(id).value;
      const options = people.filter((p) => p.team && data.teams[p.team])
        .sort((a, b) => (a.score !== null) - (b.score !== null) || a.team.localeCompare(b.team))
        .map((p) => el('option', {
          value: p.uid,
          textContent: `${p.name}, ${data.teams[p.team].name}${p.score !== null ? ' (played)' : ''}${data.players[p.uid].online ? '' : ' (away)'}`,
        }));
      $(id).replaceChildren(el('option', { value: '', textContent: 'Choose' }), ...options);
      $(id).value = options.some((o) => o.value === chosen) ? chosen : '';
    }
    $('call').disabled = Boolean(data.match && data.match.state !== 'finished');
    if ($('call').disabled) $('next-note').textContent = 'A match is under way. See the Match tab.';
  }

  $('add-team').addEventListener('click', () => {
    const used = Object.values(data.teams).map((t) => t.colour);
    const colour = Live.TEAM_COLOURS.findIndex((_, i) => !used.includes(i));
    room.child('teams').push({ name: `Team ${colour + 1}`, colour });
    show('teams');
  });

  function suggest() {
    const pair = Standings.suggestPair(data);
    [$('pick-a').value, $('pick-b').value] = pair || ['', ''];
    $('next-note').textContent = pair ? '' : 'No pair left: everyone connected has played, or only one team is waiting.';
  }
  $('suggest').addEventListener('click', suggest);

  function setKind(kind, note = '') {
    $('kind').value = kind;
    $('suggest').hidden = kind === 'golden'; // each team chooses its own champion
    $('next-note').textContent = note || (kind === 'golden' ? 'Choose one champion from each tied team.' : '');
  }
  $('kind').addEventListener('change', () => { $('kind').blur(); setKind($('kind').value); });

  // The menu closes after a choice, or a click anywhere else.
  document.addEventListener('click', (e) => {
    if (!$('more').contains(e.target) || e.target.closest('.menu button')) $('more').open = false;
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('more').open = false; });

  $('clear-results').addEventListener('click', () => {
    if (window.confirm('Set every score back to nothing? Players and teams stay.')) room.update({ results: null, golden: null });
  });
  $('end-room').addEventListener('click', async () => {
    if (!window.confirm('Delete this room, with every name and score? This cannot be undone.')) return;
    await room.remove();
    localStorage.removeItem(ROOM_KEY);
    location.reload();
  });

  // ---------- matches ----------
  const sides = Object.fromEntries(['a', 'b'].map((key) => {
    const node = $(`side-${key}`);
    return [key, {
      view: Engine.createView(node.querySelector('canvas')),
      name: node.querySelector('.who'),
      team: node.querySelector('.team-pill'),
      points: node.querySelector('.points'),
      status: node.querySelector('.status'),
      replay: null,
      last: null, // the newest update from this player's phone
    }];
  }));

  function callPlayers(a, b, type) {
    const person = (id) => ({ uid: id, name: data.players[id].name, team: data.assign[id] });
    const id = room.child('match').push().key;
    show('match');
    return room.update({
      live: null, // only the newest match is kept
      match: { id, type, state: 'waiting', seed: 1 + Math.floor(Math.random() * 2147483645), a: person(a), b: person(b) },
    });
  }

  $('call').addEventListener('click', () => {
    const [a, b] = [$('pick-a').value, $('pick-b').value];
    const note = !a || !b ? 'Choose two players first.'
      : a === b ? 'Choose two different players.'
        : data.assign[a] === data.assign[b] ? 'They are on the same team. Choose players from different teams.' : '';
    $('next-note').textContent = note;
    if (note) return;
    const type = $('kind').value;
    if (type === 'golden') {
      const [x, y] = [a, b].map((id) => Standings.teamTotals(data).find((t) => t.id === data.assign[id]));
      if (x.total !== y.total && !window.confirm(`${x.name} and ${y.name} are not tied, so this will not change the leaderboard. Play it anyway?`)) return;
    }
    callPlayers(a, b, type);
  });
  $('start').addEventListener('click', () => {
    room.child('match').update({ state: 'running', startAt: Live.now() + START_IN });
  });
  $('stop').addEventListener('click', () => {
    if (data.match.state === 'running' && !window.confirm('Stop this match? It will not count.')) return;
    room.update({ match: null, live: null });
    show('teams');
  });
  $('again').addEventListener('click', () => {
    const { a, b } = data.match;
    if (data.players[a.uid] && data.players[b.uid]) callPlayers(a.uid, b.uid, Live.typeOf(data.match));
  });
  $('next-match').addEventListener('click', () => { setKind('normal'); show('teams'); suggest(); });
  $('see-board').addEventListener('click', () => show('board'));

  // A new match, or the same one after this page was reloaded.
  let following = null;
  function followMatch() {
    const { match } = data;
    if ((match && match.id) === following) return;
    if (following) room.child(`live/${following}`).off();
    following = match ? match.id : null;
    for (const side of Object.values(sides)) side.replay = side.last = null;
    if (!match) return;
    const type = Live.typeOf(match);
    const schedule = Rules.buildSchedule(Rules.seeded(match.seed), type);
    for (const side of Object.values(sides)) side.replay = Engine.createReplay(schedule, type);
    room.child(`live/${match.id}`).on('value', (s) => {
      const live = s.val() || {};
      for (const key of ['a', 'b']) {
        const update = live[match[key].uid];
        if (!update) continue;
        sides[key].last = update;
        sides[key].replay.receive({ t: update.t, x: update.x, caught: Live.unpackCaught(update.c) });
      }
      settle();
    });
  }

  // Saves both scores once both phones have finished, or one has been silent too long.
  function settle() {
    const { match } = data;
    if (!match || !match.startAt || match.id !== following) return;
    const { a, b } = sides;
    const golden = Live.typeOf(match) === 'golden';
    const { seconds } = Rules.ROUNDS[Live.typeOf(match)];
    const bothDone = [a, b].every((s) => s.last && s.last.done);
    if (match.state === 'running' && !bothDone && Live.now() < match.startAt + seconds * 1000 + GIVE_UP) return;
    if (match.state === 'waiting') return;
    const changes = {};
    for (const key of ['a', 'b']) {
      const { last } = sides[key];
      const { uid: who, score } = match[key];
      const lost = !(last && last.done);
      const now = last ? last.s : null;
      // Also corrects a score if a phone comes back later with its final one.
      if (match.state === 'running' || (!lost && now !== score)) {
        changes[`match/${key}/score`] = now;
        changes[`match/${key}/lost`] = lost;
        match[key].score = now;
        if (!golden && now !== null && data.players[who]) changes[`results/${who}`] = { score: now, at: Live.now() };
      }
    }
    if (!Object.keys(changes).length) return;
    const lead = (match.a.score || 0) - (match.b.score || 0);
    if (golden && lead) {
      // Only settles the tie. Team totals and the players' own scores stay as they are.
      changes[`golden/${Standings.pairKey(match.a.team, match.b.team)}`] = match[lead > 0 ? 'a' : 'b'].team;
    }
    changes['match/state'] = 'finished';
    match.state = 'finished'; // so this is not sent twice while it is on its way
    room.update(changes);
  }
  setInterval(settle, 1000);

  const isReady = (key) => {
    const player = data.players[data.match[key].uid];
    return Boolean(player && player.online && player.ready === Live.readyMark(data.match));
  };

  function resultText({ a, b, type }) {
    const lost = [a, b].filter((p) => p.lost)
      .map((p) => (p.score == null ? `${p.name}’s phone sent no score.` : `${p.name}’s phone lost connection. Last score seen: ${p.score}.`));
    const [x, y] = [a.score ?? 0, b.score ?? 0];
    const best = x > y ? a : b;
    const team = data.teams[best.team];
    const winner = type === 'golden'
      ? (x === y ? 'It’s a draw! Play it again with “Same players again”.' : `${best.name} wins the Golden Round${team ? ` for ${team.name}` : ''}!`)
      : (x === y ? 'It’s a draw!' : `${best.name} wins by ${Math.abs(x - y)}!`);
    return [winner, ...lost].join(' ');
  }

  function renderMatch() {
    const { match } = data;
    $('no-match').hidden = Boolean(match);
    for (const node of document.querySelectorAll('#view-match .side, #view-match .middle')) node.hidden = !match;
    if (!match) return;
    const golden = Live.typeOf(match) === 'golden';
    $('view-match').classList.toggle('golden', golden);
    $('match-label').textContent = golden ? 'Golden Round' : 'Time';
    for (const key of ['a', 'b']) {
      sides[key].name.textContent = match[key].name;
      pill(sides[key].team, data.teams[match[key].team]);
      const waiting = match.state === 'waiting';
      sides[key].status.hidden = !waiting;
      if (waiting) sides[key].status.textContent = isReady(key) ? 'Ready' : 'Waiting for “I’m ready”';
      sides[key].status.classList.toggle('yes', waiting && isReady(key));
      const won = match.state === 'finished' && (match[key].score ?? 0) > (match[key === 'a' ? 'b' : 'a'].score ?? 0);
      $(`side-${key}`).classList.toggle('won', won);
    }
    const bothReady = match.state === 'waiting' && isReady('a') && isReady('b');
    $('match-text').textContent = {
      waiting: bothReady ? 'Both ready.' : 'Both players tap “I’m ready” on their phones.',
      running: '',
      finished: match.state === 'finished' ? resultText(match) : '',
    }[match.state];
    $('start').hidden = match.state !== 'waiting';
    $('start').disabled = !bothReady;
    for (const id of ['next-match', 'see-board', 'again']) $(id).hidden = match.state !== 'finished';
    $('stop').hidden = match.state === 'finished';
    $('stop').textContent = match.state === 'running' ? 'Stop match' : 'Cancel match';
  }

  function drawMatch(dt) {
    const { match } = data;
    if (current !== 'match') return;
    const time = match && match.startAt ? (Live.now() - match.startAt) / 1000 - SHOW_BEHIND : null;
    const type = Live.typeOf(match);
    const { seconds } = Rules.ROUNDS[type];
    let banner = '';
    if (time !== null && time < 0) {
      const count = Math.ceil(-time / Engine.COUNT_STEP);
      banner = count > 3 ? (type === 'golden' ? 'Golden!' : 'Get ready') : String(count);
    }
    for (const key of ['a', 'b']) {
      const { view, replay, points } = sides[key];
      view.snow(dt);
      if (replay && time !== null && time >= 0) replay.showAt(Math.min(time, seconds), dt);
      view.draw(match ? replay : null, banner);
      if (!match) continue;
      const score = match.state === 'finished' ? match[key].score ?? 0 : replay ? replay.score : 0;
      if (points.textContent !== String(score)) points.textContent = String(score);
    }
    const left = String(time === null ? seconds : Engine.secondsLeft({ time, seconds }));
    if ($('match-time').textContent !== left) $('match-time').textContent = left;
  }
  let sinceFrame = 0;
  Engine.run((dt) => { sinceFrame += dt; }, () => { drawMatch(sinceFrame); sinceFrame = 0; });

  // ---------- leaderboard ----------
  function boardRow(rank, name, team, note, score) {
    const mark = el('span', { className: 'mark' });
    mark.style.background = colourOf(team);
    return el('li', {}, el('span', { className: 'rank', textContent: rank }), mark,
      el('span', { className: 'who', textContent: name }),
      el('span', { className: 'note', textContent: note }),
      el('span', { className: 'pts', textContent: score }));
  }
  // Equal scores share a rank: 1, 2, 2, 4.
  const rankOf = (list, value) => 1 + list.filter((other) => other > value).length;

  function tieNote(group) {
    const names = group.map((t) => t.name).join(' and ');
    const play = el('button', { type: 'button', className: 'primary', textContent: 'Play a Golden Round' });
    play.addEventListener('click', () => { show('teams'); setKind('golden', `${names} are tied. Choose one champion from each.`); });
    return el('div', {}, el('p', { textContent: `${names} are tied.` }), play);
  }

  function renderBoard() {
    const teams = Standings.teamTotals(data);
    $('ties').replaceChildren(...Standings.tiedTeams(data).map(tieNote));
    $('team-board').replaceChildren(...teams.map((t) =>
      boardRow(t.rank, t.name, t, `${t.played} of ${t.members} played${t.goldenWins ? ', won the Golden Round' : ''}`, t.total)));
    const people = Standings.individuals(data);
    const scores = people.map((p) => p.score ?? -1);
    $('player-board').replaceChildren(...people.map((p) => {
      const team = data.teams[p.team];
      return boardRow(p.score === null ? '' : rankOf(scores, p.score), p.name, team, team ? team.name : '', p.score ?? 'to play');
    }));
  }

  // ---------- opening a room ----------
  function enter(code) {
    room = db.ref(`rooms/${code}`);
    localStorage.setItem(ROOM_KEY, code);
    const url = new URL('join.html', location.href);
    url.search = `${Live.emulator ? '?emulator&' : '?'}room=${code}`;
    const qr = qrcode(0, 'M');
    qr.addData(url.href);
    qr.make();
    for (const place of document.querySelectorAll('.qr')) place.innerHTML = qr.createSvgTag({ scalable: true, margin: 2 }); // made here from our own address
    $('join-url').replaceChildren(url.host, el('wbr'), url.pathname); // breaks only between the two parts
    $('join-code').textContent = $('bar-code').textContent = code;
    $('bar-code').textContent = `Code ${code}`;

    for (const key of ['teams', 'players', 'assign', 'results', 'devices', 'golden']) {
      room.child(key).on('value', (s) => { data[key] = s.val() || {}; render(); });
    }
    room.child('match').on('value', (s) => { data.match = s.val(); followMatch(); render(); settle(); });
    db.ref('.info/connected').on('value', (s) => { $('offline').hidden = s.val(); });
    Live.stayAwake();
    show('lobby');
  }

  async function openRoom() {
    $('open-room').disabled = true;
    try {
      let code = Live.randomCode();
      while ((await db.ref(`rooms/${code}/host`).get()).exists()) code = Live.randomCode();
      const teams = Object.fromEntries(FIRST_TEAMS.map((name, colour) => [`t${colour + 1}`, { name, colour }]));
      await db.ref(`rooms/${code}`).set({ host: uid, version: Live.VERSION, createdAt: Live.now(), teams });
      enter(code);
    } catch {
      $('start-text').textContent = 'Could not open a room. Check the connection and that the database rules are published.';
      $('open-room').disabled = false;
    }
  }

  try {
    ({ db, uid } = await Live.connect());
    const saved = localStorage.getItem(ROOM_KEY);
    if (saved && (await db.ref(`rooms/${saved}/host`).get()).val() === uid) { enter(saved); return; }
    $('start-text').textContent = 'Run the game from this laptop. Players join on their phones.';
    $('open-room').hidden = false;
    $('open-room').addEventListener('click', openRoom);
  } catch (e) {
    $('start-text').textContent = e.message === 'not-set-up'
      ? 'The live game is not connected to Firebase yet. SETUP-LIVE.md has the steps.'
      : 'Could not connect to Firebase. Check the internet connection and that anonymous sign-in is on, then reload.';
  }
})();
