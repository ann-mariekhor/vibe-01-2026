// Connects the live 1v1 mode to a Firebase project. SETUP-LIVE.md has the steps.
// These values are not passwords: database.rules.json decides who can read and write.
// Google Analytics is left out on purpose (no measurementId): the game does not track anyone.
window.FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCD0yf5Bln8T5Hl8iyKXWhREi8PuqDCXPI',
  authDomain: 'catch-the-presents-2026.firebaseapp.com',
  databaseURL: 'https://catch-the-presents-2026-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'catch-the-presents-2026',
  storageBucket: 'catch-the-presents-2026.firebasestorage.app',
  messagingSenderId: '697154309852',
  appId: '1:697154309852:web:b5567eb7b998819289ee19',
};
