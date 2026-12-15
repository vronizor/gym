# tally

Training hub for the phone: today's session, the MB Race plan, progress, routines with exercise how-tos and a race calendar. Installable, works offline, with light, dark, and auto themes. Static files served by nginx on joan-pi, reachable on the tailnet only.

## Layout

```
public/
  routines.json        all content: routines + exercise library
  plan.json            MB Race training plan, weekly reports
  races.json           race calendar: events and their yearly editions
  index.html app.js style.css
  sw.js                offline cache
  manifest.webmanifest icon.svg icon-*.png
docs/weekly-review.md  procedure for the Monday review task
compose.yaml           nginx, public/ mounted read-only
nginx.conf
```

## Deploy on the Pi

```sh
cd ~ && git clone git@github.com:vronizor/gym.git && cd gym
docker compose up -d
sudo tailscale serve --service=svc:gym --https=443 127.0.0.1:8050
```

Approve the `svc:gym` service in the Tailscale admin console if it asks, then open `https://gym.<tailnet>.ts.net`.

Updates: `git pull`. No rebuild or restart needed, since `public/` is mounted.

To pick up pushed routine changes without SSHing in, add a cron entry (`crontab -e`):

```
*/15 * * * * cd ~/gym && git pull -q --ff-only
```

## Fonts

Inter Tight and JetBrains Mono (variable, Latin subset) are self-hosted in `public/fonts/` under the SIL Open Font License, so they work offline.

## Offline

`sw.js` caches the whole app on first visit.

- `routines.json` is network-first with a 3 s timeout, falling back to the cached copy. A routine edit shows up on the next load while online.
- The rest of the app is served from cache and refreshed in the background, so app changes show up on the second load.

The footer says "Offline" when it is showing the saved copy.

Install it from the browser menu with *Add to Home Screen*. On iOS this matters: Safari can clear storage for sites that aren't installed, but not for installed ones.

## Editing routines

Everything lives in `public/routines.json`.

- `places[]`: `id`, `name`, `hue` (blue, orange, red, teal, green or pink), `equipment[]`. The home screen filters routines by place and lists that place's kit.
- `routines[]`: `id`, `name`, `places` (place ids; omit for anywhere), `equipment` (where and with what), `stats` (three `[value, label]` tiles), `format`, `warmup[]`, `blocks[].items[]` (`ex`, `dose`, optional `label`, `tag`, `note`), `notes[]`.
- `exercises{}`: keyed by id, with `name`, `equipment`, `setup[]`, `movement[]`, `cues[]`, `easier`, `harder`, `alt`.
- Tags: `ski`, `posture`, `cycling`.

Bump `updated` when content changes. Bump `VERSION` in `sw.js` when you change app files (not needed for routine edits).

## 4 p.m. break

The Today tab has a ticker for the office break: tap Push-ups or Plank to mark today, tap again to undo. Below it, the last four weeks. The ticker lives in the phone's localStorage only (`gym:breaks`) and is lost if the browser's site data is cleared. The monthly push-up test goes on Strava as a private Workout titled "Push-up test <reps>"; the Monday review stores it in `plan.json` and the Upper body card on Progress charts it.

## Training plan

`#plan` shows the MB Race plan from `public/plan.json`: this week's sessions with %FTP targets and watts, the coming weeks, past weeks with their review status, and the adjustment rules. A scheduled Claude task runs every Monday morning, reads Strava, applies the rules to the coming week, writes a report, and pushes a `[release]` commit to `main`. See `docs/weekly-review.md`.

## Race calendar

`#races` lists the races in `public/races.json` for a chosen year, grouped by month and filterable by discipline. Each race has a status per year (idea, maybe, planned, registered, done, skipped). One race per year can be the focus (`focus: true`); the rest are for fun. The page only adds small notes for races on the same weekend and planned races just before the focus race. Dates marked `~` are estimates from past editions. Add races or change statuses by asking Claude.
