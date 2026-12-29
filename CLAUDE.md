# Workout Tracker

## What this is

An iPad web app for a personal trainer to replace paper client folders. Records exercises, sets, reps, weight, time and distance per client session, plus photos for each client.

## Version 1 scope

- **Today (home screen):** a list of the clients being trained that day, each with a planned start and finish time typed in by the trainer. Add, remove and reorder clients. Each list belongs to one date, and the list clears automatically after midnight. A Today / Tomorrow switch lets the trainer plan tomorrow's list the night before or fill in today's list on the day. Past sessions are never deleted by this; only the day's list is cleared. Times use the iPad's time picker; a newly added client's start defaults to the previous client's finish, and finish to one hour later. Reorder with ▲/▼, remove with ✕. On Today, each row has Start (or Resume if a session is in progress); with several programs it asks which one. Tapping a name opens the client. The back button returns where you came from: a client page to Today or Clients (whichever list was open last), a session to Today if started or resumed there, else to the client.
- **Now, next and breaks (Today):** two cards above today's list. While someone is scheduled: "Now" (a ring with the time left that empties as it goes (`src/components/Ring.tsx`), name, Start/Resume; one card each if clients overlap) and "Next break" (length, back at). Otherwise: "On a break / Free until" (time left) and "Next" (who, when, Start). After the last finish: "Done for the day". Breaks are never typed or stored: they're worked out from the rows' start and finish times (`src/lib/daySchedule.ts`), update as times change, and also show as rows in the list on Today and Tomorrow. Every gap counts, even 1 minute. A break needs only the finish before it and the next start, so a row with no usable finish still ends the break before it; a finish that isn't after the start shows "Finish is before start. Check AM/PM." on the row. Rows with no start are ignored; overlapping clients count as one busy stretch. The cards go by the planned times, not by whether a session is open.
- **Groups (clients training together):** saved groups (name + at least two clients, e.g. "Weekend group") are made, edited and deleted from "+ Add group" on Today/Tomorrow; "Save and add" puts a new group on the day. A group shows as one Today row with one start/finish time; tapping its name changes who's in for that day only (the saved group is unchanged). Archived clients are left out when a saved group is added to a day. Start on a group row (Today only) opens a window listing each person with a program menu (default: the program they did most recently); untick anyone absent; people with no programs or a session already in progress can't be ticked. The group session screen has a scrolling strip of name tabs (no search) showing each person's sets done (✓ when all done), that person's normal log underneath, one shared rest timer, + Person for late arrivals, Remove (deletes that person's log) or Finish <name> only for early leavers, and Finish group session at the top and bottom for everyone. Under the hood each person gets their own Session, linked by `groupSessionId` (with `groupName`, `groupPosition`), so history, client pages and backups treat them like any session. Resume from the Today row or a member's client page opens the group screen on that person's tab.
- **Sharing programs:** on a client's page, Share opens a list of their programs (tick which) and two choices. Both send the weights and reps of each program's most recent session, set by set (the same values the next session would start with; the program's targets if it has never been logged), the program's number of sets, and the exercise notes. Session notes are not sent. "The client" sends a plain text version (exercise notes on by default, can be unticked; sets that differ are written out, e.g. "8 @ 45 lb, 6 @ 50 lb") through the iPad share sheet, e.g. into Messages; it is copied where sharing isn't available. "Another trainer" sends a `<names>.workout.json` file (format `workout-tracker-programs`, version 1) holding only the programs: no client name, sessions or photos. Import on any client's page reads that file, shows what's in it and adds the programs (a taken name becomes "Day A (2)"); existing programs are never changed. Sets that differ travel as `setTargets` on the exercise and are used until it is logged there or its targets are edited. Files from a newer app version are refused. Code in `src/lib/share.ts`. Links can't be used for sharing: on the iPad a link opens Safari, which keeps separate data from the home-screen app.
- **Client list:** add, edit, archive (archived clients are hidden but kept, and can be restored). An archived client's page also has Delete client: a confirm window lists what goes (programs, sessions, photos, to-dos, homework) and says it can't be undone; then the client and all of theirs are deleted in one go, they're taken off day lists and saved groups (a saved group left with fewer than two people is deleted), and other clients' data, including the rest of a group session, is untouched. Only archived clients can be deleted.
- **Programs:** several programs per client (for example "Day A", "Day B"). Create, rename and delete as many as needed. Each program has exercises with targets.
- **Exercise types:** weight × reps, bodyweight × reps, time, and distance. Weight is either pounds or "Other": typed text such as "Red band" for resistance bands. Each exercise has optional notes (e.g. machine seat and arm settings). Distance unit is chosen per exercise (miles or meters).
- **Supersets:** a program can group exercises into a superset: each exercise done once back to back, then rest, repeated for the superset's number of rounds. The superset has rounds and a rest time (after each full round only, none between its exercises). Regular exercises can have an optional default rest time. When editing an exercise and choosing Superset, a list shows every superset in the program (numbered as on the program page, with its exercises) plus "New superset"; the nearest superset above is selected by default.
- **Rest timer (session log):** starts only when the trainer taps Rest, never automatically. Opens set to the exercise's default rest (or the superset's rest) and can be changed with quick buttons, −/+ 15 s, or typed minutes:seconds.
- **Session log:** start a session from one of the client's programs, pre-filled from the last session of that program (or the program targets if there is none). The number of sets comes from the program; the values come from last time, set by set. A session copies what it needs from the program, so later program edits never change logged sessions. Every tap saves immediately. A bar in blocks under the title shows sets done (`src/components/Segments.tsx`), and the set to do next is outlined: the one after the last ticked set, in the order they're done (`src/lib/nextSet.ts`). During a session you can add an exercise or a whole superset (rounds, rest, exercises); both are also added to the program. A superset's rounds and rest can be changed in the session, or it can be removed from that session only. One session in progress per client (Resume on the client page); the screen stays on while a session is open. Weight –/+ buttons step by 5 lb, and any exact number can be typed (e.g. 142). Add an exercise during a session; it is also added to that program. Tap an exercise's notes (or "+ Notes") to edit them in the session; this also updates the program's exercise, so it's there next time (editing an older session, not the program's most recent, changes that session only). Session notes.
- **Note alerts:** when a session with Session notes is finished, its notes show as an amber alert at the top of the client's page and of their sessions in progress (also on their tab in a group session). It stays until "Delete alert" (the notes remain on the past session) or "Keep in client notes" (added to the end of the client's own Notes). Each session's note is its own alert, newest first. Notes first typed after finishing also alert; sessions finished before this feature don't. Stored as `noteAlert` on the session.
- **To Do:** each session has a "To do" box below Session notes (one item per line). When the session is finished, each line becomes an item on the To Do tab (main tabs: Today, Clients, To Do, Leaderboard, Settings), showing the date and time it was created. To-dos can also be typed straight onto the To Do tab (with an optional client); Return or Add adds it and the box stays ready for the next. Tick items off when done. Tap a to-do's words to edit its text or client, or delete it. The To Do tab shows a red circle with the number of open items; none when 0. Finish session buttons are at the top and the bottom of a session.
- **History:** the last three sessions per exercise, visible while logging: small date cards beside each exercise (and above a superset's rounds), newest first, e.g. "Mon, Dec 14 · 140×8, 140×8". An exercise matches by the same program exercise or the same name (so "Squat" in Day A and Day B share history). Only ticked sets are shown; a session where none of that exercise's sets were ticked is left out.
- **Client calendar:** a month view on the client's page, and behind a Calendar button in a session (each person's own in a group). Days with completed sessions are marked with a ✓ (dated by when the session started; sessions in progress aren't shown). Tapping a day shows the program, ticked sets and session notes; on the client's page, tapping that opens the session, but not during a session, so the workout is never left. Homework is added, edited and ticked off here too.
- **Homework:** what a client does on their own: Exercise, Cardio, Food or Other, a title and optional details, on one day or repeating on chosen weekdays (optional last day). The trainer records it all; clients never use the app. Food fills in "Track food", every day. "+ Something extra" records unassigned things already done (`extra`, never part of the plan). The calendar shows a dot per day (filled = all done, half = some, empty = none yet); future days can't be ticked. "Since last time" at the top of a session in progress lists homework due up to the day before the session, back to the client's last finished session but always at least 7 days (at most 31), with a button per day and All done. If nothing was due it says so; it's hidden only for clients with no homework. Changing the weekdays applies from today (the old plan ends yesterday, a new record takes over); "Stop from today" keeps the past; Delete removes it from every day after a confirm. Table `homework` (db v12), in backups and deleted with the client. Code in `src/db/homework.ts` and `src/lib/homeworkDays.ts`.
- **Leaderboard:** its own tab, a month at a time (‹ › for past months), everyone competing together. Clients are off it until switched on, under "Who's in" or on their page (`onLeaderboard`), and show as "Alex S." or a `nickname`. Seven categories, top three places each: Most consistent (% of assigned homework done; at least 4 due), Most sessions (finished), Homework hero (exercise and cardio done, extras included), Food tracker (days), Personal bests (beating an earlier best in ticked sets, at most once per exercise per session; the first time only sets the mark), Longest streak (Sunday–Saturday weeks in a row with all homework done; weeks with none due are skipped), Most improved (consistency up on last month). Places earn 3/2/1 points; ties share a place and its points; the most points is the overall winner, with consistency breaking ties. Today's unticked homework isn't counted as missed. Nothing is stored: it's worked out live from sessions and homework (`src/lib/leaderboard.ts`), so late ticks change past months too. Share picture shows a preview, then sends a PNG through the iPad share sheet (downloads it where sharing isn't available): the chosen colour scheme but always light, board names only, overall top three and the categories that have results (`src/lib/leaderboardPicture.ts`). Weekend-group-only boards may come later.
- **Monthly snapshot:** a button above the calendar on each client's page makes a picture of their own month to share with them, on the leaderboard or not. Pick the month (in a month's first week it opens on last month), type an optional message (not saved), see it, then Share (PNG). Shows their name, session count, homework done, extras, days food was tracked, streak, a small calendar, personal bests per exercise (before → after) and, only if ticked, their top-three leaderboard places. Empty sections are left out, last month is only mentioned when a number went up, and notes and photos are never included. Code in `src/lib/snapshot.ts`; drawing pieces shared with the leaderboard picture in `src/lib/picture.ts`.
- **Client photos:** a Photos section at the bottom of each client's page. Take photo (opens the iPad camera) or Choose from library. Before saving, set the date (defaults to today) and an optional note. Shown as a grid of thumbnails, newest date first; tap one for a full-screen viewer with ‹ › to step through, Edit (date and note) and Delete (with a confirm). Each photo is stored twice: full size (longest side 1600 px, JPEG 80%) and a 400 px thumbnail for the grid.
- **Appearance:** Settings has four colour schemes (Voltage, the default; Dusk; Ember; Track day), each in Light / Dark / Match iPad (default Light). Both choices are saved on the device (localStorage `scheme` and `theme`), not in the data or backups. The look: ombre cards, buttons with soft shadows, sunken boxes for typing, rounded shapes, Sora lettering (`@fontsource-variable/sora`, bundled and cached so it works offline) and icons over the tab names (`src/components/NavIcon.tsx`). Raw colours are in `src/schemes.css`, one block per scheme in light and in dark; `src/styles.css` builds the fades and shadows from them once, so new UI uses its variables (`--card`, `--key` plain button, `--hot` main button or anything picked, `--success` done, `--well` + `--sunk` typing boxes and lists inside cards, `--line` outlines, `--lift*` shadows), never a raw colour. These fades work only as `background`, not as a border or text colour. Meaning is the same in every scheme: hot = tap here or selected, cool = done or a break, yellow = alert, crimson = delete. `src/schemes.test.ts` checks every scheme has every colour and that words have at least 4.5:1 contrast. The photo viewer is always dark. The two shared pictures use the chosen scheme, always in light (`src/lib/schemeColours.ts` reads its colours from `schemes.css`).
- **Backup:** Settings › Backup. Export builds one `.zip` (`workout-backup-YYYY-MM-DD.zip`) with `data.json` (every table; photo records without image data) plus `photos/<id>.jpg` and `photos/<id>-thumb.jpg`, and hands it to the iPad share sheet (Save to Files, AirDrop), or downloads it where sharing isn't available. Import reads a backup, shows what it holds (clients, sessions, photos, date) and asks before replacing everything on the device; the replace is all-or-nothing. Backups from a newer app version are refused with a message. The app remembers when the last backup was made on this iPad. Uses the `fflate` library for zip.

## Build order

0. App shell: installs to the home screen, works offline, shows storage used
1. Client list
2. Programs per client
3. Session log
4. History
5. Today home screen
6. Client photos
7. Backup (export and import, including photos)

## Out of scope (do not build unless asked)

Logins, syncing between devices, calendars or recurring scheduling beyond the Today list and the client calendar above, billing, charts, video, anything clients see (except programs sent as a text message and the leaderboard and snapshot pictures).

## Technical decisions

- Web app that works offline and installs to the iPad home screen.
- All data stored on the device. Nothing is sent to a server. The app's code is hosted on GitHub Pages; no data goes there.
- Photos are stored on the device with the rest of the data, never uploaded. Resize and compress each photo on save (longest side about 1600 pixels, JPEG ~80%).
- Show how much storage the app is using (Settings screen).
- Backup export must include photos, and import must restore them. Format: one `.zip` with `data.json` plus the photo files.
- Request persistent storage (`navigator.storage.persist()`) so the browser does not clear data.

### Stack

- React + TypeScript, built with Vite
- `vite-plugin-pwa` for the service worker (offline) and web app manifest (home screen install)
- IndexedDB through Dexie for all data, with photos stored as Blobs
- Vitest for tests, with `fake-indexeddb` so database code runs in tests

### File layout

- `src/main.tsx`: entry point; registers the service worker
- `src/App.tsx`: top-level screens and navigation
- `src/screens/`: one file per screen
- `src/components/`: shared UI pieces
- `src/db/`: Dexie database, tables and data functions
- `src/lib/`: helpers with no UI (storage estimate, image resize, backup)
- `public/`: app icons
- `.github/workflows/deploy.yml`: builds and publishes to GitHub Pages on push to `main`

## Target device

iPad mini (A17 Pro), iPadOS 26.5, 128 GB, held in landscape (about 1133 × 744 points).

## Design rules

- Built for iPad, used one-handed mid-session: large tap targets (at least 48 pt, ideally bigger).
- Logging a set should take as few taps as possible.
- Layout is designed for landscape first.

## How to work with me

- I have a computer science background but have not shipped an app. Explain choices briefly.
- Build one feature at a time and stop so I can test it.
- Propose a plan before large changes.
- Use made-up client data and placeholder images in examples and tests, never real client names or photos.

## Commands

- Install dependencies: `npm install`
- Run locally: `npm run dev` (open the URL it prints)
- Run on the iPad from the Mac: `npm run dev -- --host`, then open the printed network URL in Safari. Offline mode and home-screen install only work on the GitHub Pages (HTTPS) version.
- Run tests: `npm test`
- Production build: `npm run build`, preview it with `npm run preview`
