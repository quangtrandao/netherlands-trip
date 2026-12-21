// Validates the TRIP data embedded in src/index.html and its local photo assets.
// Dependency-free: run `node scripts/check.mjs` from the repo root.
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const srcDir = resolve(root, "src");
const imgDir = resolve(srcDir, "img");
const htmlPath = resolve(srcDir, "index.html");

const problems = [];
const fail = (msg) => problems.push(msg);
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const isStr = (v) => typeof v === "string" && v.trim().length > 0;
const isPair = (v) => Array.isArray(v) && v.length === 2 && isNum(v[0]) && isNum(v[1]) && v[0] >= -90 && v[0] <= 90 && v[1] >= -180 && v[1] <= 180;

let html;
try {
  html = readFileSync(htmlPath, "utf8");
} catch {
  console.error(`FAIL src/index.html not found at ${htmlPath}`);
  process.exit(1);
}
const marker = html.match(/\/\/==DATA-START==([\s\S]*?)\/\/==DATA-END==/);
if (!marker) {
  console.error("FAIL src/index.html: //==DATA-START== / //==DATA-END== markers not found");
  process.exit(1);
}

let data;
try {
  data = new Function(`${marker[1]}\nreturn { TILES, FAMILIES, MODES, TRIP, VI };`)();
} catch (e) {
  console.error(`FAIL src/index.html: data block did not evaluate: ${e.message}`);
  process.exit(1);
}
const { TILES, FAMILIES, MODES, TRIP, VI } = data;
if (!isObj(VI) || !Object.keys(VI).length) fail("VI translation dictionary is missing or empty");

if (!isObj(TILES) || !TILES.voyager) fail("TILES.voyager (Clean CARTO Voyager) is missing");
if (!isObj(FAMILIES) || !Object.keys(FAMILIES).length) fail("FAMILIES is missing or empty");
if (!isObj(MODES) || !Object.keys(MODES).length) fail("MODES is missing or empty");
if (!isObj(TRIP)) {
  console.error("FAIL TRIP data object is missing");
  process.exit(1);
}
for (const key of ["intercity", "optional", "airport"]) if (!FAMILIES?.[key]) fail(`FAMILIES.${key} is missing`);
for (const [key, f] of Object.entries(FAMILIES || {})) {
  if (!isStr(f?.label)) fail(`FAMILIES.${key}.label missing`);
  if (!/^#[0-9a-f]{6}$/i.test(String(f?.color || ""))) fail(`FAMILIES.${key}.color must be a hex colour`);
}
if (FAMILIES?.optional?.color?.toLowerCase() !== "#2f9e44") fail("FAMILIES.optional.color must be the green option colour #2f9e44");
for (const [name, m] of Object.entries(MODES || {})) {
  if (!isStr(m?.label)) fail(`MODES["${name}"].label missing`);
  if (!FAMILIES?.[m?.family]) fail(`MODES["${name}"].family is not in FAMILIES`);
}

// --- Top-level trip shape ---
for (const key of ["title", "subtitle", "startDate", "endDate", "base", "fx", "places", "days", "rail", "budget", "credits"]) {
  if (!(key in TRIP)) fail(`TRIP.${key}: missing`);
}
if (!isStr(TRIP.title)) fail("TRIP.title must be a non-empty string");
if (!isStr(TRIP.subtitle)) fail("TRIP.subtitle must be a non-empty string");
if (TRIP.base !== "The Hague") fail("TRIP.base must be The Hague");
if (TRIP.nights !== 9) fail(`TRIP.nights must be 9 (got ${TRIP.nights})`);
if (!isObj(TRIP.fx) || !isNum(TRIP.fx.EUR) || !isNum(TRIP.fx.USD) || !isStr(TRIP.fx.asOf)) fail("TRIP.fx needs EUR and USD numbers and an asOf date");
if (TRIP.fx?.EUR !== 28300) fail(`TRIP.fx.EUR must be 28,300 VND per EUR (got ${TRIP.fx?.EUR})`);
if (TRIP.fx?.USD !== 26300) fail(`TRIP.fx.USD must be 26,300 VND per USD (got ${TRIP.fx?.USD})`);

// --- Photos & credits ---
const imgFiles = existsSync(imgDir) ? readdirSync(imgDir).filter((f) => f.toLowerCase().endsWith(".jpg")) : [];
const credits = Array.isArray(TRIP.credits) ? TRIP.credits : [];
if (!credits.length) fail("TRIP.credits is missing or empty");
const creditsByFile = new Map();
for (const [i, c] of credits.entries()) {
  const at = `TRIP.credits[${i}]`;
  for (const key of ["file", "title", "author", "license", "sourceUrl"]) if (!isStr(c?.[key])) fail(`${at}.${key}: missing`);
  if (isStr(c?.sourceUrl) && !/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/.test(c.sourceUrl)) fail(`${at}.sourceUrl must be a Commons file page`);
  if (isStr(c?.file)) {
    if (creditsByFile.has(c.file)) fail(`${at}: duplicate credit for ${c.file}`);
    creditsByFile.set(c.file, c);
    if (!imgFiles.includes(c.file)) fail(`${at}: credit references missing image ${c.file}`);
  }
}
for (const f of imgFiles) {
  const path = resolve(imgDir, f);
  const buf = readFileSync(path);
  if (buf.length < 20000) fail(`src/img/${f}: file is too small (${buf.length} bytes)`);
  if (buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) fail(`src/img/${f}: not a JPEG`);
  if (!creditsByFile.has(f)) fail(`src/img/${f}: missing TRIP.credits entry`);
}

// --- Brand logos (top-right UEB-SITE logo, EN and VI variants) ---
for (const f of ["uebsite-logo-en.png", "uebsite-logo-vi.png"]) {
  const p = resolve(imgDir, f);
  if (!existsSync(p)) fail(`src/img/${f}: UEB-SITE logo asset missing`);
  else if (readFileSync(p).length < 10000) fail(`src/img/${f}: logo file looks too small`);
}

// --- Places ---
const places = Array.isArray(TRIP.places) ? TRIP.places : [];
if (places.length !== 6) fail(`TRIP.places must have 6 entries (got ${places.length})`);
const placeById = new Map();
const kinds = new Set(["base", "full", "half", "airport"]);
for (const [i, p] of places.entries()) {
  const at = `TRIP.places[${i}] (${p?.id ?? "?"})`;
  for (const key of ["id", "name", "region", "kind", "ll", "days", "photos", "summary", "whatYouDo", "meals", "budgeted", "tips", "budgetVnd"]) {
    if (!(key in (p || {}))) fail(`${at}.${key}: missing`);
  }
  if (!isStr(p.id)) fail(`${at}.id must be a non-empty string`);
  if (placeById.has(p.id)) fail(`${at}: duplicate place id`);
  placeById.set(p.id, p);
  if (!isStr(p.name) || !isStr(p.region)) fail(`${at}: name and region must be non-empty strings`);
  if (!kinds.has(p.kind)) fail(`${at}.kind must be base|full|half|airport`);
  if (!isPair(p.ll)) fail(`${at}.ll must be [lat,lng] in range`);
  if ("transport" in p && p.transport !== null) {
    if (!isObj(p.transport)) fail(`${at}.transport must be null or object`);
    else {
      for (const key of ["mode", "label", "minutes", "roundTripVnd", "note"]) if (!(key in p.transport)) fail(`${at}.transport.${key}: missing`);
      if (!MODES?.[p.transport.mode]) fail(`${at}.transport.mode "${p.transport.mode}" is not in MODES`);
      if (!isNum(p.transport.minutes) || p.transport.minutes <= 0) fail(`${at}.transport.minutes must be > 0`);
      if (!isNum(p.transport.roundTripVnd) || p.transport.roundTripVnd < 0) fail(`${at}.transport.roundTripVnd must be >= 0`);
    }
  }
  if (!Array.isArray(p.days) || !p.days.length || !p.days.every((d) => Number.isInteger(d) && d >= 1 && d <= 10)) fail(`${at}.days must be day numbers 1..10`);
  if (!Array.isArray(p.photos) || p.photos.length < 2) fail(`${at}.photos must have at least 2 images`);
  for (const ph of p.photos || []) {
    if (/^https?:\/\//.test(ph)) fail(`${at}.photos must not hotlink remote URLs: ${ph}`);
    else if (!creditsByFile.has(String(ph).replace(/^img\//, ""))) fail(`${at}.photos cannot resolve local JPEG: ${ph}`);
  }
  if (!Array.isArray(p.whatYouDo) || p.whatYouDo.length < 3 || !p.whatYouDo.every(isStr)) fail(`${at}.whatYouDo needs 3+ non-empty bullets`);
  if (!Array.isArray(p.tips) || !p.tips.every(isStr)) fail(`${at}.tips must be an array of strings`);
  if (!isStr(p.meals)) fail(`${at}.meals must be a non-empty string`);
  if (!Array.isArray(p.budgeted) || !p.budgeted.length || !p.budgeted.every(isStr)) fail(`${at}.budgeted needs non-empty strings`);
  if (!isNum(p.budgetVnd) || p.budgetVnd <= 0) fail(`${at}.budgetVnd must be > 0`);
  if (p.kind !== "base" && !p.transport) fail(`${at}: non-base place needs transport details`);
}
for (const id of ["the-hague", "amsterdam", "rotterdam", "leiden", "utrecht", "schiphol"]) {
  if (!placeById.has(id)) fail(`TRIP.places: required place id "${id}" is missing`);
}
for (const id of ["the-hague", "amsterdam", "rotterdam"]) {
  const p = placeById.get(id);
  if (!p) continue;
  if (p.photos?.length !== 10) fail(`TRIP.places ${id}: must have 10 photos (got ${p.photos?.length})`);
  if (p.optional) fail(`TRIP.places ${id}: is mandatory and must not be marked optional`);
}
for (const id of ["leiden", "utrecht"]) {
  const p = placeById.get(id);
  if (!p) continue;
  if (p.optional !== true) fail(`TRIP.places ${id}: must be marked optional: true (green suggestion)`);
}

// --- Days ---
const days = Array.isArray(TRIP.days) ? TRIP.days : [];
if (days.length !== 10) fail(`TRIP.days must have 10 entries (got ${days.length})`);
for (const [i, d] of days.entries()) {
  const at = `TRIP.days[${i}]`;
  for (const key of ["n", "date", "placeId", "title", "blocks", "mealsNote", "transportNote", "directVnd"]) {
    if (!(key in (d || {}))) fail(`${at}.${key}: missing`);
  }
  if (d.n !== i + 1) fail(`${at}.n must be ${i + 1} (got ${d.n})`);
  if (!isStr(d.date) || !isStr(d.title) || !isStr(d.mealsNote) || !isStr(d.transportNote)) fail(`${at}: date/title/notes must be non-empty strings`);
  if (!placeById.has(d.placeId)) fail(`${at}.placeId "${d.placeId}" is not a valid place id`);
  if (!Array.isArray(d.blocks) || !d.blocks.length) fail(`${at}.blocks must be non-empty`);
  for (const [j, b] of (d.blocks || []).entries()) {
    if (!isStr(b?.when) || !isStr(b?.text)) fail(`${at}.blocks[${j}] needs when and text strings`);
  }
  if (!isNum(d.directVnd) || d.directVnd <= 0) fail(`${at}.directVnd must be > 0`);
  if (d.options !== undefined) {
    if (!Array.isArray(d.options) || d.options.length < 2) fail(`${at}.options must list at least 2 alternatives`);
    for (const [j, o] of (d.options || []).entries()) {
      if (!isStr(o?.name)) fail(`${at}.options[${j}].name missing`);
      if (!Array.isArray(o?.blocks) || o.blocks.length !== 3) fail(`${at}.options[${j}] needs Morning/Afternoon/Evening blocks`);
      const whens = (o?.blocks || []).map((b) => String(b.when).toLowerCase());
      for (const w of ["morning", "afternoon", "evening"]) if (!whens.some((x) => x.startsWith(w))) fail(`${at}.options[${j}] is missing a ${w} block`);
      for (const [k, b] of (o?.blocks || []).entries()) {
        if (!isStr(b?.when) || !isStr(b?.text)) fail(`${at}.options[${j}].blocks[${k}] needs when and text strings`);
      }
    }
  }
}
for (const n of [6, 7]) {
  const d = days.find((x) => x.n === n);
  if (d?.optional) fail(`TRIP.days Day ${n} is mandatory and must not be optional`);
}
for (const n of [8, 9]) {
  const d = days.find((x) => x.n === n);
  if (!d) continue;
  if (d.optional !== true) fail(`TRIP.days Day ${n} must be optional: true (green suggestion)`);
  if (!Array.isArray(d.options) || d.options.length < 2) fail(`TRIP.days Day ${n} must offer green alternatives`);
}
const day8Text = JSON.stringify(days.find((x) => x.n === 8) || {});
if (!/Gouda/.test(day8Text) || !/Kinderdijk/.test(day8Text)) fail("Day 8 alternatives must include Gouda + Kinderdijk");
const day9Text = JSON.stringify(days.find((x) => x.n === 9) || {});
if (!/Delft/.test(day9Text)) fail("Day 9 alternatives must include Delft");

// --- Rail geometry ---
const rail = isObj(TRIP.rail) ? TRIP.rail : {};
const neededRail = ["The Hague>Schiphol", "The Hague>Amsterdam", "The Hague>Rotterdam", "The Hague>Leiden", "The Hague>Utrecht"];
for (const key of neededRail) {
  const pts = rail[key];
  if (!Array.isArray(pts) || pts.length < 2) fail(`TRIP.rail["${key}"] needs at least 2 coordinate pairs`);
  else if (!pts.every(isPair)) fail(`TRIP.rail["${key}"] contains an invalid coordinate pair`);
}
for (const key of Object.keys(rail)) if (!neededRail.includes(key)) fail(`TRIP.rail["${key}"] is not a route used by this trip`);

// --- Budget arithmetic (per student, VND) ---
const budget = isObj(TRIP.budget) ? TRIP.budget : {};
const categories = Array.isArray(budget.categories) ? budget.categories : [];
const requiredCats = ["flights", "accommodation", "meals", "transport", "activities", "visa-insurance", "fees-reserve"];
const topUpCats = new Set(["fees-reserve"]);
const expectedTotals = {
  flights: 20313700,
  accommodation: 7101000,
  meals: 7890000,
  transport: 4245000,
  activities: 2462100,
  "visa-insurance": 4669500,
  "fees-reserve": 30275508,
};
const catTotals = {};
let catSum = 0;
let directSum = 0;
let topUpSum = 0;
for (const [i, c] of categories.entries()) {
  const at = `TRIP.budget.categories[${i}] (${c?.key ?? "?"})`;
  for (const key of ["key", "label", "items", "totalVnd"]) if (!(key in (c || {}))) fail(`${at}.${key}: missing`);
  if (!isStr(c.key) || !isStr(c.label)) fail(`${at}: key and label required`);
  if (!Array.isArray(c.items) || !c.items.length) fail(`${at}.items must be non-empty`);
  let itemSum = 0;
  for (const [j, it] of (c.items || []).entries()) {
    if (!isStr(it?.label) || !isStr(it?.detail)) fail(`${at}.items[${j}] needs label and detail strings`);
    if (!isNum(it?.amountVnd) || it.amountVnd < 0) fail(`${at}.items[${j}].amountVnd must be >= 0`);
    else itemSum += it.amountVnd;
  }
  if (!isNum(c.totalVnd)) fail(`${at}.totalVnd must be a number`);
  else {
    if (c.totalVnd !== itemSum) fail(`${at}.totalVnd ${c.totalVnd} does not equal item sum ${itemSum}`);
    if (catTotals[c.key] !== undefined) fail(`${at}: duplicate category key`);
    catTotals[c.key] = c.totalVnd;
    catSum += c.totalVnd;
    if (topUpCats.has(c.key)) topUpSum += c.totalVnd; else directSum += c.totalVnd;
    if (expectedTotals[c.key] !== undefined && c.totalVnd !== expectedTotals[c.key]) fail(`${at}.totalVnd ${c.totalVnd} must be ${expectedTotals[c.key]} from the 15 Dec 2026 budget file`);
  }
}
for (const key of requiredCats) if (catTotals[key] === undefined) fail(`TRIP.budget.categories: required key "${key}" missing`);
if (categories.length !== requiredCats.length) fail(`TRIP.budget.categories must have ${requiredCats.length} entries (got ${categories.length})`);
if (budget.directVnd !== directSum) fail(`TRIP.budget.directVnd ${budget.directVnd} does not equal programme category sum ${directSum}`);
if (budget.topUpVnd !== topUpSum) fail(`TRIP.budget.topUpVnd ${budget.topUpVnd} does not equal fees + reserve ${topUpSum}`);
if (budget.totalVnd !== directSum + topUpSum || budget.totalVnd !== catSum) fail(`TRIP.budget.totalVnd ${budget.totalVnd} must equal category sum ${catSum}`);
if (budget.directVnd !== 46681300) fail(`TRIP.budget.directVnd must be 46,681,300 VND per student (got ${budget.directVnd})`);
if (budget.topUpVnd !== 30275508) fail(`TRIP.budget.topUpVnd must be 30,275,508 VND per student (got ${budget.topUpVnd})`);
if (budget.totalVnd !== 76956808) fail(`TRIP.budget.totalVnd must be 76,956,808 VND per student (got ${budget.totalVnd})`);
if (!Array.isArray(budget.exclusions) || !budget.exclusions.length) fail("TRIP.budget.exclusions must be non-empty");
if (!Array.isArray(budget.notes) || !budget.notes.length) fail("TRIP.budget.notes must be non-empty");
const budgetText = JSON.stringify({ categories: budget.categories, exclusions: budget.exclusions, notes: budget.notes });
if (!/UEB-SITE fees/.test(budgetText)) fail("TRIP.budget must mention group leader costs as 'UEB-SITE fees'");
if (/group leader fare|group leader hotel|leader airfare|leader accommodation/i.test(budgetText)) fail("TRIP.budget must not disclose group leader cost line items");
const fr = categories.find((c) => c.key === "fees-reserve");
if (fr) {
  if (fr.noBreakdown !== true) fail("TRIP.budget fees-reserve must be marked noBreakdown: true");
  if (fr.label !== "Fees & reserve") fail("TRIP.budget fees-reserve label must be 'Fees & reserve'");
  if (!Array.isArray(fr.items) || fr.items.length !== 1) fail("TRIP.budget fees-reserve must merge fees and reserve into one line (no breakdown)");
  if (fr.items?.[0]?.amountVnd !== fr.totalVnd) fail("TRIP.budget fees-reserve single item must equal its total");
  if (!/Included in the programme price/i.test(String(fr.items?.[0]?.detail))) fail("TRIP.budget fees-reserve detail must stay generic");
}
if (/20\.25%|10% of student revenue|markup|Admissions & communications|Programme reserve/i.test(budgetText)) fail("Budget panel must not disclose the management-fee or reserve breakdown");

const dayDirectSum = days.reduce((a, d) => a + (isNum(d.directVnd) ? d.directVnd : 0), 0);
if (dayDirectSum !== budget.directVnd) fail(`sum of TRIP.days[].directVnd ${dayDirectSum} must equal direct programme costs ${budget.directVnd}`);
const dayTotals = days.map((d) => Math.round(d.directVnd * budget.totalVnd / budget.directVnd));
dayTotals[dayTotals.length - 1] += budget.totalVnd - dayTotals.reduce((a, n) => a + n, 0);
const dayTotalSum = dayTotals.reduce((a, n) => a + n, 0);
if (dayTotalSum !== budget.totalVnd) fail(`pro-rata day totals ${dayTotalSum} must equal total ${budget.totalVnd}`);
if (dayTotals.some((n) => n <= 0)) fail("every day total must be positive");

// --- ISS "About ISS" documentation ---
const iss = isObj(TRIP.iss) ? TRIP.iss : null;
if (!iss) fail("TRIP.iss documentation object is missing");
else {
  for (const key of ["name", "subtitle", "photoCaption", "gallery", "quickFacts", "what", "history", "curriculum", "programmes", "tourNote", "sources"]) {
    if (!(key in iss)) fail(`TRIP.iss.${key}: missing`);
  }
  if (!isStr(iss.name) || !/International Institute of Social Studies/.test(iss.name)) fail("TRIP.iss.name must name the International Institute of Social Studies");
  if (!isStr(iss.subtitle) || !/Erasmus University Rotterdam/.test(iss.subtitle)) fail("TRIP.iss.subtitle must mention Erasmus University Rotterdam");
  if (!Array.isArray(iss.gallery) || iss.gallery.length < 5 || iss.gallery.length > 6) fail(`TRIP.iss.gallery must contain 5–6 campus photos (got ${Array.isArray(iss.gallery) ? iss.gallery.length : "none"})`);
  const seenGallery = new Set();
  for (const [i, src] of (iss.gallery || []).entries()) {
    const file = String(src || "").replace(/^img\//, "");
    if (seenGallery.has(file)) fail(`TRIP.iss.gallery[${i}] duplicates ${file}`);
    seenGallery.add(file);
    if (!imgFiles.includes(file)) fail(`TRIP.iss.gallery[${i}] must resolve to a local JPEG in src/img (got ${src})`);
    if (!creditsByFile.has(file)) fail(`TRIP.iss.gallery[${i}] (${file}) must have a TRIP.credits entry`);
  }
  if (!Array.isArray(iss.quickFacts) || iss.quickFacts.length < 3) fail("TRIP.iss.quickFacts must list at least 3 facts");
  for (const [i, f] of (iss.quickFacts || []).entries()) if (!isStr(f?.label) || !isStr(f?.value)) fail(`TRIP.iss.quickFacts[${i}] needs label and value`);
  if (!Array.isArray(iss.what) || iss.what.length < 2 || !iss.what.every(isStr)) fail("TRIP.iss.what needs 2+ paragraphs");
  if (!Array.isArray(iss.history) || iss.history.length < 4) fail("TRIP.iss.history must list at least 4 milestones");
  for (const [i, h] of (iss.history || []).entries()) if (!isStr(h?.year) || !isStr(h?.text)) fail(`TRIP.iss.history[${i}] needs year and text`);
  const histText = JSON.stringify(iss.history || []);
  for (const needle of ["1952", "1977", "1993", "2009"]) if (!histText.includes(needle)) fail(`TRIP.iss.history must mention ${needle}`);
  const cur = iss.curriculum || {};
  if (!isStr(cur.intro) || !isStr(cur.focus)) fail("TRIP.iss.curriculum needs intro and focus");
  const b1 = cur.block1 || {};
  const courses = Array.isArray(b1.courses) ? b1.courses : [];
  if (courses.length !== 3) fail(`TRIP.iss.curriculum.block1.courses must list the 3 general courses (got ${courses.length})`);
  for (const [i, c] of courses.entries()) if (!isStr(c?.name) || !isStr(c?.detail)) fail(`TRIP.iss.curriculum.block1.courses[${i}] needs name and detail`);
  const courseNames = courses.map((c) => c.name).join(" | ");
  for (const name of ["Histories and Theories of Development", "Grand Challenges and Societal Transformations", "Doing Development Research"]) {
    if (!courseNames.includes(name)) fail(`TRIP.iss.curriculum.block1.courses is missing "${name}"`);
  }
  if (!isStr(cur.blocks23?.title) || !isStr(cur.blocks23?.detail) || !/Development Economics/.test(cur.blocks23.detail) || !/Social Justice/.test(cur.blocks23.detail)) fail("TRIP.iss.curriculum.blocks23 must describe electives and pathways");
  if (!isStr(cur.thesis?.title) || !isStr(cur.thesis?.detail) || !/20 EC/.test(cur.thesis.title)) fail("TRIP.iss.curriculum.thesis must describe the 20 EC thesis");
  if (!Array.isArray(iss.programmes) || iss.programmes.length < 2) fail("TRIP.iss.programmes must be a non-empty list");
  if (!isStr(iss.tourNote)) fail("TRIP.iss.tourNote must be a non-empty string");
  if (!Array.isArray(iss.sources) || iss.sources.length < 2) fail("TRIP.iss.sources must list at least 2 official links");
  for (const [i, s] of (iss.sources || []).entries()) {
    if (!isStr(s?.label) || !isStr(s?.url) || !/^https:\/\/(www\.)?iss\.nl\//.test(s.url)) fail(`TRIP.iss.sources[${i}] needs a label and an official iss.nl URL`);
  }
}

// --- Vietnamese translation coverage ---
const neededTr = new Set();
const addTr = (s) => { if (isStr(s)) neededTr.add(s); };
for (const p of places) {
  ["region", "summary", "meals"].forEach((k) => addTr(p[k]));
  ["whatYouDo", "budgeted", "tips"].forEach((k) => (p[k] || []).forEach(addTr));
  if (p.transport) { addTr(p.transport.label); addTr(p.transport.note); }
}
for (const d of days) {
  ["date", "title", "mealsNote", "transportNote"].forEach((k) => addTr(d[k]));
  (d.blocks || []).forEach((b) => { addTr(b.when); addTr(b.text); });
  (d.options || []).forEach((o) => { addTr(o.name); addTr(o.note); (o.blocks || []).forEach((b) => { addTr(b.when); addTr(b.text); }); });
}
for (const c of categories) { addTr(c.label); (c.items || []).forEach((it) => { addTr(it.label); addTr(it.detail); }); }
(budget.exclusions || []).forEach(addTr);
(budget.notes || []).forEach(addTr);
if (TRIP.fx?.note) addTr(TRIP.fx.note);
if (iss) {
  ["name", "subtitle", "photoCaption"].forEach((k) => addTr(iss[k]));
  (iss.quickFacts || []).forEach((f) => { addTr(f.label); addTr(f.value); });
  (iss.what || []).forEach(addTr);
  (iss.history || []).forEach((h) => { addTr(h.year); addTr(h.text); });
  addTr(iss.curriculum?.intro); addTr(iss.curriculum?.focus);
  addTr(iss.curriculum?.block1?.title); (iss.curriculum?.block1?.courses || []).forEach((c) => { addTr(c.name); addTr(c.detail); });
  addTr(iss.curriculum?.blocks23?.title); addTr(iss.curriculum?.blocks23?.detail);
  addTr(iss.curriculum?.thesis?.title); addTr(iss.curriculum?.thesis?.detail);
  (iss.programmes || []).forEach(addTr);
  addTr(iss.tourNote);
  (iss.sources || []).forEach((x) => addTr(x.label));
}
const missingTr = [...neededTr].filter((s) => !isStr(VI?.[s]));
if (missingTr.length) {
  fail(`VI dictionary is missing ${missingTr.length} data translation(s): ${missingTr.slice(0, 3).map((s) => JSON.stringify(s.slice(0, 60))).join(", ")}`);
}
const uiKeys = ["Itinerary", "Budget", "About ISS", "Total budget", "per student", "Legend", "How to read the map", "Where the money goes", "Day by day", "Total per student", "Not in the total", "Photo credits ({n})", "What is ISS?", "History", "Core curriculum", "Programmes at ISS", "Sources", "Show on map →", "Day {n}", "Stop costs", "Fees & reserve", "Mandatory", "Optional", "Map unavailable", "Photos: "];
for (const k of uiKeys) if (!isStr(VI?.[k])) fail(`VI dictionary is missing UI string "${k}"`);
for (const [k, v] of Object.entries(VI || {})) {
  if (!isStr(k) || !isStr(v)) fail("VI dictionary must map non-empty strings to non-empty strings");
}

// Renderer and prose must not freeze derived amounts or bring back the old USD/layer UI.
const outsideData = html.replace(marker[0], "");
if (/\b(usd|money)\(\s*\d/.test(outsideData)) fail("renderer must not call money() with a numeric literal; derive amounts from TRIP");
if (outsideData.includes("1 EUR = 1.0754")) fail("FX line must be derived from TRIP.fx, not hard-coded");
if (/control\.layers/.test(outsideData)) fail("the floating base-layer control must be removed");
for (const [pi, p] of places.entries()) {
  for (const [field, list] of [["budgeted", p.budgeted], ["tips", p.tips], ["whatYouDo", p.whatYouDo], ["meals", [p.meals]]]) {
    for (const s of list || []) {
      if (/\$\d/.test(s)) fail(`TRIP.places[${pi}].${field} must not hard-code USD amounts ("${String(s).slice(0, 70)}")`);
    }
  }
}
for (const [di, d] of days.entries()) {
  for (const s of [d.title, d.mealsNote, d.transportNote, ...d.blocks.map((b) => b.text), ...(d.options || []).flatMap((o) => o.blocks.map((b) => b.text))]) {
    if (/\$\d/.test(s)) fail(`TRIP.days[${di}] must not hard-code USD amounts ("${String(s).slice(0, 70)}")`);
  }
}
if (/currency-switch|setCurrency|cur-vnd|cur-usd/.test(outsideData)) fail("currency switch must be removed — currency follows the EN/VI language toggle");
if (!/const money = \(v\) => \(lang === "VI" \? vndFmt\(v\) : usdFmt\(v\)\)/.test(outsideData)) fail("currency must follow language: EN → USD, VI → VND");
if (!/day-card\$\{optional \? " optional" : ""\}/.test(outsideData) && !/optional/.test(outsideData)) fail("renderer must style optional days/options in green");
if (!/id="view-about"/.test(outsideData) || !/renderAbout/.test(outsideData)) fail("renderer must include the About ISS view and panel");
if (!/id="lang-vi"/.test(outsideData) || !/setLanguage/.test(outsideData)) fail("renderer must include the EN/VI language switch");
if (!/budget-cat-static/.test(outsideData)) fail("renderer must render the merged Fees & reserve row without a breakdown");
if (!/about-car/.test(outsideData) || !/about-car \.trk/.test(outsideData)) fail("About ISS panel must render the 6-photo campus gallery carousel");
if (!/id="site-logo"/.test(outsideData) || !/uebsite-logo-vi\.png/.test(outsideData)) fail("UEB-SITE logo must render in the top-right corner and switch with language");

if (problems.length) {
  console.error(`FAIL ${problems.length} problem(s):`);
  for (const p of problems) console.error(" - " + p);
  process.exit(1);
}
console.log(`PASS 6 places, ${days.length} days, ${imgFiles.length} photos, ${credits.length} credits`);
console.log(`PASS budget ${budget.totalVnd.toLocaleString("en-US")} ₫ per student (programme ${budget.directVnd.toLocaleString("en-US")} ₫ + fees & reserve ${budget.topUpVnd.toLocaleString("en-US")} ₫)`);
console.log(`PASS per-day direct budgets sum to ${dayDirectSum.toLocaleString("en-US")} ₫; day rows sum to ${dayTotalSum.toLocaleString("en-US")} ₫`);
console.log("PASS optional days: Day 8 (Leiden / Gouda + Kinderdijk), Day 9 (Utrecht / Delft / free day)");
