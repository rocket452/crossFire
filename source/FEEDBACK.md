# Feedback box and anonymous play data

Testers get a small **Feedback** tab on the right edge of the screen. They click it, type, press Enter, and the note lands as a row in a Google Sheet together with what they were playing. The game also records anonymous play events from everyone, including testers who never write a note.

Nothing is collected until you set an endpoint. The public `main` branch ships with `FEEDBACK_ENDPOINT = ''` in `dist/feedback-config.js`, which keeps the button, the notice and all collection off.

## What a note records

Text, plus optional thumbs up/down, category (Bug, Balance, Idea, Other) and contact. Automatically: level (scene), hero, deployed roster, loadout, difficulty, hero health, kills, damage taken, mission time, mission points, number of unlocked variants and passives, whether the debug "Unlock everything" switch was on, time in the session, average and lowest frame rate over the last few seconds, the last five console errors, build tag, browser, window size and graphics options. The context is captured when the box opens, not when the note is sent.

## The "you won" screen and survey

When a tester wins the last mission in the mission list (Mission 3 — Inferno today), the usual mission report now ends with **Continue**, which opens a **Congratulations, you won!** screen: "You finished every mission in this build. Thanks for playing my game!" Then, if the Sheet is set up, a short survey. Everything is optional, and **Skip** goes straight back to the mission list. The screen follows whichever mission is last in `MISSIONS` (`dist/evacuation-briefing.js`), so adding a Mission 4 moves it there.

Questions, in order (edit them in `SURVEY_QUESTIONS`, `dist/feedback-core.js`):

1. **If you could change one thing, what would it be?** (free text, always first)
2. How fun was it overall? (1 to 5)
3. How was the difficulty? (too easy / about right / too hard)
4. Favorite mission?
5. Favorite hero?
6. Did you always know what to do? (yes / mostly / not really)
7. How did it run on your device? (smooth / some stutter / choppy)
8. Would you play more? (definitely / maybe / probably not)
9. What was the best moment? (free text)

Answers go to the `Survey` tab with the same details a feedback note carries (hero played, difficulty setting, loadout, time and kills for the winning run, frame rate, console errors, build, browser). An optional contact field is included. A tester who sends the survey is not asked again on later wins; the congratulations still show. Without an endpoint (public main) only the congratulations and **Back to missions** appear.

Like a feedback note, a survey is something the tester chooses to send, so it is sent even if play data is off. Player and session ids are attached only while play data is on.

## What play data records

One row per event on the `Events` tab, tied to a random `playerId` (kept in the browser) and a random `sessionId` (per page load). Events: `session_start`, `roster_set`, `difficulty_set`, `mission_start`, `mission_progress` (every 60 s), `hero_down`, `mission_end` (`victory`, `defeat` or `quit`), `left_mid_mission`, `error` and `session_end`. The allowed events and keys are listed in `EVENT_SCHEMA` in `dist/feedback-core.js`; anything else is dropped before it is sent.

- Names, emails and IP addresses are never recorded. A contact is stored only if a tester types one into a note.
- Feedback notes carry the same two ids, so you can match a note to that tester's play. A note with a contact therefore links that contact to the play data.
- A one-line notice appears on first launch. Testers can turn play data off with **Turn off** on the notice or the **Play data** switch in Options and in the pause menu. Browsers that send Do Not Track or Global Privacy Control are treated as off. When it is off, play events stop at once, the stored id is deleted, and feedback notes carry no ids.
- `mission_end` is recorded for Missions 1 to 3 (the missions that have a score report). Other modes record `mission_start` and `left_mid_mission` only.

## Setup (about ten minutes, no coding)

1. Go to [sheets.google.com](https://sheets.google.com) and create a blank spreadsheet called **Crossfire feedback**. It lives in the Google account you are signed in with.
2. In the spreadsheet choose **Extensions → Apps Script**.
3. Delete the code that is there, paste in everything from `source/feedback/Code.gs`, and click **Save**.
4. In the function drop-down at the top choose **setup** and click **Run**. Google asks for permission. Choose your account, click **Advanced**, then **Go to (project name) (unsafe)**, then **Allow**. The warning appears because the script is your own and has not been reviewed by Google. Three tabs, `Feedback`, `Events` and `Survey`, now appear in the spreadsheet.
5. Click **Deploy → New deployment**. Click the gear next to "Select type" and choose **Web app**. Set **Execute as: Me** and **Who has access: Anyone**. Click **Deploy** and copy the **Web app URL** (it ends in `/exec`).
6. Check it works. In a terminal, replacing the address with yours:

   ```sh
   curl -L -X POST -H 'Content-Type: text/plain' \
     --data '{"type":"feedback","id":"test1","time":"2026-01-01T00:00:00Z","note":"hello from curl","heroId":"volt"}' \
     'https://script.google.com/macros/s/XXXX/exec'
   ```

   It should print `ok`, and a new row appears on the `Feedback` tab. Opening the web app URL in a browser shows "Crossfire feedback receiver is running."
7. Put the URL into `dist/feedback-config.js` (`export const FEEDBACK_ENDPOINT='https://script.google.com/macros/s/XXXX/exec';`) **on the private build branch only** (see below).
8. Open the game. You should see the **Feedback** tab on the right edge and the play-data notice at the bottom. Send a note and check the Sheet.

If you later edit `Code.gs`, redeploy with **Deploy → Manage deployments → pencil → Version: New version → Deploy**. Otherwise the old code keeps running.

## Keep the endpoint out of the public repo

Anyone who has the URL can add rows to your Sheet. Per `AGENTS.md` and `source/PRIVATE_ASSETS.md`, public `main` is code only and the private build lives on the `site-licensed-assets` branch. Set `FEEDBACK_ENDPOINT` on that branch only. After merging new public code into it, check that `dist/feedback-config.js` still holds your URL, then publish to the owner-private Site as usual. If the URL ever leaks, create a new deployment (**Deploy → New deployment**) and replace the URL; the old one can then be archived under **Manage deployments**.

The Sheet may hold testers' contact details. Keep it private to your account and do not share it.

## Reading the data

Three tabs:

- `Feedback`: one row per note. Sort or filter by Category, Hero or Difficulty. The Player and Session columns match the `Events` tab.
- `Survey`: one row per finished survey. Column B is the "one thing you'd change" answer; read it first. Choices are stored as short ids (`too-easy`, `just-right`, `too-hard`, `mission-1`, `ninja`, `smooth`, `some-stutter`, `choppy`, `definitely`, ...). Quick view of how people rated it: `=QUERY(Survey!A:Z,"select D, count(A) group by D label count(A) 'Answers'",1)` (swap D for another column: C Fun, E Favorite mission, F Favorite hero, G Knew what to do, H Performance, I Play more).
- `Events`: columns A to K are Time, Player, Session, Event, Scene, Hero, Difficulty, Outcome, Seconds, Build and Data (JSON).

Three views to paste into an empty cell on a new tab (they read the `Events` tab):

1. **Missions started, and how they ended, by hero and difficulty**

   ```
   =QUERY(Events!A:K,"select F, G, count(A) where D='mission_start' group by F, G label count(A) 'Started'",1)
   =QUERY(Events!A:K,"select F, G, H, count(A) where D='mission_end' group by F, G, H label count(A) 'Missions'",1)
   ```

   The second table lists `victory`, `defeat` and `quit` for each hero and difficulty. A hero and difficulty where `defeat` dwarfs `victory` is likely too hard; the reverse is likely too easy.
2. **Average seconds before the hero goes down, by scene**

   ```
   =QUERY(Events!A:K,"select E, avg(I), count(A) where D='hero_down' group by E label avg(I) 'Avg seconds', count(A) 'Deaths'",1)
   ```
3. **Share of sessions that never start a mission**

   ```
   =IFERROR(1-COUNTA(UNIQUE(FILTER(Events!C2:C,Events!D2:D="mission_start")))/COUNTA(UNIQUE(Events!C2:C)),1)
   ```

   Format the cell as a percentage.

A Google Sheet holds about 10 million cells, and each event uses 11. Once the `Events` tab passes a few hundred thousand rows, make a copy of the spreadsheet (**File → Make a copy**) for your records, then clear the `Events` tab below its heading row. The Player and Session ids are random, so old and new data stay comparable.

## Files

- `dist/feedback-config.js`: the endpoint (empty on public main).
- `dist/feedback-core.js`: logic with no browser dependencies: payload builder, limits, event schema, opt-out, batching, retry queue, error capture, frame-rate sampler.
- `dist/telemetry.js`: the page-wide client (`telemetry.track`, `startMission`, `endMission`, `setContext`, `setHooks`).
- `dist/feedback.js`, `dist/feedback.css`: the Feedback tab, the box, the notice and the links added to the pause menu, Options, briefings and mission reports.
- `dist/final-thanks.js`, `dist/final-thanks.css`: the congratulations screen and the survey (questions live in `dist/feedback-core.js`).
- `dist/battle.js`: registers the game-state snapshot (`feedbackContext`), pauses the game while the box is open, emits the mission events, and opens the congratulations screen after the final mission's report. `dist/mission-report.js` gained an optional `continueLabel`.
- `dist/game-entry.js`: starts the feedback module first, without waiting for it, so console errors during loading are captured. `dist/evacuation-briefing.js` reports `difficulty_set`.
- `source/feedback/Code.gs`: the Google Apps Script receiver.
- Tests: `node QA/feedback-test.mjs`, `node QA/telemetry-test.mjs`, `node QA/feedback-browser.cjs`, `node QA/final-thanks-browser.cjs`.

## How it behaves

- The box is a native `<dialog>`, like the pause menu, so the game's "a dialog is open" guards hold the controls still. While it is open the simulation is paused and the pointer is released; both are restored on close. Keys typed in the box never reach the game's key handlers.
- During play the pointer is locked and a modal dialog blocks the page, so **Send feedback** is also added to the pause menu, Options, mission briefings and mission reports.
- Sending uses `fetch` with `mode:'no-cors'` and a `text/plain` body (no CORS preflight, which Apps Script cannot answer); on page hide it uses `sendBeacon`. A note that fails to send stays in the box and in a small retry queue in localStorage (resent later, de-duplicated by note id on both ends).
- Limits: notes 2000 characters, one note per 10 seconds, 500 play events per session, 50 events or 20 KB per batch.
- Every hook in `battle.js` is wrapped in try/catch, and every call is a no-op while the endpoint is empty or play data is off.

## Troubleshooting

- **The Feedback tab does not appear:** `FEEDBACK_ENDPOINT` is empty, or you are looking at the public build.
- **Notes do not arrive:** open the web app URL in a browser; it should print the "running" message. Check that **Who has access** is **Anyone** and that you redeployed after editing `Code.gs`. Run the `curl` test in step 6.
- **Browser console shows a blocked request:** the host serving the game may send a Content-Security-Policy that does not allow `script.google.com` and `script.googleusercontent.com`. Add both to its `connect-src`.
- **Events are missing:** the tester may have turned play data off, or their browser sends Do Not Track.
