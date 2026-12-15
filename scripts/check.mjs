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
const round2 = (n) => Math.round(n * 100) / 100;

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
  data = new Function(`${marker[1]}\nreturn { TILES, FAMILIES, MODES, TRIP };`)();
} catch (e) {
  console.error(`FAIL src/index.html: data block did not evaluate: ${e.message}`);
  process.exit(1);
}
const { TILES, FAMILIES, MODES, TRIP } = data;

if (!isObj(TILES) || !Object.keys(TILES).length) fail("TILES is missing or empty");
if (!isObj(FAMILIES) || !Object.keys(FAMILIES).length) fail("FAMILIES is missing or empty");
if (!isObj(MODES) || !Object.keys(MODES).length) fail("MODES is missing or empty");
if (!isObj(TRIP)) {
  console.error("FAIL TRIP data object is missing");
  process.exit(1);
}

for (const [key, f] of Object.entries(FAMILIES || {})) {
  if (!isStr(f?.label)) fail(`FAMILIES.${key}.label missing`);
  if (!/^#[0-9a-f]{6}$/i.test(String(f?.color || ""))) fail(`FAMILIES.${key}.color must be a hex colour`);
}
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
if (TRIP.startDate !== "2027-09-06") fail(`TRIP.startDate must be 2027-09-06 (got ${TRIP.startDate})`);
if (TRIP.endDate !== "2027-09-15") fail(`TRIP.endDate must be 2027-09-15 (got ${TRIP.endDate})`);
if (TRIP.base !== "The Hague") fail("TRIP.base must be The Hague");
if (TRIP.nights !== 9) fail(`TRIP.nights must be 9 (got ${TRIP.nights})`);
if (!isObj(TRIP.fx) || !isNum(TRIP.fx.EUR) || !isStr(TRIP.fx.asOf)) fail("TRIP.fx needs EUR number and asOf date");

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
const photoStatus = new Map();
for (const f of imgFiles) {
  const path = resolve(imgDir, f);
  const buf = readFileSync(path);
  if (buf.length < 20000) fail(`src/img/${f}: file is too small (${buf.length} bytes)`);
  if (buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) fail(`src/img/${f}: not a JPEG`);
  if (!creditsByFile.has(f)) fail(`src/img/${f}: missing TRIP.credits entry`);
  photoStatus.set(f, true);
}

// --- Places ---
const places = Array.isArray(TRIP.places) ? TRIP.places : [];
if (places.length !== 6) fail(`TRIP.places must have 6 entries (got ${places.length})`);
const placeById = new Map();
const kinds = new Set(["base", "full", "half", "airport"]);
for (const [i, p] of places.entries()) {
  const at = `TRIP.places[${i}] (${p?.id ?? "?"})`;
  for (const key of ["id", "name", "region", "kind", "ll", "days", "photos", "summary", "whatYouDo", "meals", "budgeted", "tips", "budgetUsd"]) {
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
      for (const key of ["mode", "label", "minutes", "roundTripUsd", "note"]) if (!(key in p.transport)) fail(`${at}.transport.${key}: missing`);
      if (!MODES?.[p.transport.mode]) fail(`${at}.transport.mode "${p.transport.mode}" is not in MODES`);
      if (!isNum(p.transport.minutes) || p.transport.minutes <= 0) fail(`${at}.transport.minutes must be > 0`);
      if (!isNum(p.transport.roundTripUsd) || p.transport.roundTripUsd < 0) fail(`${at}.transport.roundTripUsd must be >= 0`);
    }
  }
  if (!Array.isArray(p.days) || !p.days.length || !p.days.every((d) => Number.isInteger(d) && d >= 1 && d <= 10)) fail(`${at}.days must be day numbers 1..10`);
  if (!Array.isArray(p.photos) || p.photos.length < 2) fail(`${at}.photos must have at least 2 images`);
  for (const ph of p.photos || []) {
    if (/^https?:\/\//.test(ph)) fail(`${at}.photos must not hotlink remote URLs: ${ph}`);
    else if (!photoStatus.has(String(ph).replace(/^img\//, ""))) fail(`${at}.photos cannot resolve local JPEG: ${ph}`);
  }
  if (!Array.isArray(p.whatYouDo) || p.whatYouDo.length < 3 || !p.whatYouDo.every(isStr)) fail(`${at}.whatYouDo needs 3+ non-empty bullets`);
  if (!Array.isArray(p.tips) || !p.tips.every(isStr)) fail(`${at}.tips must be an array of strings`);
  if (!isStr(p.meals)) fail(`${at}.meals must be a non-empty string`);
  if (!Array.isArray(p.budgeted) || !p.budgeted.length || !p.budgeted.every(isStr)) fail(`${at}.budgeted needs non-empty strings`);
  if (!isNum(p.budgetUsd) || p.budgetUsd < 0) fail(`${at}.budgetUsd must be >= 0`);
  if (p.kind !== "base" && !p.transport) fail(`${at}: non-base place needs transport details`);
}
for (const id of ["the-hague", "amsterdam", "rotterdam", "leiden", "utrecht", "schiphol"]) {
  if (!placeById.has(id)) fail(`TRIP.places: required place id "${id}" is missing`);
}

// --- Days ---
const days = Array.isArray(TRIP.days) ? TRIP.days : [];
if (days.length !== 10) fail(`TRIP.days must have 10 entries (got ${days.length})`);
for (const [i, d] of days.entries()) {
  const at = `TRIP.days[${i}]`;
  for (const key of ["n", "date", "placeId", "title", "blocks", "mealsNote", "transportNote", "budgetUsd"]) {
    if (!(key in (d || {}))) fail(`${at}.${key}: missing`);
  }
  if (d.n !== i + 1) fail(`${at}.n must be ${i + 1} (got ${d.n})`);
  if (!isStr(d.date) || !isStr(d.title) || !isStr(d.mealsNote) || !isStr(d.transportNote)) fail(`${at}: date/title/notes must be non-empty strings`);
  if (!placeById.has(d.placeId)) fail(`${at}.placeId "${d.placeId}" is not a valid place id`);
  if (!Array.isArray(d.blocks) || !d.blocks.length) fail(`${at}.blocks must be non-empty`);
  for (const [j, b] of (d.blocks || []).entries()) {
    if (!isStr(b?.when) || !isStr(b?.text)) fail(`${at}.blocks[${j}] needs when and text strings`);
  }
  if (!isNum(d.budgetUsd) || d.budgetUsd <= 0) fail(`${at}.budgetUsd must be > 0`);
}

// --- Rail geometry ---
const rail = isObj(TRIP.rail) ? TRIP.rail : {};
const neededRail = ["The Hague>Schiphol", "The Hague>Amsterdam", "The Hague>Rotterdam", "The Hague>Leiden", "The Hague>Utrecht"];
for (const key of neededRail) {
  const pts = rail[key];
  if (!Array.isArray(pts) || pts.length < 2) fail(`TRIP.rail["${key}"] needs at least 2 coordinate pairs`);
  else if (!pts.every(isPair)) fail(`TRIP.rail["${key}"] contains an invalid coordinate pair`);
}
for (const key of Object.keys(rail)) if (!neededRail.includes(key)) fail(`TRIP.rail["${key}"] is not a route used by this trip`);

// --- Budget arithmetic (derived, never hard-coded) ---
const budget = isObj(TRIP.budget) ? TRIP.budget : {};
const categories = Array.isArray(budget.categories) ? budget.categories : [];
if (categories.length !== 4) fail(`TRIP.budget.categories must have 4 entries (got ${categories.length})`);
const catTotals = {};
let catSum = 0;
for (const [i, c] of categories.entries()) {
  const at = `TRIP.budget.categories[${i}] (${c?.key ?? "?"})`;
  for (const key of ["key", "label", "items", "totalUsd"]) if (!(key in (c || {}))) fail(`${at}.${key}: missing`);
  if (!isStr(c.key) || !isStr(c.label)) fail(`${at}: key and label required`);
  if (!Array.isArray(c.items) || !c.items.length) fail(`${at}.items must be non-empty`);
  let itemSum = 0;
  for (const [j, it] of (c.items || []).entries()) {
    if (!isStr(it?.label) || !isStr(it?.detail)) fail(`${at}.items[${j}] needs label and detail strings`);
    if (!isNum(it?.amountUsd) || it.amountUsd < 0) fail(`${at}.items[${j}].amountUsd must be >= 0`);
    else itemSum += it.amountUsd;
  }
  itemSum = round2(itemSum);
  if (!isNum(c.totalUsd)) fail(`${at}.totalUsd must be a number`);
  else {
    if (round2(c.totalUsd) !== itemSum) fail(`${at}.totalUsd ${c.totalUsd} does not equal item sum ${itemSum}`);
    if (catTotals[c.key] !== undefined) fail(`${at}: duplicate category key`);
    catTotals[c.key] = round2(c.totalUsd);
    catSum += c.totalUsd;
  }
}
for (const key of ["accommodation", "meals", "transport", "activities"]) if (catTotals[key] === undefined) fail(`TRIP.budget.categories: required key "${key}" missing`);
catSum = round2(catSum);
if (round2(budget.subtotalUsd) !== catSum) fail(`TRIP.budget.subtotalUsd ${budget.subtotalUsd} does not equal category sum ${catSum}`);
const expectedContingency = Math.round(catSum * 0.10);
if (budget.contingencyUsd !== expectedContingency) fail(`TRIP.budget.contingencyUsd ${budget.contingencyUsd} must equal Math.round(${catSum} * 0.10) = ${expectedContingency}`);
const expectedTotal = round2(catSum + (budget.contingencyUsd || 0));
if (round2(budget.totalUsd) !== expectedTotal) fail(`TRIP.budget.totalUsd ${budget.totalUsd} must equal subtotal + contingency = ${expectedTotal}`);
if (!Array.isArray(budget.exclusions) || !budget.exclusions.length) fail("TRIP.budget.exclusions must be non-empty");
if (!Array.isArray(budget.notes) || !budget.notes.length) fail("TRIP.budget.notes must be non-empty");
if (!isNum(budget.dayShareOfContingency) && budget.dayShareOfContingency !== undefined) fail("TRIP.budget.dayShareOfContingency must be a number when present");

const daySum = round2(days.reduce((a, d) => a + (isNum(d.budgetUsd) ? d.budgetUsd : 0), 0));
if (daySum !== expectedTotal) fail(`sum of TRIP.days[].budgetUsd ${daySum} must equal total ${expectedTotal}`);

const placeSum = round2(places.reduce((a, p) => a + (isNum(p.budgetUsd) ? p.budgetUsd : 0), 0));
const stopCosts = round2((catTotals.transport || 0) + (catTotals.activities || 0));
if (placeSum !== stopCosts) fail(`sum of places[].budgetUsd ${placeSum} must equal transport + activities ${stopCosts}`);

// Renderer and budgeted/tips prose must not freeze derived USD amounts.
const outsideData = html.replace(marker[0], "");
if (/\busd\(\s*\d/.test(outsideData)) fail("renderer must not call usd() with a numeric literal; derive amounts from TRIP");
if (outsideData.includes("1 EUR = 1.0754")) fail("FX legend line must be derived from TRIP.fx, not hard-coded");
for (const [pi, p] of places.entries()) {
  for (const [field, list] of [["budgeted", p.budgeted], ["tips", p.tips]]) {
    for (const s of list || []) {
      if (/\$\d/.test(s)) fail(`TRIP.places[${pi}].${field} must not hard-code USD amounts; derive them from TRIP.budget ("${String(s).slice(0, 70)}")`);
    }
  }
}

if (problems.length) {
  console.error(`FAIL ${problems.length} problem(s):`);
  for (const p of problems) console.error(" - " + p);
  process.exit(1);
}
console.log(`PASS 6 places, ${days.length} days, ${imgFiles.length} photos, ${credits.length} credits`);
console.log(`PASS budget total $${budget.totalUsd} per student (accommodation $${catTotals.accommodation}, meals $${catTotals.meals}, transport $${catTotals.transport}, activities $${catTotals.activities}, contingency $${budget.contingencyUsd})`);
console.log(`PASS per-day budgets sum to $${daySum}; per-place stop costs sum to $${placeSum}`);
