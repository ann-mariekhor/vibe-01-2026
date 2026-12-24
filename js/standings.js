// Live mode sums: team totals, rankings and who plays next. No browser code.
(function (root) {
  'use strict';

  // Every player with a team and latest score. Players without a score come last.
  function individuals({ players = {}, assign = {}, results = {} }) {
    return Object.entries(players)
      .map(([uid, p]) => ({ uid, name: p.name, team: assign[uid] || null, score: results[uid] ? results[uid].score : null }))
      .sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || a.name.localeCompare(b.name));
  }

  // A team's total is the sum of its players' latest scores.
  function teamTotals({ teams = {}, ...room }) {
    const people = individuals(room);
    return Object.entries(teams)
      .map(([id, team]) => {
        const members = people.filter((p) => p.team === id);
        const played = members.filter((p) => p.score !== null);
        return {
          id, name: team.name, colour: team.colour, members: members.length, played: played.length,
          total: played.reduce((sum, p) => sum + p.score, 0),
        };
      })
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  }

  // Picks two people who are connected and have not played, from the two teams with the most
  // people still to play. That keeps the number of matches per team even.
  function suggestPair({ players = {}, assign = {}, results = {} }) {
    const waiting = {};
    Object.entries(players)
      .filter(([uid, p]) => p.online && assign[uid] && !results[uid])
      .sort((a, b) => a[1].joinedAt - b[1].joinedAt)
      .forEach(([uid]) => (waiting[assign[uid]] ||= []).push(uid));
    const [first, second] = Object.entries(waiting).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
    return first && second ? [first[1][0], second[1][0]] : null;
  }

  // Groups of players who joined from the same phone, and players whose phone is not known.
  // `devices` holds a random number that each phone made up for itself.
  function sharedPhones({ devices = {}, ...room }) {
    const people = individuals(room).sort((a, b) => a.name.localeCompare(b.name));
    const phones = {};
    for (const p of people) if (devices[p.uid]) (phones[devices[p.uid]] ||= []).push(p);
    return {
      groups: Object.values(phones).filter((group) => group.length > 1),
      unknown: people.filter((p) => !devices[p.uid]),
    };
  }

  const api = { individuals, teamTotals, suggestPair, sharedPhones };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Standings = api;
})(this);
