# Decisions

Newest at the bottom. "Owner" means the project owner chose it. "Default" means it was picked while building version 1 and is open to change.

## 1. A web page, not an app (Owner, 2026-12-24)

It has to work on any phone with no app store. Players open a link.

## 2. Scores saved on the device for version 1 (Owner, 2026-12-24)

The top 10 is kept in the browser's `localStorage`. Each phone has its own leaderboard, so for a family contest, pass one phone around.

Known limits:

- Clearing browser data deletes the scores.
- Safari can delete a site's saved data after 7 days of use without a visit to it. Sites added to the Home Screen are exempt. Source: [WebKit](https://webkit.org/tracking-prevention/).

## 3. Shared leaderboard later (Owner, 2026-12-24)

The long-term plan is one leaderboard across phones. Version 1 prepares for it: all storage sits behind `js/scores.js`, and its methods are already async.

To decide before building it:

- **Where scores live.** GitHub Pages only serves files, so this needs a separate online database or small server.
- **Who can post.** A public page can be sent fake scores. A family code would keep strangers out.
- **What names are stored.** They would leave the phone, and some players may be children. Use nicknames and have a way to delete them.
- **What happens to scores already on phones.** Start fresh, or upload them.

## 4. Plain HTML, CSS and JavaScript (Default, 2026-12-24)

No framework, build step or dependencies. The files in the repo are the files that run, which suits a learning project and GitHub Pages.

## 5. Scoring: present +10, coal −20, never below 0 (Default, 2026-12-24)

Coal costs two presents, so dodging matters. Missing a present costs nothing. The floor of 0 keeps it friendly for young players.

## 6. Every round is equally hard (Default, 2026-12-24)

(Numbers replaced by decision 11.) Each round drops 66 presents and 30 coal, so the best possible score is always 660. Only positions and order change. Items fall faster and closer together as the clock runs down. Fall speed is set per screen height, so phone size gives no advantage.

## 7. The sleigh goes to the finger (Default, 2026-12-24)

Touch anywhere and the sleigh moves to that side-to-side position. There is space under the sleigh so the finger does not cover it.

## 8. The clock stops if you leave (Default, 2026-12-24)

A call or a switch to another app pauses the round. Continue gives a new 3-2-1 count.

## 9. Art and sound are made in code (Default, 2026-12-24)

Nothing to download or license, and the game looks the same on every phone. Emoji were avoided because they differ between phones.

## 10. Coin chime for presents, deep whoosh and red flash for coal (Owner, 2026-12-24)

Catching a present plays a bright, metallic coin chime that steps up in pitch. Hitting coal plays a deep whoosh and flashes the screen red, so it is clear that coal is bad. Both sounds are made in code, like the others. Sleigh bells were tried first for presents and dropped because they sounded wrong.

The flash is a single fade per coal. Coal is spread out so there are never more than 3 flashes in a second, the usual safety limit for players sensitive to flashing. A test checks this. It is softer when the phone is set to reduce motion.

## 11. Three stages that get faster (Owner, 2026-12-24)

| Seconds | Presents | Coal | Time to cross the screen |
|---|---|---|---|
| 0-20 | 22 | 10 | 2.7 s |
| 20-40 | 33 | 15 | 2.1 s |
| 40-60 | 44 | 20 | 1.6 s |

(Counts replaced by decision 13.) The owner set the counts. The fall times are a default. An item counts in the stage in which it reaches the sleigh. The best possible score is now always 990 (1000 since decision 12).

No three items in a row form a line, and items never bounce between two spots. The last stage has the widest jumps and the least regular timing.

The leaderboard starts again (storage key v2), because old scores had a maximum of 660. The old scores are not deleted, only hidden.

## 12. A snowflake to finish, for a perfect 1000 (Owner, 2026-12-24)

(Points and number replaced by decision 13.) One sparkling blue snowflake worth +10 falls as the last item of every round and reaches the sleigh half a second before time runs out. 99 presents plus the snowflake make 1000.

Gold was tried and dropped in favour of blue with more sparkle.

It lands on its own, about half a second after the last present or coal. The leaderboard starts again (storage key v3), because the best possible score changed.

## 13. Snowflakes among the presents, for a possible 1500 (Owner, 2026-12-24)

| Seconds | Presents (+10) | Coal (−20) | Snowflakes (+50) | Presents and coal cross in | Snowflakes cross in |
|---|---|---|---|---|---|
| 0-20 | 25 | 10 | 0 | 2.7 s | - |
| 20-40 | 35 | 15 | 4 | 2.1 s | 3.7 s |
| 40-60 | 40 | 20 | 6 | 1.6 s | 3.2 s |

The owner set the counts and points, and asked for snowflakes to float down more slowly. A perfect score is possible but not expected.

Defaults: the fall times, a gentle side-to-side sway, and one snowflake in each part of a stage so they are spread out. The last of the ten still ends the round (decision 12). Snowflakes are drawn behind other items so they never hide coal.

The leaderboard starts again (storage key v4).

## 14. Live 1v1 with a host screen (Owner, 2026-12-24)

Owner's choices:

- Two players at a time, each on their own phone and seeing only their own game. The host's laptop, cast to a TV, shows both.
- The host assigns every player to a team. About 20-30 players in 4-5 teams.
- Both players get exactly the same falling items.
- A player's latest score counts. A team's score is the total of its players' latest scores.
- Firebase stores the live data, and all of it is deleted after the event.

Defaults:

- **Phones send very little.** Both devices build the same round from a shared seed. A phone sends its sleigh position, score and catches about 12 times a second, and the laptop redraws the game about a third of a second behind.
- **The clock never pauses in a live match.** A phone that was locked or reloaded rejoins at the current second with its score, and misses what fell meanwhile.
- **Lost phones.** If a phone sends nothing for 10 seconds after time runs out, its last known score counts and the host sees a note. The host can replay the match.
- **What is stored:** nicknames, teams, scores and which device joined. No accounts, emails or phone numbers.
- **Who can write what** is enforced by `database.rules.json`: players can change only their own name and their own live game, and only the host's laptop sets teams, matches and results. A determined player could still send a false score for their own game.

This replaces the "to decide" list in decision 3 for the live event. The one-phone game keeps its own leaderboard on each phone.

## 15. Older and shared phones (Owner, 2026-12-24)

Owner's choices:

- Support more older phones, and tell people clearly when a phone is too old.
- Let several people play from one phone, each keeping their own score.

Defaults:

- **Oldest phones:** iOS 13.4 or Chrome 80. The Firebase library uses code that older browsers cannot read. This was tested by removing newer features from a current browser, not on real old phones.
- **Shared phones:** each person gets their own anonymous sign-in, so the database rules did not change. The phone remembers who has joined from it in the current room. The switch is hidden while someone is being called or is playing.
- **One person at a time:** the others on a shared phone show as "away" on the host page, and **Suggest a pair** skips them until the phone switches to them.

## 16. A list of shared phones for the host (Owner, 2026-12-24)

Owner's choice: the host can see who shares a phone, to spot someone joining twice to raise a team's total.

Defaults:

- **How it works:** each phone makes up a random number and saves it with its players under `devices`. It says nothing about the phone or its owner. A player cannot change or delete it later, and **End and delete everything** removes it.
- **It informs, it does not block.** Sharing a phone is allowed. Two people on one team from one phone are marked "Same team".
- **What it misses:** a private tab, another browser or a second phone counts as a new phone. The host still assigns every team, so a headcount per team is the real check.
- **Database rules changed.** Until the new rules are published, joining still works and the list says "Not checked". `VERSION` stays at 1, because older pages keep working.

## 17. A Golden Round settles ties (Owner, 2026-12-24)

Owner's choice: tied teams go head to head in a final round that plays differently from the others.

Defaults:

- **The round:** 30 seconds at top speed, with 30 presents, 20 golden presents worth 50, 40 coal and 4 snowflakes. A perfect score is 1500, so the database rules did not change. It has its own sky.
- **It only settles the tie.** Team totals and players' own scores stay the same. The result is saved per pair of teams, and counts only while their totals are equal. A draw is played again.
- **Three or more tied teams** need a round for each pair.
- **When it is offered:** once everyone in the tied teams has played. The host can also pick it at any time under **Next match**.
- **Normal rounds did not change,** so earlier scores still compare. `VERSION` stays at 1 to keep open rooms working. A phone with an older copy of the page never counts as ready for a Golden Round, so it cannot start one.

Team cheering was considered and left for later: up to 30 phones sending taps during a match was too risky the day before the event.

## 18. Scores on phones, in case the TV fails (Owner, 2026-12-24)

Owner's choice: a simple team and player leaderboard on phones, with the current match updated every 5-10 seconds rather than in real time.

Defaults:

- **Inside the join page,** not a page of its own. Players who left the page would show as "away" and miss their turn. When a player is called, their phone goes straight to "I'm ready".
- **People who are not playing** can watch without giving a name. They do not appear in the host's lists.
- **Every 5 seconds,** a phone with the scores open asks for the two current scores. Team totals change as soon as a match ends. Phones in a match do not ask, so play is not affected.

## 19. A calmer host page for the TV, with Lobby and Teams tabs (Owner, 2026-12-24)

Owner's choices:

- **Lobby** shows who has joined, a team list beside each name, and who shares a phone.
- **Teams** shows the confirmed teams and is where matches are set up. The QR code and **Next match** share one column on the left. Teams fill the rest in two columns, with room for six.
- A clean, light look with one soft row per player.

Defaults:

- **Lobby order:** players stay in the order they joined, so nobody jumps to another place while the host picks teams.
- **On Teams,** clicking a name opens the same list, so there are no buttons on each row. Anyone without a team shows in a bar on top.
- **Options menu:** **Add a team**, **Clear all scores** and **End and delete everything** moved here. They are harder to click by mistake.
- **Rename** stays visible until a team has its own name, then appears when the mouse is over the team.
- **Size:** 30 players and six teams of six fit without scrolling from 1366 x 680 up. The match keeps its night sky.

## 20. Golden presents dive (Owner, 2026-12-24)

Owner's choice: golden presents were too predictable, so they speed up at random.

Defaults:

- **Each golden present** drifts down slowly, then dives. Its first speed, the moment it dives and its last speed are random. It lands after 0.8 to 2.1 seconds, where everything else in the round takes 1.2.
- **Still fair:** both players get the same dives, and every golden present can be caught. A perfect score stays 1500.
- **Ready mark raised** to `golden2`, so a phone with the older round never counts as ready. `VERSION` stays at 1, so open rooms and normal rounds carry on.

## 21. Scanning again asks who is playing (Owner, 2026-12-24)

Owner's choice: a phone that has already joined asks "Who is playing?" when the QR code is scanned again. Before, it went straight back in as the last player.

Defaults:

- **No question after a reload,** or while that player's match is running, so nobody loses time.
- **Typing the room code** on a phone that has already joined asks the same question. Before, it gave the first player's score to the new name.
- **Two tabs:** scanning again opens a second tab. Closing one no longer shows the player as "away" while the other is in use.
