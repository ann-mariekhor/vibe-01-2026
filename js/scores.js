// Leaderboard storage. Version 1 keeps scores on this device.
//
// Every method is async on purpose: a shared online leaderboard can replace createLocalStore
// with an object that has the same methods, and game.js does not need to change.
(function (root) {
  'use strict';

  // The version goes up when old scores stop being comparable. Best possible score: v1 660,
  // v2 990, v3 1000, v4 1500. Old scores stay on the phone under the old key but are not shown.
  const KEY = 'catch-the-presents.scores.v4';
  const LIMIT = 10;
  const NAME_MAX = 12;

  const cleanName = (name) => String(name).replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);

  // Highest score first. On a tie, whoever got there first stays ahead.
  const rank = (list) => [...list].sort((a, b) => b.score - a.score || a.at - b.at).slice(0, LIMIT);

  function parse(text) {
    try {
      const list = JSON.parse(text);
      if (!Array.isArray(list)) return [];
      return list.filter((e) => e && typeof e.name === 'string' && Number.isFinite(e.score) && Number.isFinite(e.at));
    } catch {
      return [];
    }
  }

  function createLocalStore(storage) {
    let memory = []; // used if the browser blocks storage, for example in some private modes
    let saves = true;

    function read() {
      if (saves) {
        try { return rank(parse(storage.getItem(KEY))); } catch { saves = false; }
      }
      return rank(memory);
    }
    function write(list) {
      memory = list;
      if (saves) {
        try { storage.setItem(KEY, JSON.stringify(list)); } catch { saves = false; }
      }
    }

    return {
      // False when scores will be lost as soon as the page closes.
      async isPersistent() { read(); return saves; },
      async top() { return read(); },
      async qualifies(score) {
        const list = read();
        return score > 0 && (list.length < LIMIT || score > list[list.length - 1].score);
      },
      async add({ name, score }) {
        const entry = { name: cleanName(name), score, at: Date.now() };
        write(rank([...read(), entry]));
        return entry;
      },
      async clear() { write([]); },
    };
  }

  const api = { createLocalStore, cleanName, KEY, LIMIT, NAME_MAX };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Scores = api;
})(this);
