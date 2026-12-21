# Netherlands Study Trip — 6–15 September 2027

A standalone, student-facing interactive map, day-by-day itinerary, per-student budget and **About ISS** panel for a 10-day study trip based entirely in The Hague.

**Live site:** <https://netherlands-trip.vercel.app>

## Trip at a glance

- **Dates:** Monday 6 September – Wednesday 15 September 2027 (10 days, 9 nights)
- **Base:** The Hague for all nine nights, budgeted at **$30 per student per night** (allowance, not yet booked)
- **Classes:** ISS, Kortenaerkade 12, on Tuesday 7 – Friday 10 September
- **Mandatory excursions:** Amsterdam (Day 6) and Rotterdam (Day 7)
- **Optional excursions (green):** Day 8 — Leiden half-day **or** Gouda + Kinderdijk; Day 9 — Utrecht, Delft **or** a free day in The Hague. Every option returns to The Hague in the evening.
- **Arrival / departure:** Amsterdam Airport Schiphol on Days 1 and 10
- **Package budget:** **76,956,808 ₫ per student** (≈ **$2,926** at the budget rate of 26,300 ₫/USD) — includes flights, accommodation, meals, transport, tickets, visa, insurance, fees and reserve. Group leader costs are covered separately as **UEB-SITE fees** and are not charged to students.
- **Language & currency:** an **EN / VI** switch in the top bar translates the entire app — interface chrome, map legend, popups, itinerary, budget, About ISS, notes and sources. Currency follows the language automatically: **English shows USD** (`$2,926 per student`) and **Vietnamese shows VND** (`76.956.808 ₫`). There is no separate currency toggle.

## Day plan

| Day | Date | Plan |
|---|---|---|
| 1 | Mon 6 Sep | Land at Schiphol, train to The Hague, check in, supermarket run, orientation walk, welcome dinner |
| 2 | Tue 7 Sep | ISS class day 1; lunch near campus; free evening |
| 3 | Wed 8 Sep | ISS class day 2; after class Binnenhof/Hofvijver exterior, Grote Markt and Passage |
| 4 | Thu 9 Sep | ISS class day 3; optional Mauritshuis visit (ticket not included) |
| 5 | Fri 10 Sep | ISS class day 4; optional group dinner (inside the normal meal allowance) |
| 6 | Sat 11 Sep | **Mandatory:** Amsterdam — Rijksmuseum, Jordaan lunch, one-hour canal cruise |
| 7 | Sun 12 Sep | **Mandatory:** Rotterdam — Markthal, Kijk-Kubus, Erasmusbrug waterfront (Euromast optional) |
| 8 | Mon 13 Sep | **Optional (green):** Leiden half-day **or** Gouda + Kinderdijk; evening back in The Hague |
| 9 | Tue 14 Sep | **Optional (green):** Utrecht, Delft **or** a free day in The Hague; evening back in The Hague |
| 10 | Wed 15 Sep | Check out, train to Schiphol, depart |

## Budget (VND per student, 15 students + 1 lecturer)

Figures are **Budgeted (estimate)** from the 15 December 2026 programme budget (`Copy du tru kinh phi Study Tour Ha Lan ISS x UEB-SITE 151227.xlsx`), not prepaid. The app shows the same breakdown in the original collapsible category-card UI.

| Category | What it covers | VND |
|---|---|---:|
| Flights | Return airfare Hanoi ⇄ Amsterdam, Sep 2027 planning fare (1 stop, taxes/fees included) | 20,313,700 |
| Accommodation | 9 nights × $30 Hague hostel bed — allowance set by the organiser, not yet booked | 7,101,000 |
| Meals & catering | 10 days × $30: breakfast $6, lunch $9, dinner $12, snacks/water $3 | 7,890,000 |
| Transport | Airport train return €22.20; local transport (trams/buses + trips to Amsterdam, Rotterdam, Gouda–Kinderdijk) €127.80 | 4,245,000 |
| Activities & tickets | Rijksmuseum €26.50; canal cruise €20; Kijk-Kubus €3.50; Gouda Cheese Experience €16; Kinderdijk €21 | 2,462,100 |
| Visa & insurance | Schengen visa + service fee €130; travel insurance ~€35 | 4,669,500 |
| **Programme costs** | | **46,681,300** |
| Fees & reserve | Merged into one combined figure; internal breakdown is not displayed in the app | 30,275,508 |
| **Total per student** | | **76,956,808** |

- **FX assumptions:** 1 EUR = 28,300 ₫ and 1 USD = 26,300 ₫ (the budget's planning rates).
- **Per-day totals:** each day carries a pro-rata share of fees and reserve so the 10 day rows sum to 76,956,808 ₫.
- **Not in the total:** group leader travel/accommodation/meals/insurance (covered separately as UEB-SITE fees), airport transfers at home, personal shopping, laundry, drinks beyond the meal allowance, and optional tickets (Mauritshuis, Euromast, Hortus botanicus, Dom Tower, Anne Frank House, Rietveld Schröder House interior, taxis).
- **Optional tickets:** admission to Mauritshuis, Euromast, Hortus botanicus and Dom Tower is not included in the package; buy separately if you choose them.

## Using the site

- **Map:** Clean CARTO Voyager is the default and only base layer; the floating layer switcher was removed. Click any marker or rail line for a 40%-larger card with photos, what you'll do, getting there, meals, what is budgeted, and a link to that day.
  - Mandatory routes are red; **optional suggestions (Leiden, Utrecht) are green** with green dashed markers.
- **About ISS:** the third top-bar option next to Budget opens the same floating panel with ISS documentation: what the International Institute of Social Studies is (part of Erasmus University Rotterdam), a six-photo carousel of the Kortenaerkade 12 campus, quick facts, a history timeline (1952 → today), the core MA in Development Studies curriculum (the three Block 1 courses, elective pathways, 20 EC thesis), ISS programmes, study-tour focus and official iss.nl sources. The `TRIP.iss` data object in `src/index.html` drives the panel.
- **Photos:** 10 photos each for The Hague, Amsterdam and Rotterdam; 4 each for Leiden and Utrecht; 3 for Schiphol; plus **6 ISS campus photos** in a carousel at the top of the About ISS window (47 locally stored, credited Wikimedia Commons photos). City-card photos show 10 at a time.
- **Itinerary:** ten day cards; the optional days (8 and 9) are green cards with green alternative option cards, each with Morning / Afternoon / Evening back in The Hague.
- **Budget:** total hero, programme costs vs fees & reserve, category bars, expandable line items, the day-by-day table, exclusions, notes and photo credits. Fees & reserve appears as one combined flat row (30,275,508 ₫ / $1,151) without showing its internal breakdown. Use **EN / VI** in the top bar; the currency switches with the language (EN → USD, VI → VND).
- **Branding:** the UEB-SITE logo sits in the upper-right corner of the app and switches between the English and Vietnamese lockups with the language toggle (`src/img/uebsite-logo-en.png` / `uebsite-logo-vi.png`).
- **No internet?** The map needs Leaflet and map tiles from the internet. If Leaflet cannot load, the page shows a fallback and the itinerary/budget panels still work.

## Project structure

```
netherlands-trip/
├─ src/
│  ├─ index.html         # the whole app: inline CSS, TRIP data, vanilla JS renderer
│  └─ img/               # 47 local Wikimedia Commons photos (resized, credited)
├─ scripts/
│  ├─ check.mjs          # dependency-free data, budget and asset validator
│  └─ smoke.mjs          # headless Edge/Chrome CDP smoke tests (desktop + mobile)
├─ docs/
│  ├─ research.md        # facts, prices, opening hours, sources
│  ├─ photo-credits.md   # author, licence and source for every photo
│  └─ superpowers/       # approved design spec and implementation plan
└─ README.md
```

There is no `package.json`, bundler or build step. Vercel serves `src/` as static files.

## How to update the trip

Open `src/index.html` and edit the `TRIP` object inside the `//==DATA-START==` … `//==DATA-END==` block. Everything on the page is generated from it.

| To change | Edit |
|---|---|
| A place's story, activities, meals note, budget bullets or tips | `TRIP.places[]` (`summary`, `whatYouDo`, `meals`, `budgeted`, `tips`, `optional`) |
| A day's schedule, title, meals/transport note, alternatives or direct cost | `TRIP.days[]` (`blocks`, `title`, `mealsNote`, `transportNote`, `directVnd`, `optional`, `options`) |
| A budget line | `TRIP.budget.categories[].items[].amountVnd` and the matching `totalVnd` |
| The total | Derived from categories; `directVnd` = programme costs, `topUpVnd` = fees + reserve, `totalVnd` = both. Never edit a displayed total separately. |
| Per-place map budget | `TRIP.places[].budgetVnd` and `transport.roundTripVnd` |
| A photo | Add the file to `src/img/`, update `photos[]` and add a `credits[]` entry |
| About ISS panel content | `TRIP.iss` (`quickFacts`, `what`, `history`, `curriculum`, `programmes`, `tourNote`, `sources`) |
| Vietnamese translation | `VI` dictionary in the data block (key = English source string, value = Vietnamese); `check.mjs` verifies full coverage |
| The trip dates | `startDate`, `endDate`, the day labels and the top-bar date string in `boot()` |

After editing, run both checks and fix anything they report:

```bash
node scripts/check.mjs    # data, budget arithmetic, photo files and credits
node scripts/smoke.mjs    # real browser checks (needs Edge or Chrome and internet)
```

`smoke.mjs` looks for Microsoft Edge first; override the browser path with `TRIPMAPS_EDGE=/path/to/browser`. If you change the itinerary structure, update the smoke expectations too.

### Budget arithmetic rules enforced by `check.mjs`

- Each category's `totalVnd` equals the sum of its items.
- `directVnd` equals the sum of the programme categories (flights, accommodation, meals, transport, activities, visa-insurance) = 46,681,300 ₫.
- `topUpVnd` equals fees + reserve = 30,275,508 ₫; `totalVnd` = 76,956,808 ₫.
- `TRIP.days[].directVnd` sums to `directVnd`; pro-rata day totals (rounded, last row balanced) sum to `totalVnd`.
- `TRIP.places[]` includes 10 photos each for The Hague, Amsterdam and Rotterdam, and the mandatory/optional flags (Leiden and Utrecht optional).
- Photos must be local JPEG files in `src/img/`, at least 20 KB, with a matching `TRIP.credits[]` entry. Remote photo URLs are rejected.
- Group leader cost line items must not appear; the budget must mention them only as **UEB-SITE fees**.

## Local preview

```bash
npx serve src
# or
python -m http.server 8080 --directory src
```

Then open the printed local URL. A local server is needed for the browser tests; opening `src/index.html` directly also works for a quick look.

## Deploy

- **GitHub:** `https://github.com/quangtrandao/netherlands-trip` (branch `main`)
- **Vercel project:** `netherlands-trip` in team `quangtrandao-cmd`, framework `null`, output directory `src/`
- Pushing to `main` triggers a production deployment. No environment variables are required.

The CARTO basemap key embedded in `src/index.html` is public (the same key already visible in the `trip-maps` page source) and is not a secret.

## Photo credits

All photos are stored locally in `src/img/` and were downloaded from Wikimedia Commons (original 23 on 15 December 2026; 18 additional photos for The Hague, Amsterdam and Rotterdam on 21 December 2026). Reuse must keep the author, licence and source link. Licence texts: CC BY / CC BY-SA (creativecommons.org/licenses), CC0 (public domain dedication). The full table lives in [`docs/photo-credits.md`](docs/photo-credits.md) and in the site's Budget panel.

## Assumptions and caveats

- The trip date (6–15 September 2027), the four ISS class days (Tue 7 – Fri 10 Sep) and the day-trip order are planning choices, not confirmed bookings.
- No hostel or neighbourhood has been chosen; the $30/night bed is an organiser-set allowance and may be tight for a September booking. Local directions are anchored on ISS and Den Haag Centraal/HS.
- The ISS programme fee is treated as 0 ₫ in this package scenario (per the budget file); written confirmation from ISS/UEB is still required before approval.
- Airfare is a September 2027 planning fare from Skyscanner; check the exact dates and lock a group fare early.
- Fees & reserve follow the 15 Dec 2026 budget file and should be confirmed with Phòng KH-TC before submission; the app displays only the combined amount.
- All prices and opening hours are estimates checked on 15 December 2026 and can change. Book timed tickets (Rijksmuseum, canal cruise) ahead.
- The map needs internet for Leaflet (cdnjs) and CARTO tiles.
