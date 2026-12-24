# Set up the live 1v1 mode

The live mode needs a free Firebase project to pass messages between the phones and the laptop. You do this once. Menu names in Firebase change now and then, so look for the closest match.

## 1. Create the project

1. Open https://console.firebase.google.com and sign in with your Google account.
2. Create a project. Any name works. You can leave Google Analytics off.

## 2. Turn on anonymous sign-in

This lets phones connect without an account.

1. Open **Authentication** (under Security) and click **Get started** if you see it.
2. Open the **Sign-in method** tab.
3. Choose **Anonymous**, turn it on and click **Save**.

## 3. Create the database

1. Open **Realtime Database** (under Databases & Storage). Do not pick Firestore, which is a different product.
2. Click **Create database** and choose the location closest to you.
3. Choose **locked mode**.
4. Open the **Rules** tab. Delete what is there, paste in everything from [database.rules.json](database.rules.json) and click **Publish**.

## 4. Connect the game

1. Go to the project overview, add an app and choose **Web** (`</>`).
2. Give it any nickname and click **Register app**. Leave Firebase Hosting off.
3. Copy the `firebaseConfig` block. It must include a `databaseURL` line.
4. Put the values in `js/firebase-config.js`:

```js
window.FIREBASE_CONFIG = {
  apiKey: '...',
  authDomain: '...',
  databaseURL: '...',
  projectId: '...',
  appId: '...',
};
```

These values identify the project and are not passwords. The rules from step 3 decide who can read and write.

## Run a game

1. On the laptop, open https://ann-mariekhor.github.io/vibe-01-2026/host.html and click **Open a room**.
2. Players scan the QR code and type a nickname.
3. In the **Lobby**, pick a team beside each name. The same list moves or removes a player. Then open **Teams** and click **Rename** on a team to give it your own name, then press Enter.
4. In **Teams**, click **Suggest a pair** or choose two players, then **Call players**.
   - **Sharing a phone:** scan the QR code again. The phone asks who is playing: choose a name or **New player**. The button **Someone else is playing on this phone** does the same. Everyone keeps their own score. Switch to the right person before you call them. The Lobby lists who shares a phone, and marks two people on the same team.
5. When both have tapped **I'm ready** on their phones, click **Start**.

**If the TV does not work,** run everything from the laptop. Players tap **Scores** on their phones, and anyone else scans the QR code and taps **Just show me the scores**. They see team totals, all players, and the match under way every 5 seconds.

**If teams tie at the end,** the Leaderboard shows **Play a Golden Round**. Click it, choose one champion from each tied team, then call and start them as usual. It settles the tie without changing any scores. Golden presents dive at random, the same for both players. If a phone never shows as ready, reload the page on it.

Use the same browser on the laptop all evening. The room belongs to it, and it finds the room again after a reload.

After a rehearsal, use **Options > Clear all scores**. Players and teams stay.

## Delete everything afterwards

1. On the host page, open **Options** and click **End and delete everything**. This deletes the room with its names and scores.
2. In the Firebase console, open **Project settings** and delete the project.
