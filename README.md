# Netherlands Study Trip — 6–15 September 2027

A standalone, student-facing interactive map, day-by-day itinerary and per-student budget for a 10-day study trip based entirely in The Hague.

**Live site:** <https://netherlands-trip.vercel.app>

## Trip at a glance

- **Dates:** Monday 6 September – Wednesday 15 September 2027 (10 days, 9 nights)
- **Base:** The Hague for all nine nights, budgeted at **$30 per student per night** (allowance, not yet booked)
- **Classes:** ISS, Kortenaerkade 12, on Tuesday 7 – Friday 10 September
- **Excursions:** Amsterdam (Day 6), Rotterdam (Day 7), Leiden half-day then free afternoon in The Hague (Day 8), Utrecht (Day 9)
- **Arrival / departure:** Amsterdam Airport Schiphol on Days 1 and 10
- **Ground budget:** **$1,081 per student** (international flights excluded)

Keukenhof Gardens is closed in September (2027 season: 18 March – 9 May), so **Leiden** is the half-day excursion: Hortus botanicus, Rapenburg and Molen De Valk, then back to The Hague for free time.

## Day plan

| Day | Date | Plan |
|---|---|---|
| 1 | Mon 6 Sep | Land at Schiphol, train to The Hague, check in, supermarket run, orientation walk, welcome dinner |
| 2 | Tue 7 Sep | ISS class day 1; lunch near campus; free evening |
| 3 | Wed 8 Sep | ISS class day 2; after class Binnenhof/Hofvijver exterior, Grote Markt and Passage |
| 4 | Thu 9 Sep | ISS class day 3; Mauritshuis late afternoon (standard ticket budgeted) |
| 5 | Fri 10 Sep | ISS class day 4; optional group dinner (inside the normal meal allowance) |
| 6 | Sat 11 Sep | Amsterdam: Rijksmuseum, Jordaan lunch, one-hour canal cruise |
| 7 | Sun 12 Sep | Rotterdam: Markthal, Kijk-Kubus, Euromast, Erasmusbrug waterfront |
| 8 | Mon 13 Sep | Leiden half-day: Hortus botanicus, Rapenburg, Koornbrug, Molen De Valk; free afternoon and evening in The Hague |
| 9 | Tue 14 Sep | Utrecht: guided Dom Tower climb, Oudegracht, old centre |
| 10 | Wed 15 Sep | Check out, train to Schiphol, depart |

## Budget (USD per student)

All figures are **Budgeted (estimate)** — nothing is prepaid, reserved or booked by this guide. Each student spends these amounts themselves.

| Category | What it covers | USD |
|---|---|---:|
| Accommodation | 9 nights × $30 Hague hostel bed — allowance set by the organiser, not yet booked | $270 |
| Meals & catering | 10 days × $42: breakfast $7, lunch $12, dinner $19, snacks/water $4 | $420 |
| Transport | Airport train return $24; Hague local transit $25; Amsterdam $43; Rotterdam $22; Leiden $11; Utrecht $38 | $163 |
| Activities & tickets | Mauritshuis €21 ($23); Rijksmuseum €26.50 ($29) + canal cruise up to €20 ($22); Euromast €17.50 ($19) + Kijk-Kubus €3.50 ($4); Hortus €14.75 ($16); Dom Tower €15.50 ($17) | $130 |
| Subtotal | | **$983** |
| Contingency | 10% of subtotal, rounded | $98 |
| **Total** | **Per student, excluding international flights** | **$1,081** |

Per-day totals (including a share of contingency): `$92, $85, $85, $110, $85, $183, $128, $114, $140, $59` — sum `$1,081`.

**Not in the total:** international flights, Schengen visa, travel insurance, airport transfers at home, personal shopping, drinks beyond the meal allowance, laundry, and optional extras (Anne Frank House, Rietveld Schröder House interior, extra museums, taxis).

**FX:** 1 EUR = 1.0754 USD, rate dated 14 December 2026 (Frankfurter / ECB reference rate). Train fares are NS second-class "from" prices.

**Money-saving notes that are not counted in the budget:**
- The Mauritshuis offers €4 admission after 4pm daily, but only to visitors living in the EU (tickets at the desk 16:00–17:30, visit until 18:00). The budget uses the standard €21 ticket.
- Hortus botanicus has student/online rates where eligibility applies; the budget uses the full €14.75 adult price.
- Kijk-Kubus has a €2.50 student rate; the budget uses the €3.50 standard price.

Full facts, opening hours and sources: [`docs/research.md`](docs/research.md).

## Using the site

- **Map:** click any marker or rail line for photos, what you'll do, getting there, meals, what is budgeted, and a link to that day.
- **Itinerary:** ten day cards with time blocks, meals/transport notes, day totals and a "Show on map" button.
- **Budget:** category bars, expandable line items, the day-by-day table, exclusions, notes and photo credits.
- **Base layers:** CARTO Voyager (default), CARTO Positron and OpenStreetMap; switch from the top-right control.
- **No internet?** The map needs Leaflet and map tiles from the internet. If Leaflet cannot load, the page shows a fallback and the itinerary/budget panels still work.

## Project structure

```
netherlands-trip/
├─ src/
│  ├─ index.html         # the whole app: inline CSS, TRIP data, vanilla JS renderer
│  └─ img/               # 23 local Wikimedia Commons photos (resized, credited)
├─ scripts/
│  ├─ check.mjs          # dependency-free data, budget and asset validator
│  └─ smoke.mjs          # headless Edge/Chrome CDP smoke tests (desktop + mobile)
├─ docs/
│  ├─ research.md        # facts, prices, opening hours, sources (checked 15 Dec 2026)
│  ├─ photo-credits.md   # author, licence and source for every photo
│  └─ superpowers/       # approved design spec and implementation plan
└─ README.md
```

There is no `package.json`, bundler or build step. Vercel serves `src/` as static files.

## How to update the trip

Open `src/index.html` and edit the `TRIP` object inside the `//==DATA-START==` … `//==DATA-END==` block. Everything on the page is generated from it.

| To change | Edit |
|---|---|
| A place's story, activities, meals note, budget bullets or tips | `TRIP.places[]` (`summary`, `whatYouDo`, `meals`, `budgeted`, `tips`) |
| A day's schedule, title, meals/transport note or day total | `TRIP.days[]` (`blocks`, `title`, `mealsNote`, `transportNote`, `budgetUsd`) |
| A budget line (train fare, ticket, meal allowance, accommodation) | `TRIP.budget.categories[].items[].amountUsd` and the matching `totalUsd` |
| The total | Derived from the categories — never edit a displayed total separately. `totalUsd` is checked against the arithmetic. |
| Per-place map budget | `TRIP.places[].budgetUsd` (must sum to transport + activities) |
| A photo | Add the file to `src/img/`, update `photos[]` and add a `credits[]` entry |
| The trip dates | `startDate`, `endDate`, the day labels and the top-bar date string in `boot()` |

After editing, run both checks and fix anything they report:

```bash
node scripts/check.mjs    # data, budget arithmetic, photo files and credits
node scripts/smoke.mjs    # real browser checks (needs Edge or Chrome and internet)
```

`smoke.mjs` looks for Microsoft Edge first; override the browser path with `TRIPMAPS_EDGE=/path/to/browser`. If you change the itinerary structure, update the smoke expectations too.

### Budget arithmetic rules enforced by `check.mjs`

- Each category's `totalUsd` equals the sum of its items.
- `subtotalUsd` equals the sum of the four category totals.
- `contingencyUsd` equals `Math.round(subtotalUsd × 0.10)`.
- `totalUsd` equals `subtotalUsd + contingencyUsd`.
- `TRIP.days[].budgetUsd` sums to `totalUsd`; `TRIP.places[].budgetUsd` sums to transport + activities.
- Photos must be local JPEG files in `src/img/`, at least 20 KB, with a matching `TRIP.credits[]` entry. Remote photo URLs are rejected.

If a price changes, update the line item, the category total, `subtotalUsd`/`contingencyUsd`/`totalUsd`, the affected days' `budgetUsd`, the affected place `budgetUsd`, and any sentence in the page or README that quotes the old figure. The validator prints the derived total even when everything balances, so a change is visible.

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

All photos are stored locally in `src/img/` and were downloaded from Wikimedia Commons on 15 December 2026. Reuse must keep the author, licence and source link. Licence texts: CC BY / CC BY-SA (creativecommons.org/licenses), CC0 (public domain dedication). The same list lives in `docs/photo-credits.md` and in the site's Budget panel.

| File | Commons title | Author | Licence | Source |
|---|---|---|---|---|
| `the-hague-1.jpg` | Het verlichte Binnenhof met Hofvijver bij avond | MatteoNL97 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Het_verlichte_Binnenhof_met_Hofvijver_bij_avond.jpg |
| `the-hague-2.jpg` | Den Haag Skyline 1 | Zairon | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Den_Haag_Skyline_1.jpg |
| `the-hague-3.jpg` | Friedenspalast Den Haag (100MP) | Thomas Wolf, www.foto-tw.de | CC BY-SA 3.0 de | https://commons.wikimedia.org/wiki/File:Friedenspalast_Den_Haag_(100MP).jpg |
| `the-hague-4.jpg` | Den Haag Scheveningen Pier 32 | Zairon | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Den_Haag_Scheveningen_Pier_32.jpg |
| `amsterdam-1.jpg` | Amsterdam Canal Houses (Unsplash) | Kaci Baum | CC0 | https://commons.wikimedia.org/wiki/File:Amsterdam_Canal_Houses_(Unsplash).jpg |
| `amsterdam-2.jpg` | Colorful canal houses at golden hour in Damrak avenue Amsterdam the Netherlands | Basile Morin | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Colorful_canal_houses_at_golden_hour_in_Damrak_avenue_Amsterdam_the_Netherlands.jpg |
| `amsterdam-3.jpg` | South facade of the Rijksmuseum Amsterdam (DSCF0528) | Trougnouf (Benoit Brummer) | CC BY 4.0 | https://commons.wikimedia.org/wiki/File:South_facade_of_the_Rijksmuseum_Amsterdam_(DSCF0528).jpg |
| `amsterdam-4.jpg` | Toeristenboot Amsterdam | Vitaly Volkov | CC BY 2.5 | https://commons.wikimedia.org/wiki/File:Toeristenboot_Amsterdam.JPG |
| `rotterdam-1.jpg` | Markthal Rotterdam 2024-12-02 | Andy Li | CC0 | https://commons.wikimedia.org/wiki/File:Markthal_Rotterdam_2024-12-02.jpg |
| `rotterdam-2.jpg` | Cube houses (DSC 3076) | Trougnouf (Benoit Brummer) | CC BY 4.0 | https://commons.wikimedia.org/wiki/File:Cube_houses_(DSC_3076).jpg |
| `rotterdam-3.jpg` | Rotterdam euromast | F.Eveleens | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Rotterdam_euromast.jpg |
| `rotterdam-4.jpg` | A view of Rotterdam, taken from the roof of the Maassilo, Rotterdam, The Netherlands | Rob Oo | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:A_view_of_Rotterdam,_taken_from_the_roof_of_the_Maassilo,_Rotterdam,_The_Netherlands.jpg |
| `leiden-1.jpg` | Hortus Botanicus Leiden - De Wintertuin | Tubantia | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Hortus_Botanicus_Leiden_-_De_Wintertuin.JPG |
| `leiden-2.jpg` | Rapenburg Leiden Centrum | Roger Veringmeier | CC BY 4.0 | https://commons.wikimedia.org/wiki/File:Rapenburg_Leiden_Centrum.jpg |
| `leiden-3.jpg` | Leiden-Windmill-DeValk | Erik Zachte | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Leiden-Windmill-DeValk.JPG |
| `leiden-4.jpg` | KorenBr2ALRotate | PeteBobb | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:KorenBr2ALRotate.jpg |
| `utrecht-1.jpg` | DomTorenUtrechtNederland | Massimo Catarinella | CC BY 3.0 | https://commons.wikimedia.org/wiki/File:DomTorenUtrechtNederland.jpg |
| `utrecht-2.jpg` | Utrecht Canals Aerial View - July 2006 | Diliff | CC BY 2.5 | https://commons.wikimedia.org/wiki/File:Utrecht_Canals_Aerial_View_-_July_2006.jpg |
| `utrecht-3.jpg` | Utrecht (16295236803) | Sebastiaan ter Burg | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:Utrecht_(16295236803).jpg |
| `utrecht-4.jpg` | Rietveld Schröderhuis HayKranen-20 | Husky | CC BY 3.0 | https://commons.wikimedia.org/wiki/File:Rietveld_Schr%C3%B6derhuis_HayKranen-20.JPG |
| `schiphol-1.jpg` | AMS, Amsterdam Airport Schiphol, Luchthaven Schiphol, Flughafen Amsterdam Schiphol - panoramio (1) | qwesy qwesy | CC BY 3.0 | https://commons.wikimedia.org/wiki/File:AMS,_Amsterdam_Airport_Schiphol,_Luchthaven_Schiphol,_Flughafen_Amsterdam_Schiphol_-_panoramio_(1).jpg |
| `schiphol-2.jpg` | Schiphol-plaza-ns | Shirley de Jong | CC BY-SA 2.5 | https://commons.wikimedia.org/wiki/File:Schiphol-plaza-ns.jpg |
| `schiphol-3.jpg` | Airport Amsterdam | Jochen Sievert | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Airport_Amsterdam.jpg |

## Assumptions and caveats

- The trip date (6–15 September 2027), the four ISS class days (Tue 7 – Fri 10 Sep) and the day-trip order are planning choices, not confirmed bookings.
- No hostel or neighbourhood has been chosen; the $30/night bed is an organiser-set allowance and may be tight for a September booking. Local directions are anchored on ISS and Den Haag Centraal/HS.
- All prices and opening hours are estimates checked on 15 December 2026 and can change. Book timed tickets (Rijksmuseum, canal cruise, Dom Tower) ahead.
- The map needs internet for Leaflet (cdnjs) and CARTO/OSM tiles.
