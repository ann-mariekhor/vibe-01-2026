// Live mode sums: team totals, rankings and who plays next. No browser code.
(function (root) {
  'use strict';

  function addTo(groups, key, value) {
    if (!groups[key]) groups[key] = [];
    groups[key].push(value);
  }

  // Every player with a team and latest score. Players without a score come last.
  function individuals({ players = {}, assign = {}, results = {} }) {
    return Object.entries(players)
      .map(([uid, p]) => ({ uid, name: p.name, team: assign[uid] || null, score: results[uid] ? results[uid].score : null }))
      .sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || a.name.localeCompare(b.name));
  }

  // The name under which the result of a Golden Round between two teams is saved.
  const pairKey = (a, b) => [a, b].sort().join(':');

  // A team's total is the sum of its players' latest scores. Between teams with the same total,
  // Golden Rounds decide: `golden` holds the winning team for each pair that has played one.
  function teamTotals({ teams = {}, golden = {}, ...room }) {
    const people = individuals(room);
    const totals = Object.entries(teams).map(([id, team]) => {
      const members = people.filter((p) => p.team === id);
      const played = members.filter((p) => p.score !== null);
      return {
        id, name: team.name, colour: team.colour, members: members.length, played: played.length,
        total: played.reduce((sum, p) => sum + p.score, 0),
      };
    });
    for (const t of totals) {
      t.goldenWins = totals.filter((o) => o !== t && o.total === t.total && golden[pairKey(t.id, o.id)] === t.id).length;
    }
    const ahead = (a, b) => a.total - b.total || a.goldenWins - b.goldenWins;
    for (const t of totals) t.rank = 1 + totals.filter((o) => ahead(o, t) > 0).length; // equals share a rank: 1, 2, 2, 4
    return totals.sort((a, b) => ahead(b, a) || a.name.localeCompare(b.name));
  }

  // Groups of teams that are still level once all their players have played.
  function tiedTeams(room) {
    const groups = {};
    for (const t of teamTotals(room)) if (t.total > 0) addTo(groups, t.rank, t);
    return Object.values(groups).filter((group) => group.length > 1 && group.every((t) => t.played === t.members));
  }

  // Picks two people who are connected and have not played, from the two teams with the most
  // people still to play. That keeps the number of matches per team even.
  function suggestPair({ players = {}, assign = {}, results = {} }) {
    const waiting = {};
    Object.entries(players)
      .filter(([uid, p]) => p.online && assign[uid] && !results[uid])
      .sort((a, b) => a[1].joinedAt - b[1].joinedAt)
      .forEach(([uid]) => addTo(waiting, assign[uid], uid));
    const [first, second] = Object.entries(waiting).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
    return first && second ? [first[1][0], second[1][0]] : null;
  }

  // Groups of players who joined from the same phone, and players whose phone is not known.
  // `devices` holds a random number that each phone made up for itself.
  function sharedPhones({ devices = {}, ...room }) {
    const people = individuals(room).sort((a, b) => a.name.localeCompare(b.name));
    const phones = {};
    for (const p of people) if (devices[p.uid]) addTo(phones, devices[p.uid], p);
    return {
      groups: Object.values(phones).filter((group) => group.length > 1),
      unknown: people.filter((p) => !devices[p.uid]),
    };
  }

  const api = { individuals, teamTotals, suggestPair, sharedPhones, tiedTeams, pairKey };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Standings = api;
})(this);
