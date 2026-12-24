// The scores view on a phone: the match under way, team totals and players. It backs up the big
// screen, for players who are waiting and for people who only want to watch.
(function (root) {
  'use strict';

  const LIVE_EVERY = 5000; // ms between score updates while a match is running
  const PARTS = ['teams', 'players', 'assign', 'results', 'golden', 'match'];
  const $ = (id) => document.getElementById(id);

  let open = null; // { room, me, data, scores, stops }

  // Names are typed by players, so they are only ever added as text, never as HTML.
  function row(rank, colour, name, score, mine) {
    const li = document.createElement('li');
    if (mine) li.className = 'mine';
    for (const [className, text] of [['rank', rank], ['mark', ''], ['who', name], ['pts', score]]) {
      const span = document.createElement('span');
      span.className = className;
      span.textContent = text;
      if (className === 'mark') span.style.background = colour;
      li.append(span);
    }
    return li;
  }
  function fill(id, rows) {
    $(id).textContent = '';
    $(id).append(...rows);
  }
  const colourOf = (team) => (team ? Live.TEAM_COLOURS[team.colour % Live.TEAM_COLOURS.length] : '#55637c');

  function showMatch() {
    const { match, teams } = open.data;
    $('now').hidden = !match;
    if (!match) return;
    const golden = Live.typeOf(match) === 'golden';
    const left = Rules.ROUNDS[Live.typeOf(match)].seconds - Math.max(0, (Live.now() - match.startAt) / 1000);
    const name = golden ? 'Golden Round' : 'On now';
    $('now-title').textContent = {
      waiting: golden ? 'Next: Golden Round' : 'Next match',
      running: left > 0 ? `${name}: ${Math.ceil(left)} seconds left` : 'Time’s up',
      finished: golden ? 'Golden Round result' : 'Last match',
    }[match.state];
    fill('now-players', ['a', 'b'].map((side) => {
      const { uid, name: who, team, score } = match[side];
      const points = { waiting: '', running: open.scores[uid] || 0, finished: score || 0 }[match.state];
      return row('', colourOf(teams && teams[team]), who, points, uid === open.me);
    }));
    $('now-note').hidden = match.state !== 'running';
  }

  function showTables() {
    const { players, teams, assign, results, golden } = open.data;
    const room = { players: players || {}, teams: teams || {}, assign: assign || {}, results: results || {}, golden: golden || {} };
    fill('scores-teams', Standings.teamTotals(room).map((t) =>
      row(t.rank, colourOf(t), t.name, t.total, room.assign[open.me] === t.id)));
    const people = Standings.individuals(room);
    fill('scores-players', people.map((p) => row(
      p.score === null ? '' : 1 + people.filter((o) => o.score > p.score).length,
      colourOf(room.teams[p.team]), p.name, p.score === null ? 'to play' : p.score, p.uid === open.me)));
  }

  // Asks for the two scores now and then. Following every movement would send far more data to
  // every phone in the room.
  async function askForScores() {
    const asked = open;
    const { match } = asked.data;
    if (!match || match.state !== 'running' || document.hidden) return;
    try {
      const live = (await asked.room.child(`live/${match.id}`).get()).val() || {};
      if (asked !== open) return; // closed while waiting for the answer
      for (const uid of Object.keys(live)) open.scores[uid] = live[uid].s;
      showMatch();
    } catch { /* the next try may work */ }
  }

  function close() {
    if (!open) return;
    for (const stop of open.stops) stop();
    open = null;
  }

  // me is this player's id, or null for someone who only watches.
  function show(room, me) {
    close();
    open = { room, me, data: {}, scores: {}, stops: [] };
    for (const part of PARTS) {
      const ref = room.child(part);
      const changed = (s) => {
        const before = open.data.match;
        open.data[part] = s.val();
        if (part === 'match') {
          const now = open.data.match;
          if (!now || !before || now.id !== before.id) open.scores = {};
          askForScores();
        }
        showMatch();
        showTables();
      };
      open.stops.push(() => ref.off('value', changed));
      ref.on('value', changed);
    }
    const timers = [setInterval(askForScores, LIVE_EVERY), setInterval(showMatch, 1000)];
    open.stops.push(() => timers.forEach(clearInterval));
  }

  root.Scoreboard = { show, close };
})(this);
