# Netherlands Student Trip Website — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and deploy a standalone, student-facing interactive map and budget guide for a 10-day Netherlands study trip based in The Hague (6–15 September 2027).

**Architecture:** One static `src/index.html` (inline CSS, data and vanilla JS) plus local photos, validated by a dependency-free Node script and tested in headless Edge over CDP. A GitHub repo feeds a new Vercel project serving `src/`.

**Tech Stack:** HTML/CSS/vanilla JS, Leaflet 1.9.4 (CDN), CARTO/OSM tiles, Node 24 (validator and CDP smoke test), GitHub + Vercel.

**Spec:** `docs/superpowers/specs/2026-12-15-netherlands-student-trip-design.md`

## Global Constraints

- Dates: Mon 6 Sep – Wed 15 Sep 2027; 10 days, 9 nights; all nights in The Hague at $30/student/night.
- Classes: ISS, Kortenaer­kade 12, on Tue 7 – Fri 10 Sep. Excursions: Amsterdam Day 6, Rotterdam Day 7, Leiden half-day Day 8 (free afternoon/evening in The Hague), Utrecht Day 9. Airport days: Day 1 and Day 10.
- English only; no journey toggle, no Vietnamese, no family trip content.
- Budget in USD per student, FX `1 EUR = 1.0754 USD` dated 14/12/2026. Category totals: accommodation $270, meals $420, transport $163, activities $130, subtotal $983, contingency $98, **total $1,081**. Per-day budgets: `[92,85,85,110,85,183,128,114,140,59]`. (Task 1 research raised The Hague activities to $23 using the standard Mauritshuis €21 ticket and Utrecht activities to $17 using the €15.50 Dom Tower guided tour; the €4 Mauritshuis rate is EU-residents-only and is only an optional tip.)
- Wording: use "Budgeted (estimate)" / "In the estimate"; never a bare "Included" implying prepayment. International flights, visa, insurance, personal shopping and optional extras are excluded.
- No named hostel or neighbourhood; anchor local guidance on ISS and Den Haag Centraal/HS. Accommodation is "not yet booked".
- Photos: local files only in `src/img/`, Wikimedia Commons, freely licensed, every file credited with author, licence, source URL. No `http(s)` URLs in `photos`.
- Colors: NS Intercity `#d6336c`, Airport train `#7048e8`, Dutch orange accent `#e8590c`. Base map: CARTO Voyager default, plus CARTO Positron and OSM.
- Do not hard-code the $1,081 total in the validator or renderer; derive all totals from line items. Research/source prices may be updated in `TRIP` and every displayed total must follow.

## Review Focus

1. **Edited budget line leaves stale totals:** changing any `amountUsd` or per-day value must either update every derived total or make `scripts/check.mjs` fail; no hard-coded "$1,081" in renderer markup.
2. **Photo failure or missing credit:** a missing/empty/corrupt image file or credit must fail validation; in the browser a failed carousel image must degrade to "No picture yet" without breaking carousel arrows.
3. **Repeated/rapid panel and marker interaction:** opening Itinerary and Budget alternately, clicking "Show on map" repeatedly, or pressing Escape must leave exactly one panel state, no duplicate cards or listeners, and a focused marker popup.
4. **Mobile/touch layout:** at 390×844 the top bar must not cover Leaflet zoom/layer controls, the panel must open as a reachable bottom sheet, carousels must still arrow/drag, and the page must have no horizontal overflow.
5. **Leaflet CDN or tile failure:** if the Leaflet script fails to load, the page must still show title, itinerary and budget panels and a readable map fallback — not a blank screen; tile failures must still show markers and routes on the map background.

---

### Task 1: Repository scaffold, research dossier, and photo assets

**Files:**
- Create: `.gitignore`, `src/img/` (18+ images), `docs/research.md`, `docs/photo-credits.md`
- Keep: `docs/superpowers/specs/2026-12-15-netherlands-student-trip-design.md`, this plan

**Interfaces:**
- Produces: image files named `src/img/<place-id>-<n>.jpg` for place ids `the-hague`, `amsterdam`, `rotterdam`, `leiden`, `utrecht`, `schiphol` (at least 3 each); `docs/research.md` pinned facts; `docs/photo-credits.md` one row per image.

- [ ] **Step 1: Initialise the working tree and folders**

Run `git init -b main` in `netherlands-trip/` and set local identity (`open code <dev@local>`). Create `src/img/`, `scripts/`, `docs/`. Add `.gitignore` with `node_modules/`, `.vercel/`, and temp files. Do not create product HTML yet.

- [ ] **Step 2: Research and record facts**

Use webfetch/web search to confirm and expand the pinned facts table in the spec: ISS address, NS train times/fares, museum/ticket prices and opening days, Hortus September hours, and typical meal prices (breakfast/lunch/dinner/snack) for the $42/day allowance. Write `docs/research.md` with each fact, value, source URL, and checked date `2026-12-15`. If an official 2027 price differs from the spec, update the spec's pin table and use the new value.

- [ ] **Step 3: Download and verify Commons photos**

For each of the six place ids, choose 3–4 freely licensed Wikimedia Commons images (landmark/street/food variety), download via the Commons `Special:FilePath` endpoint or original upload URL at about 1000–1200 px wide, save as `.jpg`, and confirm each file opens as a valid JPEG. Record title, author, licence, and Commons page URL in `docs/photo-credits.md`.

- [ ] **Step 4: Verify assets**

Run a Node one-liner or PowerShell check that confirms:
- exactly six place prefixes exist with at least 3 images each;
- every `src/img/*.jpg` starts with JPEG magic bytes `FF D8 FF` and is larger than 20 KB;
- `docs/photo-credits.md` has a row for every image file.
Expected: PASS, 18+ files, no missing credits.

- [ ] **Step 5: Commit**

```bash
git add .gitignore docs src/img
git commit -m "chore: scaffold netherlands trip and add researched photo assets"
```

---

### Task 2: Data block and validator

**Files:**
- Create: `src/index.html` (shell with `//==DATA-START==` … `//==DATA-END==` only for now), `scripts/check.mjs`

**Interfaces:**
- Produces the data block consumed by the renderer:
  - `CK`, `TILES{voyager,positron,osm}`, `FAMILIES{intercity,airport}`, `MODES{"Intercity train","Airport train"}`, `TRIP`.
  - `TRIP.title`, `subtitle`, `startDate`, `endDate`, `base`, `nights`, `fx{EUR,asOf}`, `places[]`, `days[]`, `rail{}`, `budget{}`, `credits[]`.
  - Place ids and kinds: `the-hague` (base), `amsterdam` (full), `rotterdam` (full), `leiden` (half), `utrecht` (full), `schiphol` (airport).
  - Rail keys: `"The Hague>Schiphol"`, `"The Hague>Amsterdam"`, `"The Hague>Rotterdam"`, `"The Hague>Leiden"`, `"The Hague>Utrecht"`.

- [ ] **Step 1: Write the failing validator**

Create `scripts/check.mjs` (plain Node, no deps) that reads `src/index.html`, extracts `//==DATA-START==`…`//==DATA-END==`, evaluates it in a `new Function`, and asserts the checks listed in the spec's Validator section. Include exact assertions:
- total ground budget equals sum of category totals; each category total equals sum of items; subtotal = categories sum; contingency = `Math.round(subtotal * 0.10)`; total = subtotal + contingency; `days.reduce(budgetUsd)` equals total;
- `days.length === 10`, `days[n-1].n === n`, `TRIP.nights === 9`, every day's `placeId` is valid;
- photos: every place has 2+ photos, each resolves to an existing file under `src/img/`, starts with JPEG magic bytes, size > 20 KB, and has a matching `credits[]` entry (file, title, author, licence, sourceUrl); reject any `http(s)` photo URL;
- every rail key exists with at least 2 coordinate pairs; every transport mode is in `MODES` and family in `FAMILIES`;
- print `PASS ... total $1081` when valid; exit code 1 with one line per problem otherwise.

Run: `node scripts/check.mjs`. Expected: FAIL because data block/TRIP is missing.

- [ ] **Step 2: Add the data block**

Create `src/index.html` with the data block (temporary minimal body). Populate `TRIP` with:
- All six places with researched summaries, `whatYouDo` (3–5 bullets), `meals`, `budgeted[]`, `tips[]`, 3+ photos, coordinates, kind, days, and `budgetUsd`: the-hague 48, amsterdam 94, rotterdam 45, leiden 27, utrecht 55, schiphol 24 (transport + tickets; sum $293 = transport $163 + activities $130).
- Transport objects: The Hague `null`; Amsterdam `{mode:"Intercity train", label:"NS Intercity to Amsterdam Centraal", minutes:55, roundTripUsd:43, note:"$33 return train + $10 local transit"}`; Rotterdam `{mode:"Intercity train", label:"NS Intercity to Rotterdam Centraal", minutes:25, roundTripUsd:22, note:"$13 return train from Den Haag HS + $9 local transit"}`; Leiden `{mode:"Intercity train", label:"NS Intercity to Leiden Centraal", minutes:13, roundTripUsd:11, note:"$11 return train from Den Haag HS; town is walkable"}`; Utrecht `{mode:"Intercity train", label:"NS Intercity to Utrecht Centraal", minutes:41, roundTripUsd:38, note:"$32 return train + $6 local transit"}`; Schiphol `{mode:"Airport train", label:"NS train to Amsterdam Airport Schiphol", minutes:36, roundTripUsd:24, note:"2 × €11.10 = $24 return"}`.
- Ten `days[]` with the spec's day-by-day shape, practical time blocks, `mealsNote`, `transportNote`, and `budgetUsd` `[92,85,85,110,85,183,128,114,140,59]`. Day 1 placeId `the-hague` (arrival via Schiphol noted in blocks), Day 6 `amsterdam`, Day 7 `rotterdam`, Day 8 `leiden` (afternoon/evening free in The Hague in blocks), Day 9 `utrecht`, Day 10 `schiphol`.
- `rail` approximate station-chain polylines for all five keys. Use realistic coordinates from the stations (Den Haag Centraal/HS, Leiden Centraal, Schiphol, Amsterdam Centraal, Rotterdam Centraal, Utrecht Centraal) with 4–8 intermediate points on the plausible rail corridor.
- `budget.categories` with items summing exactly to: accommodation 270 (one item: 9 nights × $30, not yet booked); meals 420 (four items, 10 days each: breakfast 70, lunch 120, dinner 190, snacks/water 40); transport 163 (airport return 24, Hague local 25, Amsterdam 43, Rotterdam 22, Leiden 11, Utrecht 38); activities 130 (The Hague 23, Amsterdam 51, Rotterdam 23, Leiden 16, Utrecht 17). `subtotalUsd` 983, `contingencyUsd` 98, `totalUsd` 1081, plus `exclusions[]` and `notes[]` explaining "budgeted, not prepaid", flights excluded, optional extras outside total, and 2027 "check before you go".
- `credits[]` matching all images from Task 1.

- [ ] **Step 3: Run validator**

Run: `node scripts/check.mjs`. Expected: PASS, total `$1081`. Fix data until it passes.

- [ ] **Step 4: Commit**

```bash
git add src/index.html scripts/check.mjs
git commit -m "feat: add Netherlands trip data and budget validator"
```

---

### Task 3: Map, routes, popups and photo carousel

**Files:**
- Modify: `src/index.html`
- Create: `scripts/smoke.mjs`

**Interfaces:**
- Renderer functions in `src/index.html`: `usd(n:number):string`, `carHTML(list:string[]):string`, `wireCar(root:Element, list:string[]):void`, `placeCard(p:Place):HTMLElement`, `legTip(p:Place):string`, `mountMap():L.Map`, `focusPlace(id:string, open?:boolean):void`, `window.tripImgFail(img:HTMLImageElement):void`.
- DOM: `#map`, `#bar`, `#title`, `#dates`, `#view-itin`, `#view-budget`, `#total-pill`, `#panel`, `#panel-close`, `#panel-body`.
- Smoke helper exports `assert(cond,label)` and `withBrowser(fn)`; browser path override `TRIPMAPS_EDGE`.

- [ ] **Step 1: Write the failing smoke test**

Adapt the headless-Edge CDP harness from `trip-maps/scripts/smoke.mjs` into `scripts/smoke.mjs` with a local static server for `src/`. Initial cases:
- page loads; `#title` contains "Netherlands" and `#dates` contains "6–15 Sep 2027"; no page exceptions;
- `document.querySelectorAll('#map .stop').length === 6`; `.leaflet-interactive` polyline count ≥ 5; Leaflet container and at least one tile layer present;
- every marker popup can be opened by clicking it; The Hague popup contains photos, "What you'll do", "Budgeted (estimate)", and `$35`; clicking `.nx` changes `.ct` from `1/3` to `2/3`; `window.tripImgFail` on all images shows "No picture yet";
- all local `<img>` complete with `naturalWidth > 0`; no failed requests to local images.

Do not test the `See Day N` panel link here; Task 4 owns it.

Run: `node scripts/smoke.mjs`. Expected: FAIL (no renderer yet).

- [ ] **Step 2: Build top bar shell and map styles**

Add top bar pills with title/dates/view buttons/total pill, `#map`, panel shell (hidden), inline CSS implementing the visual language: system/Inter-like sans via system-ui stack, 14px base, white floating pills, 10px radius, soft shadow, orange accent, popup width 280px, carousel 140px, `.stop` home marker 22px orange border, day-trip 15px gray marker, airport 15px purple marker, `.lbl` bold white halo labels, `.ct`, `.nv/.pv/.nx`, `.vi` not needed, `.legend`. Add Google Fonts `<link>` for `"Bricolage Grotesque"` (display) and `"Inter"` (UI) with system-ui fallback; no layout may depend on font load. Include Leaflet 1.9.4 CSS/JS CDN links as in `trip-maps`.

- [ ] **Step 3: Implement map, routes, popups and carousel**

Implement:
- `TILES` layers and `L.control.layers` top-right (CARTO Voyager default, Positron, OSM); CARTO key copied from the existing public `trip-maps` page.
- Markers for all six places, `divIcon` circles by kind, permanent labels, `focusPlace(id, open=true)` opens popup + pans and sets `.hl` on the marker; store markers in a local Map.
- Polylines from The Hague to each excursion and Schiphol using `TRIP.rail`; day trips dashed `"8 8"`; airport dotted `"2 9"`; colors from `FAMILIES`/`MODES`; click or hover tooltip; clicking a route opens the destination card.
- `placeCard(p)`: carousel (photos + prev/next + counter + drag/swipe + failing-image guard), badge (`BASE`, `FULL DAY`, `HALF DAY`, `AIRPORT`), name/region, summary, "What you'll do" bullets, "Getting there" row (or base note), "Meals" note, "Budgeted (estimate)" with `usd(p.budgetUsd)` and concise qualifier, tips, and a button `See Day N` calling `window.__openDay(dayN)`; The Hague card mentions `$270` accommodation + `$420` meals for the whole trip and that the bed is not yet booked.
- Legend: two line families, "Dashed = day trip · Dotted = airport transfer", FX line, "Prices are estimates · checked Dec 2026".
- Boot guard: if `window.L` is unavailable, put a visible "Map couldn't load (internet needed). Itinerary and budget are still available." fallback inside `#map`, and continue initialising top bar/panels; wrap `mountMap` errors the same way. Total pill text set from `TRIP.budget.totalUsd` via `usd()`.
- Fit bounds of all six places with padding. Zoom control and layer control must sit below the top bar on desktop.

- [ ] **Step 4: Run smoke and validator**

Run: `node scripts/check.mjs`; Expected PASS.
Run: `node scripts/smoke.mjs`; Expected PASS for map/marker/popup/carousel checks except panel-dependent tests deferred to Task 4 (keep them skipped/known until Task 4 adds panel).

- [ ] **Step 5: Commit**

```bash
git add src/index.html scripts/smoke.mjs
git commit -m "feat: render Netherlands map, rail routes and destination cards"
```

---

### Task 4: Itinerary and Budget panels

**Files:**
- Modify: `src/index.html`, `scripts/smoke.mjs`

**Interfaces:**
- Functions: `openPanel(view:"itinerary"|"budget", opts?):void`, `closePanel():void`, `renderItinerary():string`, `renderBudget():string`, `window.__openDay(n:number):void` (opens itinerary panel, scrolls `.day-card[data-day="n"]` into view and highlights).
- DOM added: `#panel.open`, `#panel-body`, `.day-card[data-day]`, `.day-btn[data-day]`, `.budget-total`, `.budget-cat[data-cat]`, `.budget-day-table`.

- [ ] **Step 1: Extend smoke tests (failing)**

Add assertions:
- Click `#view-itin` → `#panel` has class `open`, `aria-hidden="false"`, exactly 10 `.day-card` elements, first contains "Day 1" and "Mon 6 Sep", Day 8 contains "Leiden" and "free";
- Click `#view-budget` → panel shows `.budget-total` text `$1,081`; category totals text matches `$270`, `$420`, `$163`, `$115`, `$97`; 10 budget day rows whose values sum to 1065; panel contains "not prepaid", "Flights", "Contingency";
- Clicking `.day-btn[data-day="8"]` (Show on map) closes the panel, opens Leiden's marker popup, and `#panel-body` is not duplicated; clicking `#view-itin` again still has exactly 10 cards;
- `window.__openDay(8)` from Leiden popup opens Itinerary with Day 8 highlighted;
- Escape closes the panel; clicking `#panel-close` closes it; panel can be toggled from both buttons repeatedly without duplicated IDs;
- Block the Leaflet CDN using CDP `Network.setBlockedURLs(["*cdnjs.cloudflare.com*"])`, reload, and assert `#view-budget` still opens and shows `$1,081`, and `#map` shows the fallback text.

Run: `node scripts/smoke.mjs`. Expected: new panel assertions FAIL.

- [ ] **Step 2: Implement panel rendering and interactions**

- Itinerary cards from `TRIP.days`: `Day N · date`, title, place pill, time-block list, meals note, transport note, `usd(budgetUsd)` day total, and "Show on map" button that calls `closePanel()` then `focusPlace(day.placeId, true)`.
- Budget panel: header "Ground budget per student" + total; category bars/list with each category total and item detail rows (collapsible `<details>` per category, first open); per-day totals table; assumptions/FX block ("1 EUR = 1.0754 USD · 14 Dec 2026"); exclusions; "Budgeted, not prepaid" note; optional "not in total" references.
- `openPanel(view)` renders only the selected view into `#panel-body` (replace, not append), updates `aria-pressed` on the two view buttons, shows close button, sets focus to panel heading; `closePanel()` removes `.open`, sets `aria-hidden="true"`, and returns focus to the triggering button if sensible. Escape listener on document; clicking map does not close automatically unless panel is open? (Builder's call: keep panel open while map is used; close button/Escape only.)
- `window.__openDay(n)` calls `openPanel("itinerary")`, scrolls the card into view, adds `.flash` for 1.5s.
- Remove all transient highlight classes on repeated calls. No duplicate IDs.

- [ ] **Step 3: Run tests**

Run: `node scripts/smoke.mjs`. Expected: all PASS. Run `node scripts/check.mjs`. Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add src/index.html scripts/smoke.mjs
git commit -m "feat: add itinerary and budget panels with cross-links"
```

---

### Task 5: Responsive layout, accessibility and final polish

**Files:**
- Modify: `src/index.html`, `scripts/smoke.mjs`

**Interfaces:**
- CSS breakpoints: desktop default; `@media (max-width: 760px)` bottom-sheet panel (max-height 72vh, bottom 0, full width minus 8px, rounded top corners), top bar wrapping, legend collapsed by default as a toggle button, popup max-width `min(300px, calc(100vw - 36px))`.
- Accessibility: `aria-label` on icon buttons, visible `:focus-visible` outlines, buttons are real `<button>` elements, popups reachable by Enter/Space on markers (Leaflet default keyboard), adequate contrast, `prefers-reduced-motion` disables non-essential transitions.

- [ ] **Step 1: Add mobile smoke assertions (failing)**

Use CDP `Emulation.setDeviceMetricsOverride` at 390×844, reload, and assert:
- `document.documentElement.scrollWidth <= 390`;
- top bar's bottom edge is above `.leaflet-top.leaflet-right` top edge (or controls moved below bar) and no element overlaps `.leaflet-control-zoom` by more than 2px;
- opening Itinerary shows panel as bottom sheet (`getBoundingClientRect().top > 150`, bottom within 2px of 844), close button in viewport and clickable;
- opening Leiden popup keeps its content within viewport width; carousel next button works;
- legend toggle button collapses/expands.

Run: `node scripts/smoke.mjs`. Expected: mobile assertions FAIL.

- [ ] **Step 2: Implement responsive CSS and a11y fixes**

Add media queries, panel transitions, legend toggle, focus-visible styling, aria attributes, and `prefers-reduced-motion`. Ensure body `overflow:hidden` for map but panel scrolls internally. Adjust top bar padding/gaps and Leaflet control offset via CSS variable or repositioning (`top: 118px` on desktop when bar wraps; on mobile compute from bar height or place controls bottom-right). Keep map interactive and legible.

- [ ] **Step 3: Visual browser check**

Open the local page in a real browser at desktop (1280×900) and mobile (390×844) widths; take screenshots, check top bar spacing, font loading, marker labels, popup layout, panel layout, budget table readability, and no clipped text. Fix visual issues. Keep screenshots in a temp folder outside the repo.

- [ ] **Step 4: Run both suites + commit**

Run: `node scripts/check.mjs` and `node scripts/smoke.mjs`. Expected: all PASS.
Commit:

```bash
git add src/index.html scripts/smoke.mjs
git commit -m "fix: polish responsive layout and accessibility"
```

---

### Task 6: README, GitHub repo, Vercel deployment and live verification

**Files:**
- Create: `README.md`, updated photo credits in README, `vercel.json` if needed
- Modify: remote GitHub repo and Vercel project

**Interfaces:**
- Repo: `quangtrandao/netherlands-trip`, branch `main`.
- Vercel: project `netherlands-trip`, team `team_7A3YkZ3knwGaMAThTYxdEimE`; output directory `src/`; production URL recorded in README.

- [ ] **Step 1: Write README**

Document purpose, trip summary, structure, how to update a price/itinerary day in `TRIP` inside `src/index.html`, how to run `node scripts/check.mjs` and `node scripts/smoke.mjs`, deployment instructions, budget assumptions/exclusions, photo credits table, and the fact that accommodation is an unbooked $30/night allowance.

- [ ] **Step 2: Create GitHub repo and push**

Use GitHub MCP `create_repository` for `quangtrandao/netherlands-trip` (public, no auto-init) then push all local commits. If local `git push` lacks credentials, use GitHub MCP `push_files` for the full tree and verify the remote `main` tree matches. Confirm the repo exists and is public.

- [ ] **Step 3: Create and deploy Vercel project**

Create Vercel project linked to `quangtrandao/netherlands-trip` in team `team_7A3YkZ3knwGaMAThTYxdEimE` with project name `netherlands-trip`, framework null, output directory `src`. If Git-link creation fails, deploy the built tree directly with `create_deployment` (target production) and then link the repo if possible. Wait for deployment state `READY`; inspect build logs if it fails.

- [ ] **Step 4: Verify public student access**

Check the production URL in a browser without Vercel login (or via anonymous webfetch/headless Edge): title shows "Netherlands", 6 markers, 10 day cards, total `$1,081`, no console errors. If deployment protection redirects to Vercel SSO, change the project's protection setting or use the public production alias so the link loads anonymously. Record the final URL in README and commit/push.

- [ ] **Step 5: Final checks and commit**

Run `node scripts/check.mjs` and `node scripts/smoke.mjs` locally once more against final files; Expected PASS. Confirm `git status` clean and remote main has the final README URL. Report the live URL, budget total, itinerary summary, test results, and any assumptions to the owner.
