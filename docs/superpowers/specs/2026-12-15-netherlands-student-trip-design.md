# Netherlands student study trip — design

Date: 2026-12-15
Status: approved (2026-12-15)
Project: `netherlands-trip` (standalone GitHub repo + Vercel project)

## Intent

Build a standalone, student-facing interactive map and budget guide for a 10-day
study trip to the Netherlands, based entirely in The Hague.

The trip is for students attending classes at the International Institute of
Social Studies (ISS) in The Hague. The site is shared directly with students, so
it is separate from the owner's family `trip-maps` project: no family trips, no
journey toggle, and no Vietnamese translation layer are exposed.

## Trip at a glance

- **Dates:** Monday 6 September to Wednesday 15 September 2027 (10 days, 9 nights).
- **Base:** one accommodation in The Hague for all nine nights, budgeted at
  **$30 per student per night**. No hotel changes.
- **Classes:** four ISS class days, Tuesday 7 to Friday 10 September 2027.
- **Excursions:** Amsterdam (full day), Rotterdam (full day), Leiden (half day,
  then back to The Hague for free time), Utrecht (full day).
- **Arrival and departure:** Monday 6 September and Wednesday 15 September are
  kept clear for landing, transferring, and leaving via Amsterdam Airport
  Schiphol.
- **Keukenhof replacement:** Keukenhof Gardens is closed in September. Leiden is
  the approved substitute for the half-day excursion (Hortus botanicus, canals,
  windmills), with the afternoon and evening free in The Hague.
- **Audience:** students on the trip, reading in English. Tone is practical,
  warm, and concise.

### Day-by-day shape

| Day | Date | Plan |
|---|---|---|
| 1 | Mon 6 Sep | Land at Schiphol, train to The Hague, check in, supermarket run, orientation walk, welcome dinner |
| 2 | Tue 7 Sep | ISS class day 1; lunch near campus; afternoon/evening free |
| 3 | Wed 8 Sep | ISS class day 2; after class, The Hague old centre walk (Binnenhof exterior, Grote Markt) |
| 4 | Thu 9 Sep | ISS class day 3; optional Mauritshuis late afternoon/evening |
| 5 | Fri 10 Sep | ISS class day 4; free evening; optional group dinner |
| 6 | Sat 11 Sep | Day trip to Amsterdam by train |
| 7 | Sun 12 Sep | Day trip to Rotterdam by train |
| 8 | Mon 13 Sep | Half-day Leiden: morning train, Hortus botanicus and canal walk, lunch; back in The Hague for free afternoon/evening |
| 9 | Tue 14 Sep | Day trip to Utrecht by train |
| 10 | Wed 15 Sep | Check out, train to Schiphol, depart |

The day-trip order puts the four class days in one uninterrupted block, keeps
Utrecht on a weekday, and gives Leiden a Monday morning (quieter than the
weekend, with Hortus open daily in September). Amsterdam and Rotterdam fall on
the weekend, when Dutch Sunday trading and museum hours are at their most
reliable.

## Goals

1. One interactive Leaflet map with The Hague as the home marker, four excursion
   markers, and Schiphol as the arrival/departure marker.
2. Every marker opens a photo carousel and a practical card: what to do, when,
   how to get there, what it costs, and what is included.
3. A day-by-day itinerary panel covering all ten days, linked to the map.
4. A transparent per-student budget panel covering accommodation, all meals and
   catering, local and intercity transport, attraction tickets, and a
   contingency. Every line is traceable to an assumption.
5. Photos stored in the repository and credited, not hotlinked, so the shared
   site keeps working if a remote image changes.
6. Deployed as a public, standalone Vercel project, with its own GitHub repo and
   no dependency on `trip-maps`.

## Non-goals

- No journey toggle, family trip content, Vietnamese bilingual layer, or VND
  conversion.
- No booking engine, payments, account system, live prices, or live FX.
- No international flight booking. Flights, visa fees, travel insurance, and
  personal shopping are outside the ground-budget total; one clearly separated
  "flight allowance" reference line may be shown if a verifiable September fare
  estimate is available, and must not be counted in the total.
- No hotel or hostel reservation is made by this project. Accommodation is a
  budget line set by the owner at $30 per student per night, not a confirmed
  booking.
- No claims that a ticket, opening time, or price is guaranteed. Researched
  facts carry a "checked" date and a short "prices are estimates" note.

## Approaches considered

| Approach | Trade-off | Decision |
|---|---|---|
| **A — Standalone static single-file Leaflet app** (same scaffold as `trip-maps`) | Proven, zero build step, fast to deploy, easy to host on Vercel; richer budget/Itinerary panels need careful vanilla-JS work | **Chosen** |
| B — React/Vite SPA | More component structure and animation freedom; heavier toolchain, more files, diverges from the owner's existing map workflow | Rejected |
| C — Add the Netherlands to `trip-maps` | No new project; but exposes family trips and breaks the "share only with students" requirement | Rejected |

## Architecture (Option A)

- New repository `quangtrandao/netherlands-trip`, branch `main`.
- New Vercel project `netherlands-trip`, output directory `src/`, no framework
  or build command.
- Same static stack as `trip-maps`: one `src/index.html` containing CSS, data,
  and renderer; Leaflet 1.9.4 from CDN; local photos in `src/img/`.
- `scripts/check.mjs`: dependency-free Node validator for trip data, budget
  arithmetic, referenced routes/photos, and required content.
- `scripts/smoke.mjs`: headless browser smoke test for map boot, markers,
  day-trip lines, popups, itinerary panel, budget panel, and mobile layout.
- `README.md`: project purpose, structure, how to update content, how to run
  checks, deployment notes, and photo credits.

### Page layout

A full-viewport Leaflet map forms the canvas. The visual language stays close
to `trip-maps`: white floating pills, soft shadows, clean CARTO Voyager tiles,
English text only. A Dutch orange accent (`#e8590c`) is used sparingly for the
home marker, active states, and budget highlights.

- **Top bar (floating):** trip title pill ("Netherlands · Study Trip"), dates
  pill ("6–15 Sep 2027 · 9 nights in The Hague"), a two-button view switch
  (`Itinerary` / `Budget`), and a compact total-budget pill
  (`$1,081 / student`).
- **Map:** The Hague home marker, four excursion markers, Schiphol marker;
  rail polylines from The Hague to each excursion and to/from Schiphol. Day
  trips are dashed; airport transfers are dotted; no driving-route lookup is
  needed. Base-layer control (CARTO Voyager, CARTO Positron, OpenStreetMap)
  stays top-right below the bar. No journey toggle and no stay selector are
  shown; the base never changes.
- **Legend (bottom-left desktop, collapsible on mobile):** transport families,
  dashed = excursion, dotted = airport transfer, plus FX and "prices are
  estimates, checked December 2026".
- **Side panel (right, slides in):** `Itinerary` and `Budget` share one
  slide-in panel. On desktop it is roughly 420 px wide; on phones it becomes a
  bottom sheet covering about 70% of the screen. A close button and Escape key
  dismiss it. The map remains interactive while the panel is open.
- **Marker popups:** photo carousel (swipe/drag/arrows, counter, broken-image
  fallback to "No picture yet"), name and badge (`BASE`, `FULL DAY`,
  `HALF DAY`, `AIRPORT`), one-line summary, "What you'll do", "Getting there"
  (mode, minutes each way, round-trip cost), "Meals" (budget note), "Included
  costs" line, and a "See Day N" link that opens the itinerary at that day.
- **Itinerary panel:** ten day cards in order. Each shows day number/date,
  title and location, time blocks (morning / afternoon / evening), meals note,
  transport note, and that day's budget total. "Show on map" focuses the
  relevant marker and opens its popup. Class days show the ISS block first.
- **Budget panel:** total per student, category bars, expandable line items,
  per-day mini table, what is included/excluded, and fixed FX assumption. A
  "per student" label is always visible. No editable inputs; figures are
  static, reviewed content.

### Data model

One `TRIP` object inside the data block:

```js
const TRIP = {
  title, subtitle, startDate: "2027-09-06", endDate: "2027-09-15",
  base: "The Hague", nights: 9, studentsLabel: "per student",
  fx: { EUR: 1.0754, asOf: "14/12/2026" }, // USD per EUR, ECB reference rate via Frankfurter
  places: [{
    id, name, region, kind: "base" | "full" | "half" | "airport",
    ll: [lat, lng], days: [1, 8], photos: ["img/..."],
    summary, whatYouDo: [ "...", "..." ],
    transport: { label, mode, minutes, roundTripUsd, note } | null,
    meals: "...", budgeted: [ "...", "..." ],
    budgetUsd: 0,                          // stop-level total for map card
    freeTime: "..." | null,
    tips: [ "...", "..." ]
  }],
  days: [{
    n: 1, date: "Mon 6 Sep", placeId: "the-hague", title,
    blocks: [{ when: "Morning", text }, ...],
    mealsNote, transportNote, budgetUsd
  }],
  rail: { "The Hague>Amsterdam": [[lat,lng], ...], ... },
  budget: {
    categories: [{
      key, label, items: [{ label, detail, amountUsd, perDay? }], totalUsd
    }],
    subtotalUsd, contingencyUsd, totalUsd,
    exclusions: [ "...", "..." ],
    notes: [ "...", "..." ]
  },
  credits: [{ file, title, author, license, sourceUrl }]
};
```

`MODES` and `FAMILIES` classify transport and assign colours per family. Only
modes used by this trip are listed in the legend.

### Budget model

All figures are **USD per student**. EUR prices are converted at a fixed rate
recorded in `TRIP.fx` (`1 EUR = 1.0754 USD`, rate dated 14/12/2026, shown in the
UI). **Research wins over the earlier planning target:** line items are built
from researched 2026–27 prices and reasonable allowances, and the headline
total is derived from them. The earlier $1,120 and $1,065 figures were
pre-research targets; the researched total is **$1,081**. (During Task 1
research the Mauritshuis €4 rate was found to be EU-residents-only, so the
standard €21 ticket is budgeted, and the Dom Tower guided staircase tour is
€15.50.) `check.mjs` enforces arithmetic, not a hard-coded total, and any later
price edit updates every displayed total automatically. A changed total is
reported to the owner in the final summary.

| Category | Line items and assumptions | Total |
|---|---|---:|
| Accommodation | 9 nights × $30, one Hague hostel bed budget set by owner (unbooked) | $270 |
| Meals and catering | 10 days × $42: breakfast $7, lunch $12, dinner $19, snacks/water $4. Welcome dinner and the Day 5 dinner are ordinary meals inside this allowance, not extra events. Self-catered/supermarket breakfasts assumed. | $420 |
| Transport | Schiphol return train: 2 × €11.10 = $24. The Hague local transit (tram/bus for ISS access and Scheveningen, ~10 single rides): $25. Amsterdam: return train 2 × €15.30 = $33 + $10 local = $43. Rotterdam: return train 2 × €6.20 = $13 + $9 local = $22. Leiden: return train 2 × €4.90 = $11, walkable, no local transit. Utrecht: return train 2 × €14.70 = $32 + $6 local = $38. | $163 |
| Activities and tickets | The Hague: Mauritshuis standard adult €21 = $23 (the €4 after-4pm rate is EU-residents-only, so it is an optional tip, not counted). Amsterdam: Rijksmuseum 2027 adult €26.50 = $29 + 1-hour canal cruise €20 = $22. Rotterdam: Euromast general €17.50 = $19 + Kijk-Kubus €3.50 = $4. Leiden: Hortus botanicus adult €14.75 = $16. Utrecht: Dom Tower regular guided staircase tour adult €15.50 = $17. | $130 |
| Contingency | 10% of the four categories above, rounded to the dollar | $98 |
| **Total ground budget** | **Excludes international flights, visa, insurance, personal shopping and optional extras** | **$1,081** |

**What "budgeted" means.** Every dollar figure is a per-student planning
estimate of what the student will spend. Nothing is prepaid, reserved, or
booked by this guide except where a future update explicitly says so. Cards and
the budget panel use the label **"Budgeted (estimate)"** or **"In the
estimate"**, never a bare "Included" that could be read as "already paid for".
The ISS classes are the programme's own activity and carry no ticket price.

**Optional spending.** Planned group activities listed above are inside the
total. Optional extras (Anne Frank House, additional museums, drinks, souvenirs,
extra snacks or taxis) are outside the total and are mentioned only as
"optional, not in total". The 10% contingency is a cushion inside the total, not
an instruction to spend it.

The check script enforces: every category total equals the sum of its items;
subtotal equals the sum of categories; contingency equals 10% of subtotal
(rounded to the dollar); total equals subtotal + contingency; the per-day
`budgetUsd` values sum to the total. Budget items carry `amountUsd`; where a
local-currency source exists, the `detail` string states the EUR figure and the
conversion.

### Pinned research facts (checked 2026-12-15)

These are the values the build uses unless a later official fetch changes them;
if a value changes, update this table and the data block together.

| Fact | Value | Source |
|---|---|---|
| Keukenhof 2027 season (why Leiden substitutes) | 18 Mar – 9 May 2027 | keukenhof.nl |
| Schiphol Airport ↔ Den Haag | 36 min; from €11.10 one way | ns.nl route page |
| Den Haag → Amsterdam Centraal | 55 min; from €15.30 one way | ns.nl route page |
| Den Haag HS ↔ Rotterdam | 21 min; from €6.20 one way | ns.nl route page |
| Den Haag HS ↔ Leiden | 13 min; from €4.90 one way | ns.nl route page |
| Utrecht ↔ Den Haag | 41 min; from €14.70 one way | ns.nl route page |
| Rijksmuseum, 2027 adult | €26.50 | rijksmuseum.nl |
| Mauritshuis, 2026 adult / after 4pm | €21 / €4 (16:00–18:00 daily, **EU residents only**, ticket office 16:00–17:30) | mauritshuis.nl |
| Euromast general admission | €17.50 | euromast.nl |
| Kijk-Kubus (Cube Houses) | €3.50 adult; open daily 11:00–17:00 (official site banner is stale; check before visit) | kubuswoning.nl |
| Hortus botanicus Leiden adult | €14.75 (online €13.50); 9:00–18:00 through 20 Sep | hortusleiden.nl / universiteitleiden.nl |
| Dom Tower regular guided staircase tour adult | €15.50 (a legacy "stairs" table shows €13.50; budget the higher current tour price); open daily 10:00–17:00 | domtoren.nl |
| Amsterdam 1-hour canal cruise | about €17–20 (budget €20) | iamsterdam.com / lovers.nl |
| ISS visiting address | Kortenaerkade 12, 2518 AX The Hague | iss.nl / eur.nl |
| Meal allowance | $42/day ≈ €39: breakfast $7, lunch $12, dinner $19, snacks/water $4; budget-traveller food estimates around €32/day plus room for sit-down group meals | thesavvybackpacker.com / neverendingfootsteps.com |
| EUR → USD | 1.0754 on 14/12/2026 | Frankfurter / ECB reference rate |

Fares are "from" prices for standard second-class tickets; budgets use the
published starting fare and label all transport figures as estimates. Before
publishing, re-check each price and opening day; cards must not schedule a
ticketed site when it is closed.

### Accommodation and local orientation

No specific hostel or neighbourhood has been selected. The design therefore
anchors all local guidance on two fixed points: **ISS, Kortenaerkade 12** (class
days) and **Den Haag Centraal** (main day-trip departure point; some trains to
Rotterdam and Leiden also stop at Den Haag HS, a short walk/tram from ISS).
The accommodation line is described as "Hague hostel bed, budgeted at
$30/night — not yet booked", with a note that the exact tram/bus route to ISS
depends on the final address. No guessed street, hostel name, or walking time
from a non-existent booking is shown.

### Map geometry

The Hague coordinates are centred on the ISS / city centre. Hand-drawn approximate
NS rail chains connect The Hague to:

- Schiphol Airport (airport transfer, dotted, neutral/dark line)
- Amsterdam Centraal (dashed, intercity red)
- Rotterdam Centraal (dashed, intercity red)
- Leiden Centraal (dashed, intercity red)
- Utrecht Centraal (dashed, intercity red)

Local tram/metro legs are described in cards and transport notes, not drawn as
separate long polylines. The map fits bounds of all six places with padding.
Clicking a station marker or route opens that destination's popup. Routes carry
tooltips (mode, time each way, round-trip estimate) and clickable line popups
reusing the destination card.

### Photos and credits

- 3–4 photos per destination (The Hague, Amsterdam, Rotterdam, Leiden, Utrecht,
  Schiphol; optionally the ISS building), downloaded at about 1000–1200 px wide
  as compressed JPEG/WebP files in `src/img/`.
- Source: Wikimedia Commons only, choosing freely licensed images (CC0, CC BY,
  CC BY-SA, or public domain). Each file's author, licence, and Commons page URL
  are recorded in `TRIP.credits` and listed in the README plus an in-app
  "Photo credits" expandable section in the Itinerary panel (or a footer link).
- Every downloaded file is opened/checked as a valid image; every URL is
  fetched and confirmed before committing. No hotlinking in production.

### Research standard

Before writing content, use webfetch/web search against official or primary
sources for opening hours, transport times, and prices, in this order:

1. Keukenhof season dates (to justify/explain the Leiden substitution in the
   notes; Keukenhof is not an active stop).
2. NS train journey times and standard second-class fares for Schiphol–The
   Hague, The Hague–Amsterdam/Rotterdam/Leiden/Utrecht.
3. ISS address and public transport access (Kortenaer­kade 12, The Hague).
4. Mauritshuis, Rijksmuseum, canal cruise, Euromast, Cube Houses, Hortus
   botanicus Leiden, Dom Tower/Utrecht site hours and standard adult prices.
5. Typical budget meal prices in the Netherlands to support the $42/day meal
   allowance, plus one or two concrete cheap-eats suggestions per destination.

Where official prices are not published or pages change, keep the budget
estimate and label it "estimate" with the checked date. Do not invent exact
prices. Each place card's `whatYouDo` and tips must reflect researched hours
(e.g. don't schedule a ticketed site on a day it is closed).

### Validator (`scripts/check.mjs`)

Dependency-free Node checks:

- required top-level fields and ISO dates; 10 days (n = 1..10), 9 nights;
- unique place ids; every place has 2+ local photos that exist and are non-empty
  image files; every credit references an existing photo file and has author,
  licence, and source URL;
- every day has a valid placeId and non-empty blocks;
- rail keys resolve for every excursion and airport link;
- every transport mode is in `MODES` and its family in `FAMILIES`;
- budget arithmetic as described above; per-day totals sum to total; and the
  script prints the derived per-student total so a price edit is visible even
  when all arithmetic still balances (the total is never hard-coded in the
  validator);
- no hotlinked `http(s)` photo URLs in `photos`.

### Smoke test (`scripts/smoke.mjs`)

Using headless Edge/Chrome or Playwright, start a local static server and check:

- page boots with map, title, dates, 6 markers, 5 routes (4 day trips + airport);
- no page errors; no failed local images;
- clicking The Hague marker opens its popup with photos, activities, meals, and
  budget; carousel next changes the counter;
- opening Itinerary shows 10 day cards; "Show on map" on Leiden focuses Leiden;
- opening Budget shows the grand total and category totals matching the data;
- selecting Amsterdam or Utrecht day-trip line opens destination details;
- mobile (390×844) viewport: top bar wraps without covering the map controls,
  panel opens as bottom sheet, close button works, and no horizontal overflow.

## Deployment

- Create GitHub repo `quangtrandao/netherlands-trip` (public, default branch
  `main`), commit the app and docs, push.
- Create Vercel project `netherlands-trip` in team
  `team_7A3YkZ3knwGaMAThTYxdEimE` (slug `quangtrandao-cmd`), linked to the repo,
  with output directory `src/`.
- Production URL checked in a browser without Vercel authentication. If team
  deployment protection blocks anonymous access, disable it for this project's
  production deployment (or use the team's supported public setting) so students
  can open the link.
- Add `?day=8` deep links? **Builder's call:** not required; only the panel and
  popup links are needed. URLs stay clean.

## Risks and mitigations

- **Budget is an estimate.** Accommodation at $30 is owner-set, not a quoted
  group rate; prices and hours change. Every line says "estimate" and carries a
  checked date; the UI explains what is excluded.
- **Opening-hours drift.** Major attractions may alter hours for 2027. Cards
  show "check before you go" tips and avoid tight dependencies on evening hours.
- **Photo licensing.** Only freely licensed Commons files with recorded author
  and licence are downloaded; credits are visible in-app and in README.
- **Rainy Dutch September.** Each outdoor day has a short indoor fallback in
  its tips (museum, covered market, church, or café).
- **Crowds.** Amsterdam on Saturday is busy; the card recommends an early train
  and pre-booked Rijksmuseum/canal slots.
- **Leaflet CDN dependency.** Same as existing `trip-maps`; smoke tests catch
  boot failures. Cloudflare CDN is used for Leaflet 1.9.4.

## Builder's calls (settled without asking)

- English-only; no language toggle.
- Top bar uses `Itinerary` and `Budget` buttons; no mode switch between map and
  panels, because the map remains visible underneath.
- No flight cost is included in the total. If the research finds a solid
  September 2027 Hanoi–Amsterdam return estimate, show it only as a clearly
  labelled "not included" reference note, never in arithmetic.
- No hotel or neighbourhood is named as booked; the accommodation line says
  "Hague hostel bed, budgeted at $30/night — not yet booked", and local guidance
  is anchored on ISS and Den Haag Centraal/HS only.
- "Budgeted (estimate)" is the wording used for everything counted in the
  total; "included" is avoided on cards so no student thinks the organiser has
  already paid.
- Researched line items determine the headline total ($1,081 at design time);
  optional extras are outside the total and explicitly labelled as such.
- Day 4 Mauritshuis uses the standard €21 adult ticket; the €4 EU-residents-only
  after-4pm rate is mentioned only as an optional saving. Day 5 dinner uses the
  normal daily meal allowance, not an extra line.
- Use `Intercity` (red) for NS trains; local transport is described in text
  unless a separate icon/legend entry is needed.
- Purple/green/etc. families unused by this trip are omitted from the legend.
- Panel content is generated from `TRIP` data, not hard-coded HTML.
- One CSS file inline in `index.html`, consistent with the existing scaffold.
