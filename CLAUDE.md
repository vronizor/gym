# Gym

Vincent's training hub for his phone: five tabs in a bottom bar, Today (`#today`, the default: today's session, the week, a progress glance, the latest review), Plan (`#plan`), Progress (`#progress`), Routines (`#routines`, the routine library with its place filter; a routine opens at `#<id>`) and Races (`#races`). No backend, by choice: everything is read from the JSON files. Everything that measures progress lives in the repo and arrives through the Monday review, which reads Strava and COROS: FTP tests, the benchmark, weekly volume, and the monthly push-up test (a private Strava Workout titled "Push-up test <reps>", stored in `metrics.pushup_tests`). The one exception is the 4 p.m. office break ticker on Today (push-ups or plank, per day): it's for motivation, not a metric, and lives only in the phone's localStorage (`gym:breaks`).

- Places live in `places[]` (`id`, `name`, `hue`, `equipment[]`): the kit Vincent has said is there, in his words. `hue` is one of blue, orange, red, teal, green, pink (unused ones first) and colours that place's pill everywhere. That list is the source of truth when writing a routine for a place: use only what's on it. When he mentions new kit or a new place, update or add the entry. Never invent kit for a place he hasn't described.
- Each routine has `places: [ids]`; omit it for routines that work anywhere (mobility). The page filters by place.
- `plan: true` stamps a routine as part of the training plan: it gets an MB Race pill and sorts first. Keep the stamp on the strength sessions the plan's `S` points to.
- Vincent joins a 4 p.m. office break on workdays in Paris, alternating push-up days (about 50) and plank days. The Paris and gym routines therefore leave out push-ups and lean on pulling; routines for places without the office (CH, BCN) keep them.
- Place-specific variants are separate routines, not a toggle. Name a routine for what it is ("Home strength", "Water-jug circuit"), never by place: the place pill shows where. Keep the squat, hinge, pull and core intent when substituting exercises, and say in `notes` when the kit can't cover one of them.
- The Routines tab is a grid of routine tiles with a place filter; a tile shows the name, the first two `stats` values and the place pills. Every routine needs `equipment` (what this routine uses) and three `stats` tiles. Put per-item cues that change the exercise (single-leg version, tempo, which dumbbell) in the item's `note`: it shows without opening the card.
- Each exercise card links to a YouTube search for `"<name> exercise"`. Set `yt` on an exercise to a better query when the name is ambiguous, or `yt: false` to hide the link (rides).
- Content changes go in `public/routines.json` only. Reuse existing exercise ids before adding new ones. Every `ex` in a routine must exist in `exercises`.
- Bump `updated` on any content change. Bump `VERSION` in `public/sw.js` on any change to app files.
- Keep it static and dependency-free: no build step, no external fonts or CDNs. It must work fully offline.
- Validate before pushing: `node -e "const d=require('./public/routines.json');for(const r of d.routines)for(const b of r.blocks)for(const i of b.items)if(!d.exercises[i.ex])throw i.ex"`
- Deploy is `git pull` on joan-pi (~/gym); nginx serves `public/` mounted read-only.

## Training plan

- `public/plan.json` holds the plan: `race`, `ftp`, `metrics`, `rules[]`, `sessions{}` (library; targets in %FTP, the page adds watts; the target `"benchmark"` means the fixed benchmark wattage), `weeks[]` (Monday `start`, `phase`, `type` flex/build/recovery/taper/race, `focus`, `hours`, `sessions[]` of `{s, note?, min?, day?}`, optional `adjusted`), `reports[]`.
- `metrics` feeds the Progress tab: `benchmark` (fixed `watts`, never changed once set; `points[]` of HR over minutes 10–25 of each long tempo warm-up, plus drift), `ftp_tests[]` (only Kickr tests are `comparable`), `pushup_tests[]` (`{date, reps}`), `weeks[]` (hours, climbing, biggest ride). The Monday review fills it; the definitions are in `docs/weekly-review.md` and, for Vincent, in each card's "What this measures". Never estimate a value: leave a week out instead.
- Vincent trains Tuesday and Thursday midday (60′ ideal, 90′ max, prep and clean-up come on top) and one weekend day, sometimes both (rule R15); mid-December to 10 January is loose. Every weekday session must fit 90′; the long ones (C, L) go on the weekend. Strength has no slot of its own: Thursday when it's free, otherwise after the weekend trainer ride.
- A scheduled task reviews the week every Monday and edits `plan.json` following `docs/weekly-review.md`. When Vincent asks for a plan change in chat, keep the same rules: change the coming weeks, never the taper or race week unless he asks, and name the reason in `adjusted`.
- Bump `updated` in `plan.json` on any change. Validate with the command in `docs/weekly-review.md`.
- Releases: push to `main` with `[release]` in the commit message so joan-pi's auto-deploy picks it up.

## Race calendar

- `public/races.json` is a multi-year reference of races Vincent might do, so he can see roughly when each race happens and pick each year's set. `events[]` are the recurring races; each year lives in `editions{"YYYY": {...}}`.
- Event fields: `id`, `name`, `place`, `country`, `discipline` (mtb, gravel, road), `format` (marathon, ultra, self-supported, endurance, stage, gran-fondo), `vibe` (indie or classic), `usual` (when it usually happens, in words), `month` (usual month, for sorting when a year has no date), `distances[]`, `url`, `notes[]`, optional `alpine_cup`.
- Edition fields: `date` (ISO, first day), optional `end`, `approx: true` when estimated from past editions, `status` (idea, maybe, planned, registered, done, skipped), optional `focus: true`, optional `distance` (the one he picked) and `registration` (when it opens, sell-out, deadlines).
- Vincent's philosophy: one focus race a year, prepared seriously (`focus: true`, at most one per year); everything else is for fun, and back-to-back weekends are fine. The page only adds small grey notes: same weekend as a planned/registered/maybe race, and planned races in the 14 days before the focus race. Keep it discreet: no warnings, no red.
- When he names a race, add the event and look up the date and distances on the web; never invent a URL (use `null`). It's a catalogue for seeing roughly when each race happens: when a year's date isn't announced, estimate it from past editions (same weekday, same weekend of the month) and set `approx: true` rather than leaving the year empty. Confirmed dates replace estimates: drop `approx`. Never change a `status` he didn't ask to change.
- Bump `updated` in `races.json` on any change. Validate: `node -e "const r=require('./public/races.json');const F=['marathon','ultra','self-supported','endurance','stage','gran-fondo'];for(const e of r.events){if(!F.includes(e.format))throw e.id;for(const d of Object.values(e.editions))if(!['idea','maybe','planned','registered','done','skipped'].includes(d.status))throw e.id}"`

## Parked ideas

- `docs/ideas.md` lists ideas Vincent considered and put on hold (e.g. climbing-rate metrics). Read it before proposing something similar; build from it only when he asks.
