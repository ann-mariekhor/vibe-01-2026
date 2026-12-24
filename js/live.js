// The connection both live pages share: sign-in, server clock and room codes.
// Everything is stored under rooms/CODE. DECISIONS.md, decision 14, lists what is in it.
(function (root) {
  'use strict';

  const VERSION = 1;      // raise when phones and host must run the same new code
  const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ'; // no I, L or O: easy to misread on a TV
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const emulator = local && new URLSearchParams(location.search).has('emulator');
  const config = emulator
    ? { apiKey: 'emulator', projectId: 'demo-presents', databaseURL: 'http://127.0.0.1:9000/?ns=demo-presents-default-rtdb' }
    : root.FIREBASE_CONFIG;

  let offset = 0; // server clock minus this device's clock, in milliseconds

  // Signs in without an account. The browser keeps the same identity after a reload. People who
  // share a phone each get their own `person`, which Firebase remembers separately.
  async function connect(person = '') {
    if (!config) throw new Error('not-set-up');
    const app = person ? firebase.initializeApp(config, person) : firebase.initializeApp(config);
    const auth = app.auth();
    const db = app.database();
    if (emulator) {
      auth.useEmulator('http://127.0.0.1:9099', { disableWarnings: true });
      db.useEmulator('127.0.0.1', 9000);
    }
    db.ref('.info/serverTimeOffset').on('value', (s) => { offset = s.val() || 0; });
    const { user } = await auth.signInAnonymously();
    return { db, uid: user.uid };
  }

  function randomCode() {
    const n = crypto.getRandomValues(new Uint32Array(4));
    return Array.from(n, (v) => LETTERS[v % LETTERS.length]).join('');
  }

  // Asks the phone or laptop not to dim. Browsers drop this when the page is hidden, so it is
  // asked for again each time the page comes back.
  function stayAwake() {
    const ask = () => {
      if (!document.hidden && navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {});
    };
    ask();
    document.addEventListener('visibilitychange', ask);
  }

  const packCaught = (list) => list.join(',');
  const unpackCaught = (text) => (text ? text.split(',').map(Number) : []);

  // Golden Rounds need their own ready mark. A phone with an older copy of the page sends the
  // plain id, never counts as ready, and so cannot start a round it does not know. Raise the number
  // whenever the Golden Round changes: 2 is the one with diving golden presents.
  const typeOf = (match) => (match && match.type === 'golden' ? 'golden' : 'normal');
  const readyMark = (match) => (typeOf(match) === 'golden' ? `golden2:${match.id}` : match.id);

  root.Live = {
    VERSION, connect, randomCode, stayAwake, packCaught, unpackCaught, typeOf, readyMark, emulator,
    cleanCode: (text) => String(text || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4),
    now: () => Date.now() + offset,
    TEAM_COLOURS: ['#c22f3d', '#23805a', '#b26a00', '#3566b8', '#7d4fc0', '#0f7f8c'],
  };
})(this);
