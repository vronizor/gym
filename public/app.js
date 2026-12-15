const THEME_KEY = "gym:theme";
const PLACE_KEY = "gym:place";
const THEMES = ["auto", "light", "dark"];
const TAGS = { ski: "Ski", posture: "Posture", cycling: "Cycling" };
const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");

let data = null;
let plan = null;
let races = null;

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(c));
  }
  return el;
}

function list(tag, items) {
  return items && items.length ? h(tag, {}, items.map((t) => h("li", {}, t))) : null;
}

function read(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function save(key, value) {
  try { localStorage.setItem(key, value); } catch {}
}

function currentTheme() {
  const t = read(THEME_KEY);
  return THEMES.includes(t) ? t : "auto";
}

function applyTheme(theme) {
  const root = document.documentElement;
  if (theme === "auto") delete root.dataset.theme;
  else root.dataset.theme = theme;
  const dark = theme === "dark" || (theme === "auto" && darkQuery.matches);
  document.querySelector('meta[name="theme-color"]').content = dark ? "#0F1110" : "#F4F4EF";
  const btn = document.getElementById("theme");
  btn.textContent = theme;
  btn.setAttribute("aria-label", `Colour theme: ${theme}. Tap to change.`);
}

function setupTheme() {
  applyTheme(currentTheme());
  document.getElementById("theme").addEventListener("click", () => {
    const next = THEMES[(THEMES.indexOf(currentTheme()) + 1) % THEMES.length];
    save(THEME_KEY, next);
    applyTheme(next);
  });
  darkQuery.addEventListener("change", () => applyTheme(currentTheme()));
}

const places = () => data.places || [];
const placeById = (id) => places().find((p) => p.id === id);
const anywhere = (r) => !r.places || !r.places.length;

function currentPlace() {
  const p = read(PLACE_KEY);
  return placeById(p) ? p : "all";
}

function routinesFor(place) {
  const routines = place === "all" ? data.routines : data.routines.filter((r) => anywhere(r) || r.places.includes(place));
  const ordered = place === "all" ? routines : [...routines.filter((r) => !anywhere(r)), ...routines.filter(anywhere)];
  return [...ordered.filter((r) => r.plan), ...ordered.filter((r) => !r.plan)];
}

function planStamp(routine) {
  if (!routine.plan) return null;
  return h("span", { class: "pl stamp" }, plan ? plan.race.name.replace(/ \d+ km$/, "") : "Plan");
}

function placePills(routine) {
  if (anywhere(routine)) return [h("span", { class: "pl pl-any" }, "Anywhere")];
  return routine.places.map((id) => {
    const p = placeById(id);
    return h("span", { class: `pl hue-${p?.hue || "none"}` }, p?.name || id);
  });
}

function videoLink(ex) {
  if (ex.yt === false) return null;
  const q = ex.yt || `${ex.name} exercise`;
  return h("a", {
    class: "yt",
    href: `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
    target: "_blank",
    rel: "noopener noreferrer",
  }, "Watch on YouTube ↗");
}

function exerciseCard(item, index) {
  const ex = data.exercises[item.ex];
  if (!ex) return h("p", { class: "error" }, `Unknown exercise: ${item.ex}`);
  const tag = item.tag && TAGS[item.tag] ? h("span", { class: `tag tag-${item.tag}` }, TAGS[item.tag]) : null;
  const scale = [
    ex.easier && h("p", {}, h("b", {}, "Easier: "), ex.easier),
    ex.harder && h("p", {}, h("b", {}, "Harder: "), ex.harder),
    ex.alt && h("p", {}, h("b", {}, "Alternative: "), ex.alt),
  ].filter(Boolean);

  return h("details", { class: "card" },
    h("summary", {},
      h("span", { class: "idx" }, item.label || String(index).padStart(2, "0")),
      h("span", { class: "name" }, ex.name, tag),
      h("span", { class: "dose" }, item.dose),
      item.note && h("span", { class: "cue" }, item.note)
    ),
    h("div", { class: "detail" },
      (ex.equipment || ex.yt !== false) && h("div", { class: "kit-row" },
        ex.equipment && h("p", { class: "kit" }, ex.equipment),
        videoLink(ex)),
      ex.setup && h("h3", {}, "Setup"), list("ul", ex.setup),
      ex.movement && h("h3", {}, "Movement"), list("ol", ex.movement),
      ex.cues && h("h3", {}, "Key points"), list("ul", ex.cues),
      scale.length ? h("div", { class: "scale" }, scale) : null
    )
  );
}

const KIND = {
  test: "Test", quality: "Quality", torque: "Torque", long: "Long", "long-mtb": "MTB",
  endurance: "Easy", strength: "Strength", outdoor: "Outdoor", race: "Race",
};

function isoDay(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function addDays(iso, n) {
  const [y, m, d] = iso.split("-").map(Number);
  return isoDay(new Date(y, m - 1, d + n));
}

function shortDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function weekRange(w) {
  return `${shortDate(w.start)} – ${shortDate(addDays(w.start, 6))}`;
}

function currentWeekIndex() {
  const today = isoDay(new Date());
  const i = plan.weeks.findIndex((w) => today >= w.start && today <= addDays(w.start, 6));
  if (i >= 0) return i;
  return today < plan.weeks[0].start ? 0 : plan.weeks.length - 1;
}

function weekTitle(w) {
  return w.n ? `Week ${w.n} · ${w.phase}` : w.phase;
}

function withWatts(target) {
  if (target === "benchmark") {
    const bw = plan.metrics && plan.metrics.benchmark.watts;
    return bw ? `benchmark · ${bw} W` : "benchmark · watts set after the Kickr FTP test";
  }
  const ftp = plan.ftp && plan.ftp.watts;
  const m = ftp && target.match(/(\d+)(?:–(\d+))?%/);
  if (!m || target.includes("→")) return target;
  const lo = Math.round((ftp * m[1]) / 100);
  const hi = m[2] ? Math.round((ftp * m[2]) / 100) : null;
  return `${target} · ${hi ? `${lo}–${hi}` : lo} W`;
}

function reportFor(w) {
  return (plan.reports || []).find((r) => r.week === w.start);
}

function sessionCard(item, index, open = false) {
  const ses = plan.sessions[item.s];
  if (!ses) return h("p", { class: "error" }, `Unknown session: ${item.s}`);
  const kind = KIND[ses.kind] || ses.kind;
  return h("details", { class: "card", open: open || null },
    h("summary", {},
      h("span", { class: "idx" }, String(index).padStart(2, "0")),
      h("span", { class: "name" }, ses.name, h("span", { class: `tag tag-k-${ses.kind}` }, kind)),
      h("span", { class: "dose" }, item.min && ses.kind === "long-mtb" ? `${item.min / 60} h` : ses.dur),
      item.note && h("span", { class: "cue" }, item.note)
    ),
    h("div", { class: "detail" },
      h("p", { class: "kit" }, [ses.where, ses.coros].filter(Boolean).join(" · ")),
      ses.steps && ses.steps.length
        ? h("div", { class: "steps" }, ses.steps.map(([d, t, n]) =>
            h("div", { class: "step" },
              h("span", { class: "step-d" }, d),
              h("span", { class: "step-t" }, withWatts(t)),
              n && h("span", { class: "step-n" }, n))))
        : null,
      list("ul", ses.notes),
      ses.routine && h("a", { class: "yt", href: `#${ses.routine}` }, "Open routine →")
    )
  );
}

function weekBody(w) {
  const rep = reportFor(w);
  return [
    w.quote && h("blockquote", { class: "quote" }, w.quote),
    w.adjusted && h("p", { class: "adjusted" }, h("b", {}, "Adjusted: "), w.adjusted.reason),
    w.sessions.map((it, i) => sessionCard(it, i + 1)),
    w.notes && w.notes.length ? h("ul", { class: "notes week-notes" }, w.notes.map((t) => h("li", {}, t))) : null,
    rep && reportCard(rep, false),
  ];
}

function statusPill(status) {
  return status ? h("span", { class: `st st-${status}` }, status) : null;
}

function reportCard(r, open) {
  return h("details", { class: "card report", open: open || null },
    h("summary", {},
      h("span", { class: "name" }, `Review of ${shortDate(r.week)}`),
      h("span", { class: "dose" }, statusPill(r.status))),
    h("div", { class: "detail" },
      r.summary && h("p", {}, r.summary),
      r.done && r.done.length ? [h("h3", {}, "Done"), list("ul", r.done)] : null,
      r.changes && r.changes.length ? [h("h3", {}, "Changes to the plan"), list("ul", r.changes)] : null,
      r.rules && r.rules.length ? h("p", { class: "kit" }, `Rules applied: ${r.rules.join(", ")}`) : null));
}

function weekCard(w, current) {
  const rep = reportFor(w);
  return h("details", { class: `card week${current ? " week-now" : ""}`, open: current || null },
    h("summary", {},
      h("span", { class: "idx" }, w.n ? String(w.n).padStart(2, "0") : "··"),
      h("span", { class: "name" }, w.focus),
      h("span", { class: "dose" }, rep ? statusPill(rep.status) : w.hours),
      h("span", { class: "cue" }, `${weekRange(w)} · ${w.phase}${w.type === "recovery" ? " · recovery" : ""}`)),
    h("div", { class: "detail" }, weekBody(w)));
}

function renderPlan() {
  document.title = "Plan · tally";
  const i = currentWeekIndex();
  const w = plan.weeks[i];
  const race = plan.race;
  const raceWeek = plan.weeks.findIndex((x) => x.type === "race");
  const toGo = Math.max(0, raceWeek - i);
  document.getElementById("main").replaceChildren(...[
    h("h1", {}, race.name),
    h("div", { class: "stats" },
      h("div", { class: "stat" }, h("b", {}, String(toGo)), h("span", {}, toGo === 1 ? "week to go" : "weeks to go")),
      h("div", { class: "stat" }, h("b", {}, race.climb_m.toLocaleString("en-GB")), h("span", {}, `m up · ${race.km} km`)),
      h("div", { class: "stat" }, h("b", {}, `${plan.ftp.watts} W`), h("span", {}, plan.ftp.tested ? `FTP · ${shortDate(plan.ftp.tested)}` : "FTP · untested"))),
    h("p", { class: "format" }, `${shortDate(race.date)} ${race.date.slice(0, 4)}, ${race.place}. ${race.date_note || ""}`),
    h("details", { class: "card warmup" },
      h("summary", {}, h("span", { class: "name" }, "Course"), h("span", { class: "dose" }, "4 climbs")),
      h("div", { class: "detail" }, h("p", {}, race.profile))),

    h("section", { class: "block" },
      h("h2", { class: "block-title" }, `This week · ${weekRange(w)}`),
      h("div", { class: "week-head" },
        h("span", { class: "week-focus" }, w.focus),
        h("span", { class: "week-meta" }, `${weekTitle(w)} · ${w.hours}`)),
      weekBody(w)),

    h("section", { class: "block" },
      h("h2", { class: "block-title" }, "Coming up"),
      plan.weeks.slice(i + 1).map((x) => weekCard(x, false))),

    i > 0 && h("section", { class: "block" },
      h("h2", { class: "block-title" }, "Done"),
      plan.weeks.slice(0, i).reverse().map((x) => weekCard(x, false))),

    corosCard(),

    h("details", { class: "card kit-card" },
      h("summary", {}, h("span", { class: "name" }, "How the plan adjusts"), h("span", { class: "dose" }, `${plan.rules.length} rules`)),
      h("div", { class: "detail" },
        h("p", { class: "kit" }, "Every Monday morning a review reads Strava, applies these rules to the coming week and writes a report here. Set Perceived Exertion on each Strava activity, and write “bad night” or “sick” in the description when it matters."),
        h("ul", { class: "rules" }, plan.rules.map((r) => h("li", {}, h("b", {}, `${r.id} `), r.text))))),
  ].flat().filter(Boolean));
}

const NOT_SAVED = new Set(["S", "O", "L", "RECON", "RACE", "FTP"]);

function corosCard() {
  const first = {};
  plan.weeks.forEach((w) => w.sessions.forEach((it) => {
    if (!NOT_SAVED.has(it.s) && !(it.s in first)) first[it.s] = w;
  }));
  const ids = Object.keys(first);
  return h("details", { class: "card kit-card" },
    h("summary", {}, h("span", { class: "name" }, "Workouts to save in COROS"), h("span", { class: "dose" }, `${ids.length} workouts`)),
    h("div", { class: "detail" },
      h("ul", { class: "rules" }, ids.map((id) => {
        const ses = plan.sessions[id];
        return h("li", {}, h("b", {}, `${id} `), `${ses.name} · first ${shortDate(first[id].start)}`,
          h("br"), h("span", { class: "kit" }, ses.coros));
      })),
      h("h3", {}, "Setting them up"),
      list("ul", [
        "Name each one with its code first (“T1 Threshold 2×15”) so it's easy to match here and in Strava.",
        "Intensity type %FTP on every step, never Power: %FTP follows the FTP on the Dura, watts don't.",
        "One exception: the 25′ warm-up of the long tempo sessions (C) is Power at the benchmark wattage, so it never moves when FTP changes.",
        "Narrow ranges, about 5% wide: ERG holds a single value inside the range.",
        "Step types: Warm Up, Training, Rest, Cool Down; use Repeat for interval sets.",
        "Torque steps: %FTP target, and put the cadence in the step name (“60 rpm”).",
        "Sprints and open steps: target Not set.",
        "After every FTP test, check the Dura shows the new value before the next session.",
      ])));
}

const YEAR_KEY = "gym:race-year";
const DISC_KEY = "gym:race-disc";
const DISCIPLINES = { mtb: "MTB", gravel: "Gravel", road: "Road" };
const FORMATS = {
  marathon: "Marathon", ultra: "Ultra", "self-supported": "Self-supported",
  endurance: "Endurance", stage: "Stage race", "gran-fondo": "Gran fondo",
};
const STATUS = ["registered", "planned", "maybe", "idea", "done", "skipped"];
const IN = new Set(["planned", "registered", "maybe"]);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function dayNum(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}

function raceYears() {
  const ys = new Set();
  races.events.forEach((e) => Object.keys(e.editions || {}).forEach((y) => ys.add(y)));
  ys.add(String(new Date().getFullYear() + 1));
  return [...ys].sort();
}

function currentYear() {
  const ys = raceYears();
  const saved = read(YEAR_KEY);
  if (ys.includes(saved)) return saved;
  const today = isoDay(new Date());
  const upcoming = ys.find((y) => races.events.some((e) => {
    const ed = e.editions && e.editions[y];
    return ed && ed.date && ed.date >= today;
  }));
  return upcoming || ys[ys.length - 1];
}

function raceEntries(year) {
  return races.events.map((e) => {
    const ed = (e.editions && e.editions[year]) || null;
    const start = ed && ed.date;
    return { e, ed, start, end: ed && (ed.end || ed.date), status: (ed && ed.status) || "idea" };
  });
}

const RUN_UP_DAYS = 14;

function overlaps(a, b) {
  return a.start && b.start && a.start <= b.end && b.start <= a.end;
}

function raceNotes(entry, all) {
  const notes = [];
  const focus = all.find((x) => x.ed && x.ed.focus);
  for (const x of all) {
    if (x === entry || !overlaps(entry, x)) continue;
    if (IN.has(entry.status) || IN.has(x.status)) notes.push(`same weekend as ${x.e.name}`);
  }
  if (focus && focus !== entry && entry.start && IN.has(entry.status)) {
    const days = dayNum(focus.start) - dayNum(entry.end);
    if (days > 0 && days <= RUN_UP_DAYS) notes.push(`${days} days before ${focus.e.name}`);
  }
  return notes;
}

function raceDate(entry) {
  if (!entry.start) return entry.e.month ? `${MONTHS[entry.e.month - 1].toUpperCase()}?` : "TBC";
  const [, m, d] = entry.start.split("-").map(Number);
  return `${entry.ed.approx ? "~" : ""}${d} ${MONTHS[m - 1].toUpperCase()}`;
}

function sortKey(entry, year) {
  if (entry.start) return entry.start;
  if (entry.e.month) return `${year}-${String(entry.e.month).padStart(2, "0")}-32`;
  return "zzzz";
}

function monthOf(entry) {
  if (entry.start) return Number(entry.start.split("-")[1]);
  return entry.e.month || null;
}

function raceCard(entry, all) {
  const { e, ed, status } = entry;
  const notes = raceNotes(entry, all);
  const focus = ed && ed.focus;
  return h("details", { class: `card race st-card-${status}${focus ? " race-focus" : ""}` },
    h("summary", {},
      h("span", { class: "idx race-date" }, raceDate(entry)),
      h("span", { class: "name" }, e.name, h("span", { class: `tag tag-f-${e.format}` }, FORMATS[e.format] || e.format)),
      h("span", { class: "dose" }, focus ? h("span", { class: "pl stamp" }, "Focus") : h("span", { class: `st st-${status}` }, status)),
      h("span", { class: "cue" }, e.place, notes.length ? h("span", { class: "race-note" }, ` · ${notes.join(" · ")}`) : null)),
    h("div", { class: "detail" },
      h("div", { class: "pills race-pills" },
        h("span", { class: "pl" }, DISCIPLINES[e.discipline] || e.discipline),
        h("span", { class: "pl pl-any" }, e.vibe === "indie" ? "Indie" : "Big classic"),
        e.alpine_cup && h("span", { class: "pl hue-teal" }, "Alpine Cup")),
      h("p", { class: "kit" }, [e.usual, ed && ed.approx ? "date estimated from past editions" : null].filter(Boolean).join(" · ")),
      e.distances && e.distances.length ? [h("h3", {}, "Distances"), list("ul", e.distances)] : null,
      ed && ed.distance && h("p", {}, h("b", {}, "Picked: "), ed.distance),
      ed && ed.registration && [h("h3", {}, "Registration"), h("p", {}, ed.registration)],
      e.notes && e.notes.length ? [h("h3", {}, "Notes"), list("ul", e.notes)] : null,
      e.url && h("a", { class: "yt", href: e.url, target: "_blank", rel: "noopener noreferrer" }, "Website ↗")));
}

function weeksTo(iso) {
  return Math.max(0, Math.ceil((dayNum(iso) - dayNum(isoDay(new Date()))) / 7));
}

function renderRaces() {
  document.title = "Races · tally";
  const years = raceYears();
  const year = currentYear();
  const disc = DISCIPLINES[read(DISC_KEY)] ? read(DISC_KEY) : "all";
  const pickYear = (y) => () => { save(YEAR_KEY, y); renderRaces(); };
  const pickDisc = (d) => () => { save(DISC_KEY, d); renderRaces(); };

  const all = raceEntries(year);
  const focus = all.find((x) => x.ed && x.ed.focus);
  const fun = all.filter((x) => x !== focus && (x.status === "planned" || x.status === "registered"));
  const shown = all.filter((x) => disc === "all" || x.e.discipline === disc).sort((a, b) => sortKey(a, year).localeCompare(sortKey(b, year)));
  const counts = STATUS.map((s) => [s, all.filter((x) => x.status === s).length]).filter(([, n]) => n);

  const groups = [];
  for (const x of shown) {
    const m = monthOf(x);
    const label = m ? MONTHS[m - 1] : "Date unknown";
    if (!groups.length || groups[groups.length - 1].label !== label) groups.push({ label, items: [] });
    groups[groups.length - 1].items.push(x);
  }

  document.getElementById("main").replaceChildren(...[
    h("h1", {}, "Races"),
    h("div", { class: "filter race-filter", role: "group", "aria-label": "Year" },
      years.map((y) => h("button", { type: "button", class: "chip", "aria-pressed": String(y === year), onclick: pickYear(y) }, y))),
    focus && h("div", { class: "focus-card" },
      h("span", { class: "tile-kicker" }, `${year} focus`),
      h("span", { class: "focus-name" }, focus.e.name),
      h("span", { class: "tile-meta" }, `${shortDate(focus.start)} · ${weeksTo(focus.start)} weeks to go`),
      fun.length ? h("span", { class: "pills" }, h("span", { class: "pl hue-green" }, `+${fun.length} for fun`)) : null),
    h("p", { class: "format" }, counts.map(([s, n]) => `${n} ${s}`).join(" · ")),
    h("div", { class: "filter race-filter", role: "group", "aria-label": "Discipline" },
      h("button", { type: "button", class: "chip", "aria-pressed": String(disc === "all"), onclick: pickDisc("all") }, "All"),
      Object.entries(DISCIPLINES).map(([k, v]) =>
        h("button", { type: "button", class: "chip", "aria-pressed": String(disc === k), onclick: pickDisc(k) }, v))),

    groups.map((g) => h("section", { class: "block" },
      h("h2", { class: "block-title" }, g.label),
      g.items.map((x) => raceCard(x, all)))),

    h("details", { class: "card kit-card" },
      h("summary", {}, h("span", { class: "name" }, "How to read this"), h("span", { class: "dose" }, "")),
      h("div", { class: "detail" },
        h("p", {}, "One focus race a year gets the serious preparation; the rest are for fun. Small grey notes point out races on the same weekend as one you plan to do, and planned races in the last two weeks before the focus race. Back-to-back weekends are fine."),
        h("p", { class: "kit" }, "A ~ marks dates estimated from past editions. Ask Claude to add a race, change a status or fill in a confirmed date."))),
  ].flat().filter(Boolean));
}

function renderRoutines() {
  document.title = "Routines · tally";
  const place = currentPlace();
  const kit = placeById(place);
  const pick = (id) => () => { save(PLACE_KEY, id); renderRoutines(); };

  document.getElementById("main").replaceChildren(...[
    h("h1", { class: "page-title" }, "Routines"),
    h("div", { class: "filter", role: "group", "aria-label": "Place" },
      h("button", { type: "button", class: "chip", "aria-pressed": String(place === "all"), onclick: pick("all") }, "All"),
      places().map((p) =>
        h("button", { type: "button", class: `chip hue-${p.hue || "none"}`, "aria-pressed": String(place === p.id), onclick: pick(p.id) }, p.name))
    ),
    h("div", { class: "grid" },
      routinesFor(place).map((r) =>
        h("a", { class: "tile", href: `#${r.id}` },
          h("span", { class: "tile-name" }, r.name),
          r.stats && r.stats[0] && h("span", { class: "tile-meta" }, r.stats.slice(0, 2).map(([v]) => v).join(" · ")),
          h("span", { class: "pills" }, planStamp(r), placePills(r))
        ))
    ),
    kit && h("details", { class: "card kit-card" },
      h("summary", {}, h("span", { class: "name" }, `What's at ${kit.name}`), h("span", { class: "dose" }, `${kit.equipment.length} item${kit.equipment.length === 1 ? "" : "s"}`)),
      h("div", { class: "detail" }, list("ul", kit.equipment))),
  ].flat().filter(Boolean));
}

function renderRoutine(routine) {
  document.title = `${routine.name} · tally`;
  let n = 0;
  document.getElementById("main").replaceChildren(...[
    h("a", { class: "back", href: "#routines" }, "← Routines"),
    h("h1", {}, routine.name),
    h("div", { class: "pills hero-pills" }, planStamp(routine), placePills(routine)),
    routine.equipment && h("p", { class: "equip" }, routine.equipment),
    routine.stats && routine.stats.length
      ? h("div", { class: "stats" }, routine.stats.map(([v, l]) => h("div", { class: "stat" }, h("b", {}, v), h("span", {}, l))))
      : null,
    routine.format && h("p", { class: "format" }, routine.format),
    routine.warmup && routine.warmup.length
      ? h("details", { class: "card warmup" },
          h("summary", {}, h("span", { class: "name" }, "Warm-up"), h("span", { class: "dose" }, `${routine.warmup.length} moves`)),
          h("div", { class: "detail" }, list("ul", routine.warmup)))
      : null,
    routine.blocks.map((block) =>
      h("section", { class: "block" },
        h("h2", { class: "block-title" }, block.title),
        block.items.map((item) => exerciseCard(item, ++n)))
    ),
    routine.notes && routine.notes.length ? h("ul", { class: "notes" }, routine.notes.map((t) => h("li", {}, t))) : null,
  ].flat().filter(Boolean));
}

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const DAY_LABEL = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function dayIndexOf(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return (new Date(y, m - 1, d).getDay() + 6) % 7;
}

function sessionDays(w) {
  const out = [];
  const used = {};
  const codes = w.sessions.map((it) => it.s);
  const hasFtp = codes.includes("FTP");
  const hasL = codes.includes("L");
  const isQ = (c) => /^T\d|^AT$/.test(c);
  const isBE = (c) => /^B\d|^E$/.test(c);
  const thuTaken = codes.some(isBE) || (hasFtp && codes.some(isQ));
  const raceDay = w.type === "race" ? dayIndexOf(plan.race.date) : 5;
  let opens = 0;
  for (const it of w.sessions) {
    let d;
    const c = it.s;
    if (it.day && DAYS.includes(it.day)) d = DAYS.indexOf(it.day);
    else if (c === "RACE") d = raceDay;
    else if (c === "OPEN") d = raceDay - 2 + opens++;
    else if (c === "FTP") d = 1;
    else if (c === "PU") d = 0;
    else if (isQ(c)) d = hasFtp ? 3 : 1;
    else if (isBE(c)) d = w.type === "race" ? 1 : used.be || (hasFtp && codes.some(isQ)) ? 6 : 3;
    else if (c === "S") d = thuTaken ? 5 : 3;
    else if (c === "O") d = hasL ? 6 : 5;
    else d = 5;
    if (isBE(c)) used.be = true;
    out.push({ item: it, day: d, usual: !it.day });
  }
  return out;
}

const SVGNS = "http://www.w3.org/2000/svg";
function sv(tag, attrs = {}, ...children) {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(c));
  }
  return el;
}

function chartWidth() {
  const main = document.getElementById("main");
  return Math.max(260, Math.min(main.clientWidth, 640) - 64);
}

function timeAxis(w) {
  const t0 = dayNum(plan.weeks[0].start);
  const t1 = dayNum(plan.race.date);
  return (iso) => ((dayNum(iso) - t0) / (t1 - t0)) * (w - 4) + 2;
}

function monthGrid(X, w, hgt) {
  const out = [];
  const start = plan.weeks[0].start;
  const [y0, m0] = start.split("-").map(Number);
  for (let i = 1; i < 12; i++) {
    const y = y0 + Math.floor((m0 - 1 + i) / 12);
    const m = ((m0 - 1 + i) % 12) + 1;
    const iso = `${y}-${String(m).padStart(2, "0")}-01`;
    if (iso > plan.race.date) break;
    const x = X(iso);
    out.push(sv("line", { class: "ch-grid", x1: x, x2: x, y1: 0, y2: hgt - 16 }),
      x < w - 24 && sv("text", { class: "ch-lab", x: x + 3, y: hgt - 3 }, MONTHS[m - 1]));
  }
  const xr = X(plan.race.date) - 1;
  out.push(sv("line", { class: "ch-race", x1: xr, x2: xr, y1: 0, y2: hgt - 16 }),
    sv("text", { class: "ch-race-lab", x: xr - 3, y: 10, "text-anchor": "end" }, "RACE"));
  return out;
}

function svgBox(w, hgt, label, ...children) {
  return sv("svg", { class: "chart", viewBox: `0 0 ${w} ${hgt}`, width: w, height: hgt, role: "img", "aria-label": label }, children);
}

function rolling(vals, k = 1) {
  return vals.map((_, i) => {
    const win = vals.slice(Math.max(0, i - k), i + k + 1);
    return win.reduce((a, b) => a + b, 0) / win.length;
  });
}

function hrChart(points, w) {
  const hgt = 150;
  const X = timeAxis(w);
  const hrs = points.map((p) => p.hr);
  const lo = Math.floor(Math.min(...hrs) - 5);
  const hi = Math.ceil(Math.max(...hrs) + 5);
  const Y = (v) => ((v - lo) / (hi - lo)) * (hgt - 30) + 8;
  const sm = rolling(hrs);
  const xs = points.map((p) => X(p.date));
  const kids = [monthGrid(X, w, hgt)];
  if (points.length > 1) {
    const up = xs.map((x, i) => `${x.toFixed(1)},${Y(sm[i] - 3).toFixed(1)}`);
    const dn = xs.map((x, i) => `${x.toFixed(1)},${Y(sm[i] + 3).toFixed(1)}`).reverse();
    kids.push(sv("path", { class: "ch-band", d: `M${up.join(" L")} L${dn.join(" L")} Z` }),
      sv("path", { class: "ch-line", d: "M" + xs.map((x, i) => `${x.toFixed(1)},${Y(sm[i]).toFixed(1)}`).join(" L") }));
  }
  points.forEach((p, i) => kids.push(sv("circle", { class: "ch-dot", cx: xs[i], cy: Y(p.hr), r: 3.5 }, sv("title", {}, `${shortDate(p.date)} · ${p.hr} bpm`))));
  [lo + 5, hi - 5].forEach((v) => kids.push(sv("text", { class: "ch-lab", x: 4, y: Y(v) + 3 }, String(Math.round(v)))));
  return svgBox(w, hgt, `Benchmark heart rate, ${points.length} rides`, kids);
}

function driftBars(points, w) {
  const hgt = 56;
  const ps = points.filter((p) => typeof p.drift === "number");
  if (!ps.length) return null;
  const n = Math.max(ps.length, 6);
  const bw = (w - (n - 1) * 6) / n;
  const max = Math.max(8, ...ps.map((p) => p.drift));
  const kids = ps.map((p, i) => {
    const bh = (Math.max(0, p.drift) / max) * (hgt - 14);
    return sv("rect", { class: i === ps.length - 1 ? "ch-bar-now" : "ch-bar", x: i * (bw + 6), y: hgt - 12 - bh, width: bw, height: Math.max(bh, 1), rx: 3 },
      sv("title", {}, `${shortDate(p.date)} · ${p.drift}%`));
  });
  kids.push(sv("text", { class: "ch-lab", x: 0, y: hgt - 1 }, shortDate(ps[0].date)));
  if (ps.length > 1) kids.push(sv("text", { class: "ch-lab", x: (ps.length - 1) * (bw + 6) + bw, y: hgt - 1, "text-anchor": "end" }, shortDate(ps[ps.length - 1].date)));
  return svgBox(w, hgt, "Heart-rate drift per long tempo session", kids);
}

function ftpChart(tests, w) {
  const hgt = 130;
  const X = timeAxis(w);
  const comp = tests.filter((t) => t.comparable && t.date).sort((a, b) => a.date.localeCompare(b.date));
  const ref = tests.filter((t) => !t.comparable);
  const all = tests.map((t) => t.watts);
  const lo = Math.floor((Math.min(...all) - 15) / 10) * 10;
  const hi = Math.ceil((Math.max(...all) + 10) / 10) * 10;
  const Y = (v) => hgt - 18 - ((v - lo) / (hi - lo)) * (hgt - 30);
  const kids = [monthGrid(X, w, hgt)];
  ref.forEach((t) => kids.push(
    sv("line", { class: "ch-ref", x1: 0, x2: w, y1: Y(t.watts), y2: Y(t.watts) }),
    sv("text", { class: "ch-lab", x: 4, y: Y(t.watts) - 5 }, `${t.watts} · ${t.label || ""}, not comparable`)));
  if (comp.length) {
    const today = isoDay(new Date());
    const end = today < plan.race.date ? today : plan.race.date;
    let d = "";
    comp.forEach((t, i) => {
      const x = X(t.date);
      d += i ? ` L${x.toFixed(1)},${Y(comp[i - 1].watts).toFixed(1)} L${x.toFixed(1)},${Y(t.watts).toFixed(1)}` : `M${x.toFixed(1)},${Y(t.watts).toFixed(1)}`;
    });
    const last = comp[comp.length - 1];
    const xe = Math.max(X(last.date), X(end));
    d += ` L${xe.toFixed(1)},${Y(last.watts).toFixed(1)}`;
    kids.push(sv("path", { class: "ch-line", d }));
    comp.forEach((t) => kids.push(
      sv("circle", { class: "ch-dot", cx: X(t.date), cy: Y(t.watts), r: 4.5 }),
      sv("text", { class: "ch-val", x: X(t.date) + 7, y: Y(t.watts) + 14 }, String(t.watts))));
  }
  return svgBox(w, hgt, `FTP tests: ${comp.map((t) => `${t.watts} W`).join(", ") || "none on the Kickr yet"}`, kids);
}

function plannedHours(w) {
  const m = (w.hours || "").match(/(\d+(?:\.\d+)?)(?:\s*–\s*(\d+(?:\.\d+)?))?\s*h/);
  if (!m) return null;
  const lo = Number(m[1]);
  const hi = m[2] ? Number(m[2]) : lo;
  return { lo, hi, mid: (lo + hi) / 2 };
}

function loadChart(w) {
  const hgt = 140;
  const weeks = plan.weeks;
  const n = weeks.length;
  const gap = 2;
  const bw = (w - (n - 1) * gap) / n;
  const done = new Map((plan.metrics.weeks || []).map((x) => [x.week, x]));
  const max = Math.max(9, ...weeks.map((x) => (plannedHours(x) || { hi: 0 }).hi), ...[...done.values()].map((x) => x.hours));
  const Y = (v) => hgt - 18 - (v / max) * (hgt - 30);
  const kids = [];
  weeks.forEach((wk, i) => {
    const x = i * (bw + gap);
    const ph = plannedHours(wk);
    if (ph) kids.push(sv("rect", { class: "ch-plan", x, y: Y(ph.mid), width: bw, height: hgt - 18 - Y(ph.mid), rx: 2 }));
    const a = done.get(wk.start);
    if (a) {
      const rep = reportFor(wk);
      kids.push(sv("rect", { class: `ch-st-${rep && rep.status ? rep.status : "none"}`, x, y: Y(a.hours), width: bw, height: Math.max(hgt - 18 - Y(a.hours), 1), rx: 2 },
        sv("title", {}, `${shortDate(wk.start)} · ${a.hours} h${ph ? ` (plan ${wk.hours.replace("≈", "")})` : ""}`)));
    }
    if (wk.start.slice(8) <= "07") kids.push(sv("text", { class: "ch-lab", x, y: hgt - 3 }, MONTHS[Number(wk.start.slice(5, 7)) - 1]));
  });
  kids.push(sv("text", { class: "ch-race-lab", x: w, y: 10, "text-anchor": "end" }, "RACE"));
  [4, 8].forEach((v) => kids.push(sv("text", { class: "ch-lab", x: w - 2, y: Y(v) - 3, "text-anchor": "end" }, `${v}h`)));
  return svgBox(w, hgt, "Hours ridden per week against the plan", kids);
}

function explain(rows) {
  return h("details", { class: "explain" },
    h("summary", {}, "What this measures"),
    h("dl", {}, rows.map(([k, v]) => [h("dt", {}, k), h("dd", {}, v)])));
}

function bigNumber(v, unit, delta, note) {
  return [
    h("div", { class: "big" }, h("b", {}, v), h("span", { class: "big-unit" }, unit), delta && h("span", { class: "big-delta" }, delta)),
    note && h("p", { class: "big-note" }, note),
  ];
}

function signed(n, unit) {
  const r = Math.round(n * 10) / 10;
  return `${r > 0 ? "+" : r < 0 ? "−" : "±"}${Math.abs(r)} ${unit}`;
}

function benchSummary() {
  const b = plan.metrics.benchmark;
  const ps = b.points || [];
  if (!ps.length) return null;
  const last = ps[ps.length - 1];
  return { last, delta: ps.length > 1 ? last.hr - ps[0].hr : null, since: ps[0].date };
}

function ftpSummary() {
  const comp = plan.metrics.ftp_tests.filter((t) => t.comparable && t.date).sort((a, b) => a.date.localeCompare(b.date));
  if (!comp.length) return null;
  const last = comp[comp.length - 1];
  return { last, delta: comp.length > 1 ? last.watts - comp[0].watts : null, since: comp[0].date, n: comp.length };
}

function doseSummary() {
  const ws = (plan.metrics.weeks || []).slice().sort((a, b) => a.week.localeCompare(b.week)).slice(-4);
  if (!ws.length) return null;
  const avg = ws.reduce((a, x) => a + x.hours, 0) / ws.length;
  const pl = ws.map((x) => plannedHours(plan.weeks.find((w) => w.start === x.week) || {})).filter(Boolean);
  const pavg = pl.length ? pl.reduce((a, x) => a + x.mid, 0) / pl.length : null;
  return { avg, pavg, n: ws.length };
}

function progressBar(label, have, need, fmt) {
  const pct = Math.max(0, Math.min(100, (have / need) * 100));
  return h("div", { class: "pbar" },
    h("div", { class: "pbar-head" }, h("span", {}, label), h("span", { class: "pbar-val" }, `${fmt(have)} / ${fmt(need)}`)),
    h("div", { class: "pbar-track" }, h("div", { class: "pbar-fill", style: `width:${pct.toFixed(0)}%` })));
}

function nextFtpWeek() {
  const today = isoDay(new Date());
  const w = plan.weeks.find((x) => addDays(x.start, 6) >= today && x.sessions.some((it) => it.s === "FTP"));
  return w ? w.start : null;
}

function renderProgress() {
  document.title = "Progress · tally";
  const m = plan.metrics;
  const W = chartWidth();
  const b = m.benchmark;
  const bs = benchSummary();
  const fs = ftpSummary();
  const ds = doseSummary();
  const lastDrift = (b.points || []).filter((p) => typeof p.drift === "number").slice(-1)[0];
  const firstDrift = (b.points || []).find((p) => typeof p.drift === "number");
  const weeks = m.weeks || [];
  const longKm = Math.max(0, ...weeks.map((x) => x.long_km || 0));
  const longClimb = Math.max(0, ...weeks.map((x) => x.long_climb_m || 0));
  const raceDays = Math.max(0, dayNum(plan.race.date) - dayNum(isoDay(new Date())));
  const tests = pushupTests();
  const lastTest = tests[tests.length - 1];
  const todayIso = isoDay(new Date());
  const recent = breakCounts(addDays(todayIso, -27), todayIso);

  document.getElementById("main").replaceChildren(...[
    h("h1", { class: "page-title" }, "Progress"),
    h("p", { class: "format" }, `${raceDays} days to the ${plan.race.name}. Updated by the Monday review, from Strava and COROS.`),

    h("section", { class: "metric" },
      h("h2", { class: "block-title" }, "1 · Aerobic engine"),
      bs ? bigNumber(String(Math.round(bs.last.hr)), `bpm @ ${b.watts} W`, bs.delta != null && signed(Math.round(bs.delta), "bpm since " + shortDate(bs.since)), "Benchmark ride, minutes 10–25")
        : h("p", { class: "empty" }, b.watts
          ? `Benchmark set to ${b.watts} W. The first point comes with the next long tempo session.`
          : "Starts after your first FTP test on the Kickr: the review sets the benchmark wattage (60% of that FTP), then the warm-up of every long tempo session holds it."),
      bs && hrChart(b.points, W),
      lastDrift && h("div", { class: "subrow" },
        h("span", { class: "subrow-k" }, "HR drift"),
        h("span", { class: "subrow-v" }, `${lastDrift.drift}%`),
        h("span", { class: "subrow-n" }, firstDrift !== lastDrift ? `was ${firstDrift.drift}% · under 5% is durable` : "under 5% is durable")),
      lastDrift && driftBars(b.points, W),
      explain([
        ["What", "How hard your heart works to produce the same power. The benchmark is a fixed wattage that never changes, so the only thing that moves is you."],
        ["How", `The first 25′ of every long tempo session is held in ERG at ${b.watts ? `${b.watts} W` : "the benchmark wattage"}. The review averages your heart rate over minutes 10–25 (the first 10 let it settle). Drift compares heart rate in the first and last tempo blocks of the same session, at the same power.`],
        ["Why it shows progress", "As aerobic fitness grows, the heart pumps more blood per beat, so it needs fewer beats for the same work. Lower heart rate means a bigger engine; the chart is drawn upside down so that better is up. Lower drift means you hold the effort longer before it costs more: that's what decides the last hour of a 70 km race."],
        ["What else moves it", "Sleep, heat, caffeine, hydration and time of day: ±2–4 bpm on any given day, the grey band. Read the trend over several rides, never one point. Heavy fatigue can also push HR down; if the line drops while sessions feel harder (RPE up) and FTP stalls, that's tiredness, not fitness."],
      ])),

    h("section", { class: "metric" },
      h("h2", { class: "block-title" }, "2 · Power ceiling"),
      fs ? bigNumber(`${fs.last.watts}`, "W FTP", fs.delta != null && signed(fs.delta, "W since " + shortDate(fs.since)), `Kickr · ${fs.n} test${fs.n === 1 ? "" : "s"} · last ${shortDate(fs.last.date)}`)
        : h("p", { class: "empty" }, nextFtpWeek() ? `No FTP test on the Kickr yet. Next one in the plan: week of ${shortDate(nextFtpWeek())}.` : "No FTP test on the Kickr yet."),
      ftpChart(m.ftp_tests, W),
      explain([
        ["What", "Functional threshold power: roughly the highest power you can hold for about an hour. It's the ceiling the whole plan is scaled from."],
        ["How", "The Dura's built-in FTP test on the Kickr, done a few times in the plan. Only Kickr tests count, always with the same protocol: a different power meter or test gives a different number, so the 2025 value is shown only as a reference line."],
        ["Why it shows progress", "A higher ceiling makes every climb a smaller share of what you can do. The benchmark shows the engine growing between tests; FTP shows the top end moving."],
        ["What else moves it", "Few data points, and each test depends on the day: sleep, motivation, a fan. A change of 5 W or less is within noise."],
      ])),

    h("section", { class: "metric" },
      h("h2", { class: "block-title" }, "3 · Training dose"),
      ds ? bigNumber(ds.avg.toFixed(1), "h/week", ds.pavg != null && `plan ${ds.pavg.toFixed(1)}`, `Average of the last ${ds.n} week${ds.n === 1 ? "" : "s"}, trainer and outdoor`)
        : h("p", { class: "empty" }, "The first week is added by the Monday review."),
      loadChart(W),
      h("div", { class: "legend" },
        h("span", { class: "lg lg-done" }, "Done"), h("span", { class: "lg lg-partial" }, "Partial"),
        h("span", { class: "lg lg-missed" }, "Missed"), h("span", { class: "lg lg-plan" }, "Plan")),
      h("div", { class: "subblock" },
        h("div", { class: "subrow-k" }, "Biggest day so far vs race"),
        progressBar("Longest ride", longKm, plan.race.km, (v) => `${Math.round(v)} km`),
        progressBar("Most climbing in a ride", longClimb, plan.race.climb_m, (v) => `${Math.round(v).toLocaleString("en-GB")} m`)),
      explain([
        ["What", "How much you actually rode each week, against what the plan asked for. Bars are coloured by the Monday review's verdict."],
        ["How", "Moving time of every ride, trainer and outdoor, from Strava. Biggest day uses your outdoor rides' distance and climbing."],
        ["Why it shows progress", "It's the input, not the result: fitness comes from weeks stacked consistently, and gaps show up here first. The biggest-day bars show how close your longest rides get to what the race asks for."],
        ["What it doesn't say", "An hour of threshold and an hour of easy spinning count the same. This is the dose; the two charts above show whether it's working. It's the same idea as Strava's fitness score, without the black box."],
      ])),

    h("section", { class: "metric" },
      h("h2", { class: "block-title" }, "4 · Upper body"),
      lastTest ? bigNumber(String(lastTest.reps), "push-ups", tests.length > 1 && signed(lastTest.reps - tests[0].reps, "since " + shortDate(tests[0].date)), `One max set · last test ${shortDate(lastTest.date)}`)
        : h("p", { class: "empty" }, "No push-up test yet. Log one from the 4 p.m. break card on Today: one max set, once a month."),
      lastTest && pushupChart(tests, W),
      h("div", { class: "subrow" },
        h("span", { class: "subrow-k" }, "4 p.m. breaks"),
        h("span", { class: "subrow-v" }, String(recent.days)),
        h("span", { class: "subrow-n" }, `last 4 weeks · ${recent.push} push-up, ${recent.plank} plank`)),
      explain([
        ["What", "The most clean push-ups you can do in one set, tested once a month, plus how often you joined the office break."],
        ["How", "You log both on the Today tab. They're saved on this phone only, not in Strava, so the Monday review doesn't see them and clearing the browser's data erases them."],
        ["Why it shows progress", "The breaks are the dose, the monthly test is the result. If the breaks keep coming and the number climbs, the office routine is working without any daily bookkeeping."],
        ["What else moves it", "Depth and form: count only reps with the chest a fist's height off the floor and hips in line. A tired day costs a few reps; read the trend, not one test. It says nothing about the bike: it's robustness for long descents and posture, not power."],
      ])),
  ].flat().filter(Boolean));
}

const BREAK_KEY = "gym:breaks";
const PUSHUP_KEY = "gym:pushup-tests";
const BREAK_TYPES = [["push", "Push-ups"], ["plank", "Plank"]];

function readJson(key, fallback) {
  try {
    const v = JSON.parse(read(key));
    return v == null ? fallback : v;
  } catch {
    return fallback;
  }
}

function breakLog() {
  const b = readJson(BREAK_KEY, {});
  return b && typeof b === "object" && !Array.isArray(b) ? b : {};
}

function pushupTests() {
  const t = readJson(PUSHUP_KEY, []);
  if (!Array.isArray(t)) return [];
  return t.filter((x) => x && typeof x.date === "string" && Number.isFinite(x.reps)).sort((a, b) => a.date.localeCompare(b.date));
}

function toggleBreak(type) {
  const b = breakLog();
  const day = isoDay(new Date());
  const set = new Set(b[day] || []);
  if (set.has(type)) set.delete(type);
  else set.add(type);
  if (set.size) b[day] = [...set];
  else delete b[day];
  save(BREAK_KEY, JSON.stringify(b));
}

function saveTest(reps) {
  const today = isoDay(new Date());
  const t = pushupTests().filter((x) => x.date !== today);
  t.push({ date: today, reps });
  save(PUSHUP_KEY, JSON.stringify(t));
}

function breakCounts(from, to) {
  const b = breakLog();
  const days = Object.keys(b).filter((d) => d >= from && d <= to && b[d].length);
  const n = (type) => days.filter((d) => b[d].includes(type)).length;
  return { days: days.length, push: n("push"), plank: n("plank") };
}

function breakGrid(todayIso) {
  const b = breakLog();
  const start = addDays(todayIso, -dayIndexOf(todayIso) - 21);
  return h("div", { class: "brk-grid", role: "img", "aria-label": "Breaks over the last four weeks" },
    Array.from({ length: 28 }, (_, i) => {
      const d = addDays(start, i);
      const t = b[d] || [];
      const kind = t.length === 2 ? "both" : t[0] || "none";
      return h("span", { class: `brk-cell brk-${kind}${d === todayIso ? " brk-today" : ""}${d > todayIso ? " brk-future" : ""}`, title: `${shortDate(d)}${t.length ? " · " + t.join(" + ") : ""}` });
    }));
}

function testRow(todayIso, rerender) {
  const tests = pushupTests();
  const last = tests[tests.length - 1];
  const due = !last || last.date.slice(0, 7) !== todayIso.slice(0, 7);
  const input = h("input", { class: "brk-input", type: "number", inputmode: "numeric", min: "1", max: "300", placeholder: "reps", "aria-label": "Push-ups in one set" });
  const form = h("form", { class: "brk-form", hidden: true, onsubmit: (e) => {
    e.preventDefault();
    const reps = Math.round(Number(input.value));
    if (!Number.isFinite(reps) || reps < 1 || reps > 300) return;
    saveTest(reps);
    rerender();
  } }, h("p", { class: "brk-how" }, "Fresh, after 3′ of arm circles and 5 easy push-ups. One set: chest to a fist's height off the floor, arms locked out, hips in line. Stop at the first rep that breaks form. Same standard every month."),
    h("div", { class: "brk-form-row" }, input, h("button", { class: "pill brk-save", type: "submit" }, "Save")));
  const logBtn = h("button", { class: "brk-log", type: "button", onclick: () => {
    form.hidden = !form.hidden;
    if (!form.hidden) input.focus();
  } }, last && last.date === todayIso ? "Fix today's" : "Log test");
  return h("div", { class: "brk-test" },
    h("div", { class: "subrow" },
      h("span", { class: "subrow-k" }, "Push-up test"),
      last && h("span", { class: "subrow-v" }, String(last.reps)),
      h("span", { class: "subrow-n" }, due
        ? h("span", { class: "brk-due" }, last ? `due · last ${shortDate(last.date)}` : "first one: one max set")
        : `${shortDate(last.date)}${tests.length > 1 ? " · " + signed(last.reps - tests[0].reps, "").trim() : ""}`),
      logBtn),
    form);
}

function breakCard() {
  const todayIso = isoDay(new Date());
  const card = h("section", { class: "brk" });
  const rerender = () => card.replaceWith(breakCard());
  const done = new Set(breakLog()[todayIso] || []);
  const month = breakCounts(`${todayIso.slice(0, 7)}-01`, todayIso);
  card.append(
    h("div", { class: "brk-head" },
      h("span", { class: "tile-kicker" }, "4 p.m. break"),
      h("span", { class: "brk-count" }, `${month.days} this month`)),
    h("div", { class: "brk-buttons" }, BREAK_TYPES.map(([type, label]) =>
      h("button", { class: `pill brk-btn brk-btn-${type}`, type: "button", "aria-pressed": done.has(type) ? "true" : "false",
        onclick: () => { toggleBreak(type); rerender(); } }, done.has(type) ? `✓ ${label}` : label))),
    breakGrid(todayIso),
    h("div", { class: "legend" },
      h("span", { class: "lg brk-lg-push" }, "Push-ups"), h("span", { class: "lg brk-lg-plank" }, "Plank"),
      h("span", { class: "brk-note" }, "Saved on this phone")),
    testRow(todayIso, rerender));
  return card;
}

function pushupChart(all, w) {
  const tests = all.filter((t) => t.date >= plan.weeks[0].start && t.date <= plan.race.date);
  if (!tests.length) return null;
  const hgt = 120;
  const X = timeAxis(w);
  const reps = tests.map((t) => t.reps);
  const lo = Math.max(0, Math.floor((Math.min(...reps) - 5) / 5) * 5);
  const hi = Math.ceil((Math.max(...reps) + 5) / 5) * 5;
  const Y = (v) => hgt - 18 - ((v - lo) / (hi - lo)) * (hgt - 30);
  const kids = [monthGrid(X, w, hgt)];
  if (tests.length > 1) kids.push(sv("path", { class: "ch-line", d: "M" + tests.map((t) => `${X(t.date).toFixed(1)},${Y(t.reps).toFixed(1)}`).join(" L") }));
  tests.forEach((t) => kids.push(
    sv("circle", { class: "ch-dot", cx: X(t.date), cy: Y(t.reps), r: 4.5 }),
    sv("text", { class: "ch-val", x: X(t.date) + 7, y: Y(t.reps) + 14 }, String(t.reps))));
  return svgBox(w, hgt, `Push-up tests: ${reps.join(", ")}`, kids);
}

function miniStat(k, v, d) {
  return h("div", { class: "mini" }, h("span", { class: "mini-k" }, k), h("b", {}, v), h("span", { class: "mini-d" }, d || " "));
}

function renderToday() {
  document.title = "tally";
  const i = currentWeekIndex();
  const w = plan.weeks[i];
  const now = new Date();
  const todayIso = isoDay(now);
  const inWeek = todayIso >= w.start && todayIso <= addDays(w.start, 6);
  const di = inWeek ? dayIndexOf(todayIso) : -1;
  const days = sessionDays(w);
  const todays = days.filter((x) => x.day === di);
  const next = days.filter((x) => x.day > di).sort((a, b) => a.day - b.day)[0];
  const latest = (plan.reports || []).slice(-1)[0];
  const raceDays = Math.max(0, dayNum(plan.race.date) - dayNum(todayIso));
  const bs = benchSummary();
  const fs = ftpSummary();
  const ds = doseSummary();
  const dateLabel = now.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

  document.getElementById("main").replaceChildren(...[
    h("div", { class: "today-head" },
      h("span", { class: "tile-kicker" }, `${dateLabel} · ${weekTitle(w)}`),
      h("span", { class: "countdown" }, `${raceDays} days to ${plan.race.name.replace(/ \d+ km$/, "")}`)),
    h("section", { class: "block today-block" },
      h("h2", { class: "block-title" }, inWeek ? "Today" : "This week"),
      todays.length
        ? todays.map((x, j) => sessionCard(x.item, j + 1, true))
        : h("div", { class: "rest" },
            h("span", { class: "rest-name" }, inWeek ? "Nothing planned today" : w.focus),
            next && h("span", { class: "rest-next" }, `Next: ${plan.sessions[next.item.s].name} · ${DAY_LABEL[next.day]}`))),
    breakCard(),
    h("section", { class: "block" },
      h("h2", { class: "block-title" }, `This week · ${w.hours}`),
      h("div", { class: "strip" }, DAY_LABEL.map((lab, d) => {
        const here = days.filter((x) => x.day === d);
        return h("div", { class: `day${d === di ? " day-now" : ""}` },
          h("span", { class: "day-lab" }, lab),
          h("span", { class: "day-ses" }, here.length ? here.map((x) => x.item.s).join("+") : "·"),
          here.some((x) => /^C\d/.test(x.item.s)) && h("span", { class: "day-dot", title: "Benchmark ride" }));
      })),
      h("p", { class: "strip-note" }, "Days come from the COROS calendar once the Monday review has scheduled them; otherwise the usual ones. The orange dot marks the benchmark ride.")),
    h("a", { class: "glance", href: "#progress" },
      h("span", { class: "glance-head" }, h("span", { class: "tile-kicker" }, "Progress"), h("span", { class: "glance-more" }, "See all →")),
      h("span", { class: "minis" },
        miniStat("Bench HR", bs ? String(Math.round(bs.last.hr)) : "—", bs && bs.delta != null ? signed(Math.round(bs.delta), "bpm") : "not yet"),
        miniStat("FTP", fs ? `${fs.last.watts} W` : "—", fs ? (fs.delta != null ? signed(fs.delta, "W") : shortDate(fs.last.date)) : "untested"),
        miniStat("Hours/wk", ds ? ds.avg.toFixed(1) : "—", ds && ds.pavg != null ? `plan ${ds.pavg.toFixed(1)}` : "not yet"))),
    w.quote && h("blockquote", { class: "quote today-quote" }, w.quote),
    latest && h("section", { class: "block" },
      h("h2", { class: "block-title" }, "Latest review"),
      reportCard(latest, true)),
  ].flat().filter(Boolean));
}

const TABS = ["today", "plan", "progress", "routines", "races"];

function setTab(tab) {
  document.querySelectorAll(".tabs a").forEach((a) => {
    if (a.dataset.tab === tab) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
}

function route() {
  if (!data) return;
  const key = location.hash.slice(1) || "today";
  const routine = data.routines.find((r) => r.id === key);
  let tab = TABS.includes(key) ? key : routine ? "routines" : "today";
  if (!plan && (tab === "today" || tab === "plan" || tab === "progress")) tab = "routines";
  if (!races && tab === "races") tab = "routines";
  if (routine) renderRoutine(routine);
  else ({ today: renderToday, plan: renderPlan, progress: renderProgress, routines: renderRoutines, races: renderRaces })[tab]();
  setTab(tab);
  window.scrollTo(0, 0);
}

function setStatus(fromCache) {
  const offline = fromCache || !navigator.onLine;
  document.getElementById("status").replaceChildren(
    offline ? h("span", { class: "offline" }, "OFFLINE · ") : "",
    `routines updated ${data.updated}`,
    plan ? ` · plan updated ${plan.updated}` : "",
    races ? ` · races updated ${races.updated}` : ""
  );
}

async function loadPlan() {
  try {
    const res = await fetch("plan.json", { cache: "no-cache" });
    if (res.ok) plan = await res.json();
  } catch {}
}

async function loadRaces() {
  try {
    const res = await fetch("races.json", { cache: "no-cache" });
    if (res.ok) races = await res.json();
  } catch {}
}

async function load() {
  try {
    const [res] = await Promise.all([fetch("routines.json", { cache: "no-cache" }), loadPlan(), loadRaces()]);
    if (!res.ok) throw new Error(res.status);
    data = await res.json();
    route();
    setStatus(res.headers.get("x-gym-cache") === "1");
  } catch {
    document.getElementById("main").replaceChildren(
      h("p", { class: "error" }, "Couldn't load routines. Open the page once while connected so it can save an offline copy.")
    );
  }
}

let wakeLock = null;
function setupWake() {
  if (!("wakeLock" in navigator)) return;
  const btn = document.getElementById("wake");
  btn.hidden = false;
  const sync = () => btn.setAttribute("aria-pressed", wakeLock ? "true" : "false");
  const acquire = async () => {
    try {
      wakeLock = await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release", () => {
        if (document.visibilityState === "visible") { wakeLock = null; sync(); }
      });
    } catch {
      wakeLock = null;
    }
  };
  btn.addEventListener("click", async () => {
    if (wakeLock) {
      const lock = wakeLock;
      wakeLock = null;
      await lock.release();
    } else {
      await acquire();
    }
    sync();
  });
  document.addEventListener("visibilitychange", async () => {
    if (wakeLock && document.visibilityState === "visible") {
      await acquire();
      sync();
    }
  });
}

window.addEventListener("hashchange", route);
let resizeTimer = null;
let lastWidth = window.innerWidth;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (window.innerWidth === lastWidth) return;
    lastWidth = window.innerWidth;
    if (location.hash !== "#progress" || !plan) return;
    const open = [...document.querySelectorAll(".explain")].map((d) => d.open);
    renderProgress();
    document.querySelectorAll(".explain").forEach((d, i) => { if (open[i]) d.open = true; });
  }, 200);
});
window.addEventListener("online", () => data && setStatus(false));
window.addEventListener("offline", () => data && setStatus(true));

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

setupTheme();
setupWake();
load();
