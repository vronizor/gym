# Weekly training review

Runs every Monday early morning as a scheduled task. It reads Vincent's Strava, reviews the week that just ended against `public/plan.json`, applies the plan's rules to the coming week, and publishes a short report on the tally Plan page.

## Inputs

- `public/plan.json`: `weeks[]` (each has `start`, a Monday), `sessions{}` (the session library), `rules[]`, `reports[]`, `ftp`.
- Strava (connector): activities from the reviewed week's Monday 00:00 to Sunday 23:59, local time. Use `list_activities` with `include_tags` and `use_preferred_units`. For trainer sessions that look like quality sessions, use `get_activity_performance` or laps to check whether the intervals were done at target. Call `get_activity_performance` on every activity of the week: its `perceived_exertion` (1–10, from Strava's Perceived Exertion slider; missing if he didn't set it) is the RPE the rules use, and it also gives average power, heart rate and laps. Read every activity description too: that is where Vincent notes sleep, sickness or fatigue, in English, French, Spanish or Catalan.
- Strava private notes: Vincent also writes notes there, and they count like descriptions. Look for them in every activity the connector returns (a field such as `private_note`). As of December 2026 no Strava or COROS tool returns them: when none do, say so in the run's final summary (not in the report) so he can repeat anything important in a description or in chat. Private notes never go into `plan.json`, not even paraphrased beyond the general level the guardrails allow.

- COROS (connector): the source of truth for trainer sessions, because it has lap-by-lap power for each workout step. `querySportRecords` with cycling codes (200–205, 299; 201 is indoor bike) for the reviewed week, then `queryActivityLapData` on trainer rides to read each step's average power and HR against its %FTP target. Outdoor rides usually show no power (no power meter on the road bike or MTB); use Strava for those. If the same ride appears in both, it's one ride.

## Steps

1. Find the reviewed week (the one whose `start` is last Monday) and the coming week (today's Monday).
2. Match activities to planned sessions. Trainer rides (`is_trainer`, VirtualRide, or no GPS) are T/AT/B/C/E by duration and structure; outdoor rides follow rule R8. Strength or workout activities count as S, except a push-up test (step 6).
3. Classify the week with R3: `done`, `partial` or `missed`.
4. Check the quality session against R4 with the COROS lap data (target watts = %FTP × the FTP shown on the Dura; if that FTP isn't known, compare laps with each other and with the plan's watts on the page). If no power data exists, say so and don't apply R4.
5. Apply the rules to the coming week, and only the coming week. Later weeks change only through R5, R6 or R13, which shift whole weeks. Respect R10, R11 and the never-move rule for taper and race week.
6. If a new FTP shows up (a Strava ride named or described as an FTP test with a result, or Vincent wrote the number), set `ftp.watts` and `ftp.tested`, and add the test to `metrics.ftp_tests`.
   If a Strava activity in the reviewed week is titled "Push-up test <number>" (any sport, usually a private Workout), add `{"date": "<its local date>", "reps": <number>}` to `metrics.pushup_tests`, kept in date order, unless that date is already there. Take the number from the title only; if there is none, skip it. It is not a training session: leave it out of S, hours and R3.
   Then update the rest of `metrics` for the reviewed week (see "Progress metrics" below).
7. Write the report into `reports[]`:
   ```json
   {
     "week": "<reviewed week start>",
     "date": "<today>",
     "status": "done | partial | missed",
     "summary": "2–3 plain sentences: what happened and what changes.",
     "done": ["Tue · Threshold 2×15 · 61′, blocks at 262 and 259 W", "Sat · MTB 3h10, 1,050 m"],
     "changes": ["Week 6: T2 kept, B2 dropped (bad night noted Thu)"],
     "rules": ["R4", "R7"]
   }
   ```
   If the reviewed week isn't in `weeks[]` (before 2026-11-30, or after the race), change nothing and don't commit. Pre-season and holiday weeks (`type: "flex"`) get a report but are never judged harshly: classify them, note what was done, change nothing unless a rule clearly applies.
8. If the coming week changed, set its `adjusted` to `{ "date": "<today>", "reason": "<one sentence naming the rule>" }` and edit its `sessions` (or `hours`, `notes`). Never invent a session id: only ids in `sessions{}`. An item can carry a `note` (shown on the card) and `min` (planned minutes).
9. Write the coming week's `quote` (see below). Bump `updated` in `plan.json` to today.
10. Put the coming week on the COROS calendar (see below). Do this even when step 1 found no reviewed week to report on, as long as the coming week is in the plan. Write each coming-week session's day into its item as `day` (`"mon"` … `"sun"`): the day you scheduled it on, or for sessions you don't schedule (S, O, L, FTP), the day the defaults below give. If an item already has a `day` (set with Vincent in chat), keep it and schedule on that day. The Today tab reads it.
11. Validate (command below), commit as `Weekly review: week of <date> [release]`, and push to `main`. The `[release]` marker is what makes joan-pi deploy it.

## COROS calendar

The trainer workouts live in Vincent's COROS library, named with the session code first ("T1 Threshold 2×15", "B1 Torque 5×6", "C1 Tempo 90′", "E Easy spin"). They use %FTP targets, which the COROS connector can't read or edit: never create, copy or update them, only schedule them.

- `queryWorkoutLibrary` (cycling, custom), match each trainer session of the coming week by its code prefix, then `scheduleWorkout` on its day. Only T, AT, B, C, E and OPEN sessions; never FTP (built into the Dura), PU, S, O, L, RECON or RACE.
- Vincent trains Tuesday and Thursday midday (60′ ideal, 90′ max) and one weekend day, sometimes both (rule R15). Never put a session on Monday, Wednesday or Friday unless the week's items already say so.
- Default days: quality session (T/AT) Tuesday, torque (B) or easy spin (E) Thursday, long tempo (C) Saturday. A second B/E in the same week goes on Sunday. In a week with an FTP test, the test takes Tuesday, the quality session Thursday, and any B/E Sunday.
- Days for sessions that aren't scheduled (only for their `day` field): PU Monday (it happens at the office break, any day), FTP Tuesday, S Thursday when the week has no B/E and no quality session on Thursday, otherwise Saturday (after the C ride), L and O Saturday (O on Sunday when the week also has L), RECON Saturday. In race week: RACE on race day, E on Tuesday, the two OPEN sessions on the two days before the race.
- `queryTrainingSchedule` for the coming week first: if a session is already there (scheduled by hand or by an earlier run), leave it. Scheduled workouts can't be moved or removed through the connector, so schedule only once the week's adjustments are final, and only the coming week.
- If a session's code isn't in the library yet (later workouts get built as they come up), don't schedule it: add a `changes` line to the report saying "Build <code> <name> in COROS before <day>", so it shows on the plan page.

## Progress metrics

`metrics` feeds the Progress tab. Three series, updated for the reviewed week only, from Strava and COROS data, never estimated. If the data for one isn't there, leave it out for that week rather than guessing.

**Weekly dose**: always, for every reviewed week in `weeks[]` (flex weeks too). Replace the entry if the week is already there.

```json
{ "week": "<reviewed week start>", "hours": 6.4, "climb_m": 1210, "long_km": 48.9, "long_climb_m": 889 }
```

- `hours`: moving time of every ride that week, trainer and outdoor (not walks, hikes or strength), one decimal.
- `climb_m`: summed elevation gain of the outdoor rides.
- `long_km` and `long_climb_m`: the longest outdoor ride's distance and the biggest single-ride elevation gain (they can come from different rides). `0` when there was no outdoor ride.

**Benchmark ride**: the first 25′ of each long tempo session (C1, C2, C3) is ridden in ERG at `metrics.benchmark.watts`.

- While `benchmark.watts` is `null`: when step 6 records the first FTP test done on the Kickr, set `watts` to 60% of it rounded to the nearest 5 W and `set` to today, and add a `changes` line: "Benchmark set to <W> W: put it as a Power target on the warm-up of C1 in COROS". Never change `watts` after that, even when FTP changes: the whole point is that it stays fixed.
- For each C session ridden on the trainer in the reviewed week, read `get_activity_streams` (time, heart_rate, watts, full resolution). It counts only if power in minutes 10–25 stays within ±5 W of `benchmark.watts` for at least 90% of the samples and there is heart rate. If it doesn't count, add nothing and say why in the report's `done` line (no strap, wrong wattage, ERG off).
- `hr`: mean heart rate over minutes 10–25, one decimal.
- `drift`: mean HR over minutes 3–15 of the last tempo block divided by the same window of the first tempo block, minus one, in percent with one decimal. Tempo blocks are the 78–83% steps; use the COROS laps to find them. C3 has a single 60′ tempo block: compare its minutes 3–15 with minutes 48–60. Leave `drift` out if a tempo block was cut short.
- `when`: `"morning"`, `"midday"` or `"evening"` from the start time. `note`: optional, general ("after a bad night", "hot room"), only from Vincent's own words.

```json
{ "date": "2027-01-09", "session": "C1", "watts": 155, "hr": 128.4, "drift": 5.2, "when": "evening" }
```

Append to `benchmark.points`, sorted by date.

**FTP tests**: append each new test to `metrics.ftp_tests` as `{ "date": "<test day>", "watts": 262, "label": "Kickr", "comparable": true }`. Only tests on the Kickr are `comparable`.

## The weekly quote

One original line, written fresh each week and tied to what actually happened or what's coming: the session that went well, the one that got skipped, the weather, the fixie on the trainer, Paris, a baby who doesn't care about FTP. Under 25 words.

- Tone: dry, self-deprecating, a bit punk. Every few weeks lean into bike-messenger spirit: fixies, no brakes, red lights as suggestions, chain grease as a personality, riding in the rain because that's just Tuesday. Not too serious, but it should still make him want to get on the bike.
- Never guilt, never "no excuses" gym-bro lines, never mock a missed week. A missed week gets a line about getting back on, not about failing.
- Write your own lines. No quotes from real people, no song lyrics, no famous slogans.
- Don't repeat an earlier week's joke: read the previous `quote` values first.

Example: "Pros have soigneurs. You have a bottle warmer and a 2×20. Same energy."

## Guardrails

- Facts only from Strava and Vincent's own words. Don't guess how a session felt.
- Short, interrupted nights are his baseline for now. Expect perceived exertion to run about a point higher than the session alone would explain, and don't treat that as a warning sign. R7 is for nights or weeks worse than that baseline, which he'll flag in a description.
- The repo may be public: keep health notes general ("noted feeling unwell", "bad sleep") and never copy his descriptions word for word, name people he rode with, or give start locations.
- If Strava can't be read, add a report with `status` omitted, a summary saying the review couldn't run, change nothing else, and still commit with `[release]` and push.
- Keep the tone flat and useful. No cheerleading, no guilt.
- Don't touch `routines.json` or app files.
- PU (the monthly push-up test, rule R16) comes in as a private Strava Workout titled "Push-up test <reps>". Record it in `metrics.pushup_tests` (step 6) and nowhere else: never count it as a session, judge it, move it or drop it, and don't mention it in reports.

## Validate

```sh
node -e "const p=require('./public/plan.json'),D=['mon','tue','wed','thu','fri','sat','sun'],m=p.metrics;for(const w of p.weeks)for(const i of w.sessions){if(!p.sessions[i.s])throw i.s;if(i.day&&!D.includes(i.day))throw i.day}for(const r of p.reports)if(!p.weeks.find(w=>w.start===r.week))throw r.week;for(const x of m.weeks)if(!p.weeks.find(w=>w.start===x.week)||typeof x.hours!=='number')throw x.week;let t='';for(const b of m.benchmark.points){if(b.date<t||typeof b.hr!=='number'||b.watts!==m.benchmark.watts)throw b.date;t=b.date}for(const f of m.ftp_tests)if(typeof f.watts!=='number')throw f.date;let u='';for(const x of m.pushup_tests){if(!/^\d{4}-\d\d-\d\d$/.test(x.date)||x.date<=u||!Number.isInteger(x.reps))throw x.date;u=x.date}"
```
